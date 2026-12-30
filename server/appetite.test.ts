import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Appetite, MealPlan, PlanEvaluation, Recipe, Settings } from '../shared/types';
import { APPETITE_FACTORS, APPETITES } from '../shared/types';
import { RECIPE_BY_ID, getRecipeIngredientDetails } from '../shared/recipes';
import { round2 } from '../shared/catalog';
import {
  DEFAULT_SETTINGS,
  DEFAULT_STORES,
  evaluatePlan,
  generatePlan,
  householdServings,
  plannedRecipeServings,
} from '../shared/planner';
import { formatQty, money, trimNum } from '../src/lib/format';
import { loadSettings, sanitizeSettings } from '../src/lib/storage';

const NOW = new Date('2026-12-27T12:00:00.000Z');
const SEED = 42;

function settingsWith(patch: Partial<Settings>): Settings {
  return {
    ...DEFAULT_SETTINGS,
    appliances: [...DEFAULT_SETTINGS.appliances],
    diets: [...DEFAULT_SETTINGS.diets],
    allergies: [...DEFAULT_SETTINGS.allergies],
    dislikes: [...DEFAULT_SETTINGS.dislikes],
    cuisines: [...DEFAULT_SETTINGS.cuisines],
    atHome: [...DEFAULT_SETTINGS.atHome],
    listStrategy: { ...DEFAULT_SETTINGS.listStrategy },
    ...patch,
  };
}

function portionSettings(appetite: Appetite): Settings {
  return settingsWith({ people: 2, days: 3, mealsPerDay: 3, budget: 500, atHome: [], appetite });
}

let portionPlan: MealPlan | null = null;
const portionEvaluations = new Map<Appetite, PlanEvaluation>();

function getPortionPlan(): MealPlan {
  portionPlan ??= generatePlan(portionSettings('normal'), DEFAULT_STORES, SEED, NOW);
  return portionPlan;
}

function evaluationFor(appetite: Appetite): PlanEvaluation {
  const cached = portionEvaluations.get(appetite);
  if (cached) return cached;
  const evaluation = evaluatePlan(getPortionPlan(), portionSettings(appetite), DEFAULT_STORES, NOW);
  portionEvaluations.set(appetite, evaluation);
  return evaluation;
}

function groceryNeedMap(evaluation: PlanEvaluation): Map<string, number> {
  const map = new Map<string, number>();
  for (const group of evaluation.grocery) {
    for (const section of group.sections) {
      for (const item of section.items) {
        map.set(item.ingredientId, (map.get(item.ingredientId) ?? 0) + item.needQty);
      }
    }
  }
  return map;
}

