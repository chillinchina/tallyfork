import test from 'node:test';
import assert from 'node:assert/strict';
import type { Appliance, Deal, MealPlan, PriceBookData, Settings, StoreOffer } from '../shared/types';
import {
  INGREDIENTS,
  INGREDIENT_BY_ID,
  isDealActive,
  round2,
  validateIngredientGroups,
} from '../shared/catalog';
import { buildPriceBookData, buildSnapshotPriceBook, PRICE_SNAPSHOT_RAW } from '../shared/priceEngine';
import { STORES, STORE_IDS } from '../shared/stores';
import {
  RECIPES,
  getRecipeAllergens,
  validateRecipes,
} from '../shared/recipes';
import { PricingBook, computeComparison, priceNeedFromOffer, type NeedLine } from '../shared/pricing';
import {
  DEFAULT_SETTINGS,
  DEFAULT_STORES,
  buildSchedule,
  createPlanContext,
  evaluatePlan,
  evaluatePlanWithContext,
  generatePlan,
  getSwapCandidates,
  leftoverLimit,
  autoCheaperAfterIncrease,
  makePlanCheaper,
  makePlanFaster,
  normalizePlan,
  recipeAllowed,
  reconcilePlanChange,
  swapSlot,
} from '../shared/planner';

const NOW = new Date('2026-12-27T12:00:00.000Z'); // Sunday, week starting Mon Dec 21 2026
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

function checkPlanRules(
  plan: MealPlan,
  settings: Settings,
  stores: string[],
  now: Date,
  label: string,
) {
  const evaluation = evaluatePlan(plan, settings, stores, now);
  for (const view of evaluation.slots) {
    const recipe = view.recipe;
    if (!recipe) continue;
    assert.ok(recipeAllowed(recipe, settings), `${label}: ${recipe.name} breaks a hard filter`);
    for (const allergen of getRecipeAllergens(recipe)) {
      assert.ok(
        !settings.allergies.includes(allergen),
        `${label}: ${recipe.name} contains listed allergen ${allergen}`,
      );
    }
    for (const appliance of recipe.appliances) {
      assert.ok(
        settings.appliances.includes(appliance),
        `${label}: ${recipe.name} needs ${appliance}, which is off`,
      );
    }
    for (const item of recipe.ingredients) {
      assert.ok(
        !settings.dislikes.includes(item.ingredientId),
        `${label}: ${recipe.name} uses disliked ${item.ingredientId}`,
      );
    }
    if (settings.maxTime > 0) {
      assert.ok(recipe.totalMin <= settings.maxTime, `${label}: ${recipe.name} is over max time`);
    }
    assert.ok(recipe.skill <= settings.skill, `${label}: ${recipe.name} is over skill`);
  }

  const groceryTotal = evaluation.grocery.reduce((sum, group) => sum + group.total, 0);
  assert.ok(
    Math.abs(groceryTotal - evaluation.total) < 0.06,
    `${label}: grocery groups ${groceryTotal} should sum to total ${evaluation.total}`,
  );

  for (const group of evaluation.grocery) {
    for (const section of group.sections) {
      for (const item of section.items) {
        assert.ok(item.total >= 0, `${label}: negative price for ${item.name}`);
        assert.ok(item.evidence, `${label}: every grocery item must carry price evidence`);
        if (item.evidence.estimate) {
          assert.equal(item.evidence.short, 'Estimate', `${label}: estimate must be tagged`);
        }
        if (item.dealApplied && item.deal) {
          assert.ok(isDealActive(item.deal, now), `${label}: expired deal applied to ${item.name}`);
          assert.ok(item.deal.mode !== 'observed' || item.deal.source.kind === 'open-data');
        }
        for (const pack of item.packages) {
          assert.ok(pack.units >= 1, `${label}: package units must be at least 1`);
        }
      }
    }
  }
  return evaluation;
}

function inflateBook(storeIds: string[], factor: number): PriceBookData {
  const base = buildSnapshotPriceBook(storeIds, NOW);
  const offers: PriceBookData['offers'] = {};
  for (const [storeId, byIngredient] of Object.entries(base.offers)) {
    offers[storeId] = {};
    for (const [ingredientId, offer] of Object.entries(byIngredient)) {
      offers[storeId][ingredientId] = {
        ...offer,
        packs: offer.packs.map((pack) => ({
          ...pack,
          regularPrice: round2(pack.regularPrice * factor),
          salePrice: round2(pack.salePrice * factor),
        })),
      };
    }
  }
  return { ...base, offers };
}

test('price rise: the automatic cheaper-recipe guard brings the total back down', () => {
  const settings = settingsWith({ budget: 400 });
  const stores = ['heb'];
  const plan = generatePlan(settings, stores, SEED, NOW);
  const before = evaluatePlan(plan, settings, stores, NOW);
  assert.equal(before.budget.priced, true);

  const inflated = inflateBook(stores, 1.35);
  const inflatedEval = evaluatePlan(plan, settings, stores, NOW, inflated);
  assert.ok(inflatedEval.total > before.total + 1, 'inflating prices must raise the total');

  const result = autoCheaperAfterIncrease(plan, before.total, settings, stores, NOW, inflated, 8);
  assert.equal(result.triggered, true);
  assert.equal(result.reason, 'price_rise');
  assert.equal(result.previousTotal, before.total);
  assert.equal(result.newTotalBefore, inflatedEval.total);
  assert.ok(result.evaluation.total > 0);
  assert.ok(result.swaps.length > 0, 'expected cheaper-recipe swaps after a 35% price rise');
  assert.ok(result.saved > 0.004);
  assert.ok(Math.abs(result.saved - (result.newTotalBefore - result.evaluation.total)) < 0.011);
  assert.ok(result.evaluation.total < result.newTotalBefore - 0.004, 'automatic swaps must lower the total');
  for (const view of result.evaluation.slots) {
    if (view.recipe) assert.ok(recipeAllowed(view.recipe, settings));
  }

  // When the total did not rise, the guard leaves the plan alone and reports no swaps.
  const calm = autoCheaperAfterIncrease(plan, before.total + 50, settings, stores, NOW, undefined, 8);
  assert.equal(calm.triggered, false);
  assert.equal(calm.reason, 'none');
  assert.equal(calm.saved, 0);
  assert.equal(calm.swaps.length, 0);
  const context = createPlanContext(settings, stores, NOW, plan.seed);
  assert.deepEqual(
    calm.plan.slots.map((slot) => slot.recipeId),
    normalizePlan(plan, context).slots.map((slot) => slot.recipeId),
  );
});

test('over-budget plans trigger the automatic cheaper guard even without a previous total', () => {
  const settings = settingsWith({ budget: 20 });
  const stores = ['heb'];
  const plan = generatePlan(settings, stores, SEED, NOW);
  const result = autoCheaperAfterIncrease(plan, 0, settings, stores, NOW, undefined, 6);
  assert.equal(result.triggered, true);
  assert.equal(result.reason, 'over_budget');
  assert.equal(result.evaluation.budget.over, true);
  assert.ok(result.evaluation.total <= result.newTotalBefore + 0.004);
  assert.ok(result.evaluation.issues.some((issue) => issue.code === 'over_budget'));
});

test('reconcile: regenerating to a pricier plan swaps back down below the previous total', () => {
  const settings = settingsWith({});
  const stores = ['heb'];
  const previousPlan = generatePlan(settings, stores, 42, NOW);
  const previousEval = evaluatePlan(previousPlan, settings, stores, NOW);
  // A plan rolled at a high budget gets no built-in cheaper pass, so it costs more.
  const expensive = generatePlan(settingsWith({ budget: 500 }), stores, 1, NOW);
  const expensiveEval = evaluatePlan(expensive, settingsWith({ budget: 500 }), stores, NOW);
  assert.ok(expensiveEval.total > previousEval.total + 5, 'the new plan must be the pricier one');

  const result = reconcilePlanChange({
    previousPlan,
    nextPlan: expensive,
    previousTotal: previousEval.total,
    settings,
    storeIds: stores,
    now: NOW,
  });
  assert.equal(result.triggered, true);
  assert.ok(result.newTotalBefore <= previousEval.total + 0.004, 'reconcile starts from the cheaper plan');
  assert.ok(result.swaps.length > 0, 'expected at least one cheaper-recipe swap');
  assert.ok(result.saved > 0.004);
  assert.ok(result.evaluation.total < previousEval.total - 0.004, 'the total must end below the previous total');
  assert.ok(result.evaluation.total < expensiveEval.total - 0.004, 'the total must end below the unguarded new plan');
  assert.ok(Math.abs(result.saved - (result.newTotalBefore - result.evaluation.total)) < 0.011);
  for (const view of result.evaluation.slots) {
    if (view.recipe) assert.ok(recipeAllowed(view.recipe, settings));
  }
});