test('portion size scales grocery needs, meal costs, and planned servings', () => {
  const normalSettings = portionSettings('normal');
  const normal = evaluationFor('normal');
  const normalSlots = new Map(normal.slots.map((view) => [view.slot.id, view]));
  const normalBatches = new Map(normal.batches.map((batch) => [batch.recipeId, batch]));
  const normalNeeds = new Map(normal.needs.map((need) => [need.ingredientId, need.qty]));
  const normalGroceryNeeds = groceryNeedMap(normal);
  assert.ok(normalNeeds.size > 0, 'the plan should need groceries');
  assert.ok(
    normal.slots.some((view) => view.recipe && !view.isLeftover),
    'the plan should cook meals',
  );

  // Absolute anchor: Normal needs and meal costs match the recipes and planned servings.
  const recipeNeeds = new Map<string, number>();
  for (const view of normal.slots) {
    if (!view.recipe || view.isLeftover) continue;
    const recipe = view.recipe;
    const multiplier = view.leftoverTargetName ? 2 : 1;
    const scale = (householdServings(normalSettings) / recipe.baseServings) * multiplier;
    for (const item of recipe.ingredients) {
      if (normalSettings.atHome.includes(item.ingredientId)) continue;
      recipeNeeds.set(item.ingredientId, (recipeNeeds.get(item.ingredientId) ?? 0) + item.qty * scale);
    }
    const batch = normalBatches.get(recipe.id);
    assert.ok(batch);
    assert.equal(
      view.estCost,
      round2(batch.costPerServing * householdServings(normalSettings) * multiplier),
      `${recipe.name} Normal cost should match cost per serving x servings`,
    );
  }
  assert.equal(householdServings(normalSettings), 2);
  assert.equal(normalNeeds.size, recipeNeeds.size);
  for (const [ingredientId, qty] of recipeNeeds) {
    const actual = normalNeeds.get(ingredientId);
    assert.ok(actual !== undefined, `${ingredientId} should be on the Normal list`);
    assert.ok(Math.abs(actual - qty) <= 0.002, `${ingredientId} Normal need ${actual} should match recipes ${qty}`);
  }

  const expectedPerMeal: Record<Appetite, number> = { light: 1.5, normal: 2, hearty: 3 };
  for (const appetite of APPETITES) {
    const factor = APPETITE_FACTORS[appetite];
    const evaluation = evaluationFor(appetite);
    const settings = portionSettings(appetite);
    assert.equal(householdServings(settings), expectedPerMeal[appetite]);

    // Grocery needs scale with the portion factor.
    const needs = new Map(evaluation.needs.map((need) => [need.ingredientId, need.qty]));
    assert.equal(needs.size, normalNeeds.size);
    for (const [ingredientId, qty] of needs) {
      const baseQty = normalNeeds.get(ingredientId);
      assert.ok(baseQty !== undefined, `${ingredientId} should be in the Normal list`);
      assert.ok(
        Math.abs(qty - baseQty * factor) <= 0.002,
        `${appetite}: ${ingredientId} need ${qty} should be ${baseQty * factor}`,
      );
    }

    // The grocery list rows show the same scaled need.
    const groceryNeeds = groceryNeedMap(evaluation);
    assert.equal(groceryNeeds.size, normalGroceryNeeds.size);
    for (const [ingredientId, needQty] of groceryNeeds) {
      const baseNeedQty = normalGroceryNeeds.get(ingredientId);
      assert.ok(baseNeedQty !== undefined, `${ingredientId} should be on the Normal grocery list`);
      assert.ok(
        Math.abs(needQty - baseNeedQty * factor) <= 0.002,
        `${appetite}: grocery row ${ingredientId} need ${needQty} should be ${baseNeedQty * factor}`,
      );
      assert.ok(
        Math.abs(needQty - (needs.get(ingredientId) ?? Number.NaN)) <= 0.002,
        `${appetite}: grocery row ${ingredientId} should match the need list`,
      );
    }

    // Meal costs scale with the portion factor, for each cooked slot and each recipe batch.
    for (const view of evaluation.slots) {
      const baseView = normalSlots.get(view.slot.id);
      assert.ok(baseView);
      if (!view.recipe || view.isLeftover) {
        assert.equal(view.estCost, 0);
        continue;
      }
      assert.ok(view.estCost > 0);
      assert.ok(
        Math.abs(view.estCost - round2(baseView.estCost * factor)) <= 0.02,
        `${appetite}: ${view.recipe.name} cost ${view.estCost} should scale from ${baseView.estCost}`,
      );
    }
    assert.equal(evaluation.batches.length, normal.batches.length);
    for (const batch of evaluation.batches) {
      const baseBatch = normalBatches.get(batch.recipeId);
      assert.ok(baseBatch);
      assert.ok(
        Math.abs(batch.totalEstimatedCost - round2(baseBatch.totalEstimatedCost * factor)) <= 0.02,
        `${appetite}: batch ${batch.recipeId} cost ${batch.totalEstimatedCost} should scale from ${baseBatch.totalEstimatedCost}`,
      );
    }

    // Planned servings scale with the portion factor. A batch that covers a leftover meal counts twice.
    const perMeal = householdServings(settings);
    for (const batch of evaluation.batches) {
      const baseBatch = normalBatches.get(batch.recipeId);
      assert.ok(baseBatch);
      const coverCount = batch.slots.filter((slot) => Boolean(slot.coversLeftoverSlotId)).length;
      assert.equal(batch.totalServings, perMeal * (batch.batches + coverCount));
      assert.ok(
        Math.abs(batch.totalServings - baseBatch.totalServings * factor) < 1e-9,
        `${appetite}: ${batch.recipeId} servings ${batch.totalServings} should scale from ${baseBatch.totalServings}`,
      );
    }
  }

  const totalMealCost = (evaluation: PlanEvaluation) =>
    evaluation.slots.reduce((sum, view) => sum + (view.recipe && !view.isLeftover ? view.estCost : 0), 0);
  const light = evaluationFor('light');
  const hearty = evaluationFor('hearty');
  assert.ok(totalMealCost(light) < totalMealCost(normal));
  assert.ok(totalMealCost(normal) < totalMealCost(hearty));
});