test('reconcile: lowering only the budget keeps the plan and swaps in cheaper recipes', () => {
  const before = settingsWith({});
  const stores = ['heb'];
  const plan = generatePlan(before, stores, 42, NOW);
  const beforeEval = evaluatePlan(plan, before, stores, NOW);
  const tight = settingsWith({ budget: 60 });

  const result = reconcilePlanChange({
    previousPlan: plan,
    nextPlan: plan,
    previousTotal: beforeEval.total,
    settings: tight,
    storeIds: stores,
    now: NOW,
  });
  assert.equal(result.triggered, true);
  assert.equal(result.reason, 'over_budget');
  assert.equal(result.newTotalBefore, beforeEval.total, 'the same plan is re-priced, not rebuilt');
  assert.ok(result.swaps.length > 0);
  assert.ok(result.saved > 0.004);
  assert.ok(result.evaluation.total < beforeEval.total - 0.004, 'the total must drop');
  assert.ok(result.evaluation.total < beforeEval.total, 'still cheaper than before the budget change');
  // $60 is out of reach for a 7-day plan here, so the app must say it is over budget.
  assert.equal(result.evaluation.budget.over, true);
  assert.ok(result.evaluation.issues.some((issue) => issue.code === 'over_budget'));
  for (const view of result.evaluation.slots) {
    if (view.recipe) assert.ok(recipeAllowed(view.recipe, tight));
  }
});

test('reconcile: when no cheaper option exists, the previous cheaper plan is kept', () => {
  const stores = ['heb'];
  const mid = settingsWith({ budget: 100 });
  const previousPlan = generatePlan(mid, stores, 7, NOW);
  const previousEval = evaluatePlan(previousPlan, mid, stores, NOW);
  const tight = settingsWith({ budget: 60 });
  // Regenerate at the tight budget across many seeds: none beats the previous plan, and
  // several cost more.
  const rolled = [];
  for (let seed = 1; seed <= 40; seed += 1) {
    const plan = generatePlan(tight, stores, seed, NOW);
    rolled.push({ seed, total: evaluatePlan(plan, tight, stores, NOW).total });
  }
  const worse = rolled.filter((entry) => entry.total > previousEval.total + 0.5);
  assert.ok(worse.length > 0, 'expected some regenerated plans to cost more than the previous plan');
  for (const entry of worse.slice(0, 5)) {
    const nextPlan = generatePlan(tight, stores, entry.seed, NOW);
    const result = reconcilePlanChange({
      previousPlan,
      nextPlan,
      previousTotal: previousEval.total,
      settings: tight,
      storeIds: stores,
      now: NOW,
    });
    assert.equal(result.keptPrevious, true, `seed ${entry.seed} should keep the previous plan`);
    assert.ok(result.newTotalBefore <= previousEval.total + 0.004);
    assert.ok(result.evaluation.total <= previousEval.total + 0.004, 'the total must not rise');
    assert.ok(result.evaluation.total <= result.newTotalBefore + 0.004);
    // The budget is honestly reported as out of reach.
    assert.equal(result.evaluation.budget.over, true);
    assert.ok(result.evaluation.issues.some((issue) => issue.code === 'over_budget'));
  }
});

test('single-store mode uses only that store for costs and deal badges', () => {
  const settings = settingsWith({
    listStrategy: { mode: 'single', singleStoreId: 'trader_joes' },
    days: 3,
  });
  const plan = generatePlan(settings, DEFAULT_STORES, SEED, NOW);
  const evaluation = checkPlanRules(plan, settings, DEFAULT_STORES, NOW, 'single store costs');
  assert.equal(evaluation.budget.priced, true);
  assert.equal(evaluation.grocery.length, 1);
  assert.equal(evaluation.grocery[0].storeId, 'trader_joes');
  assert.equal(evaluation.dealsUsed, 0);
  assert.equal(evaluation.totalSaved, 0);
  for (const view of evaluation.slots) {
    assert.deepEqual(view.dealIngredientIds, [], `${view.slot.id} must not show deals from other stores`);
  }
});