test('old saved settings without a portion size load as Normal', () => {
  const legacy = {
    budget: 240,
    budgetPeriod: 'week',
    people: 3,
    days: 5,
    mealsPerDay: 4,
    appliances: ['stove', 'oven'],
    fridgeSpace: 'large',
    diets: ['vegetarian'],
    allergies: ['peanuts'],
    dislikes: [],
    skill: 2,
    maxTime: 30,
    cuisines: ['Italian'],
    atHome: ['olive_oil'],
    reuseLeftovers: true,
    listStrategy: { mode: 'single', singleStoreId: 'heb' },
  };
  assert.equal(Object.hasOwn(legacy, 'appetite'), false);

  const sanitized = sanitizeSettings(legacy);
  assert.equal(sanitized.appetite, 'normal');
  assert.equal(sanitized.budget, 240);
  assert.equal(sanitized.people, 3);
  assert.equal(sanitized.days, 5);
  assert.equal(sanitized.mealsPerDay, 4);
  assert.equal(sanitized.listStrategy.mode, 'single');
  assert.equal(sanitizeSettings({ ...legacy, appetite: 'hearty' }).appetite, 'hearty');
  assert.equal(sanitizeSettings({ ...legacy, appetite: 'giant' }).appetite, 'normal');

  const saved = new Map<string, string>([['tallyfork.v1.settings', JSON.stringify(legacy)]]);
  const fakeLocalStorage = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => {
      saved.set(key, value);
    },
    removeItem: (key: string) => {
      saved.delete(key);
    },
  };
  const scope = globalThis as unknown as { window?: { localStorage: typeof fakeLocalStorage } };
  const previousWindow = scope.window;
  scope.window = { localStorage: fakeLocalStorage };
  try {
    const loaded = loadSettings();
    assert.equal(loaded.appetite, 'normal');
    assert.equal(loaded.budget, 240);
    assert.equal(loaded.people, 3);
    assert.equal(loaded.days, 5);
    assert.equal(loaded.mealsPerDay, 4);
    assert.equal(loaded.fridgeSpace, 'large');
    assert.equal(loaded.listStrategy.mode, 'single');

    for (const appetite of ['light', 'hearty'] as const) {
      saved.set('tallyfork.v1.settings', JSON.stringify({ ...legacy, appetite }));
      assert.equal(loadSettings().appetite, appetite, `saved ${appetite} settings should load as ${appetite}`);
    }
  } finally {
    if (previousWindow === undefined) delete scope.window;
    else scope.window = previousWindow;
  }
});

function servingsLabel(value: number): string {
  return `${trimNum(value, 2)} ${value === 1 ? 'serving' : 'servings'}`;
}

interface RecipeSheetProps {
  recipe: Recipe | null;
  onClose: () => void;
  isFavorite: boolean;
  onToggleFavorite: (recipeId: string) => void;
  costPerServing?: number;
  defaultServings?: number;
  atHome?: string[];
}

test('recipe sheets open at the planned servings for each portion size', async () => {
  let checkedLeftoverCovers = 0;
  let differsFromBase = 0;

  for (const appetite of APPETITES) {
    const settings = portionSettings(appetite);
    const evaluation = evaluationFor(appetite);
    const perMeal = householdServings(settings);
    const singleBatches = evaluation.batches.filter((batch) => batch.batches === 1);
    assert.ok(singleBatches.length > 0, `${appetite}: plan should cook at least one dish once`);
    for (const batch of singleBatches) {
      const recipe = RECIPE_BY_ID[batch.recipeId];
      assert.ok(recipe);
      const coversLeftover = batch.slots.some((slot) => Boolean(slot.coversLeftoverSlotId));
      if (coversLeftover) checkedLeftoverCovers += 1;
      const planned = plannedRecipeServings(batch.recipeId, evaluation.batches, settings);
      assert.equal(planned, perMeal * (coversLeftover ? 2 : 1), `${appetite}: ${recipe.name} planned servings`);
      assert.equal(planned, batch.totalServings, `${appetite}: sheet default should match the batch`);
      if (planned !== recipe.baseServings) differsFromBase += 1;
    }
  }
  assert.ok(checkedLeftoverCovers > 0, 'expected a single batch that covers a leftover meal');
  assert.ok(differsFromBase > 0, 'expected planned servings that differ from the recipe base yield');

  const hearty = portionSettings('hearty');
  const heartyEval = evaluationFor('hearty');
  assert.equal(plannedRecipeServings(undefined, heartyEval.batches, hearty), undefined);
  assert.equal(
    plannedRecipeServings('not-in-plan', heartyEval.batches, hearty),
    householdServings(hearty),
  );

  // Render the real recipe sheet for a hearty batch that also covers a leftover lunch.
  const batch = heartyEval.batches.find(
    (entry) => entry.batches === 1 && entry.slots.some((slot) => Boolean(slot.coversLeftoverSlotId)),
  );
  assert.ok(batch, 'expected a hearty single batch that covers a leftover meal');
  const recipe = RECIPE_BY_ID[batch.recipeId];
  assert.ok(recipe);
  const planned = plannedRecipeServings(batch.recipeId, heartyEval.batches, hearty);
  assert.equal(planned, 6, 'two people at 1.5x over two meals should plan 6 servings');
  assert.equal(planned, batch.totalServings);

  const modulePath = '../src/components/RecipeSheet.tsx';
  const { RecipeSheet } = (await import(modulePath)) as { RecipeSheet: ComponentType<RecipeSheetProps> };
  const sheetProps: RecipeSheetProps = {
    recipe,
    onClose: () => {},
    isFavorite: false,
    onToggleFavorite: () => {},
    costPerServing: batch.costPerServing,
    defaultServings: planned,
    atHome: [],
  };
  const html = renderToStaticMarkup(createElement(RecipeSheet, sheetProps));
  const plannedLabel = servingsLabel(planned ?? 0);
  assert.ok(html.includes(`Ingredients<span>${plannedLabel}</span>`), 'ingredient heading should show the planned servings');
  assert.ok(html.includes(`Est. for ${plannedLabel}`), 'cost label should show the planned servings');
  assert.ok(
    html.includes(money(batch.costPerServing * (planned ?? 0))),
    'cost should be for the planned servings',
  );
  assert.match(
    html,
    new RegExp(`aria-live="polite"><svg[\\s\\S]*?</svg>${trimNum(planned ?? 0, 2)}</span>`),
    'servings stepper should open at the planned servings',
  );

  const scale = (planned ?? 0) / recipe.baseServings;
  const scaledDetail = getRecipeIngredientDetails(recipe).find((entry) => {
    const baseText = formatQty(entry.qty, entry.ingredient.unit);
    const scaledText = formatQty(entry.qty * scale, entry.ingredient.unit);
    return baseText !== scaledText;
  });
  assert.ok(scaledDetail, 'expected an ingredient amount that changes at the planned servings');
  const scaledQty = formatQty(scaledDetail.qty * scale, scaledDetail.ingredient.unit);
  assert.ok(
    html.includes(`<span class="ingredient-qty">${scaledQty}</span>`),
    `ingredient amount should be scaled to ${plannedLabel} (${scaledQty})`,
  );

  // Without a planned amount, the sheet falls back to the recipe's own yield.
  const { defaultServings: _unused, ...fallbackProps } = sheetProps;
  const fallbackHtml = renderToStaticMarkup(createElement(RecipeSheet, fallbackProps));
  const baseLabel = servingsLabel(recipe.baseServings);
  assert.ok(fallbackHtml.includes(`Est. for ${baseLabel}`), 'sheet should fall back to the recipe base yield');
});
