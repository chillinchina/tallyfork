import test from 'node:test';
import assert from 'node:assert/strict';
import type { Appliance, Deal, MealPlan, PriceBookData, Settings, StoreOffer } from '../shared/types';
import {
  CORE_INGREDIENT_COUNT,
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

test('catalogs are valid: 91 staples + 20,000 generated ingredients, 50+ recipes, no bad links', () => {
  assert.deepEqual(validateRecipes(), []);
  assert.deepEqual(validateIngredientGroups(), []);
  assert.equal(CORE_INGREDIENT_COUNT, 91);
  assert.equal(INGREDIENTS.length, 20_091);
  assert.equal(new Set(INGREDIENTS.map((ingredient) => ingredient.id)).size, INGREDIENTS.length, 'ingredient ids are unique');
  assert.equal(new Set(INGREDIENTS.map((ingredient) => ingredient.name.toLowerCase())).size, INGREDIENTS.length, 'ingredient names are unique');
  assert.ok(INGREDIENTS.every((ingredient) => ingredient.name.length >= 2 && ingredient.basePrice > 0 && ingredient.basePackSize > 0));
  // Allergens follow the full ingredient name, including the generated catalog.
  const hasAllergen = (name: RegExp, allergen: string) => {
    const matches = INGREDIENTS.filter((ingredient) => name.test(ingredient.name));
    assert.ok(matches.length > 0, `expected some catalog items to match ${name}`);
    for (const ingredient of matches) {
      assert.ok(ingredient.allergens.includes(allergen as never), `${ingredient.name} must carry ${allergen}`);
    }
  };
  hasAllergen(/\bpeanut/i, 'peanuts');
  hasAllergen(/\b(almond|cashew|walnut|pecan|pistachio|hazelnut|macadamia)s?\b/i, 'tree_nuts');
  hasAllergen(/\bhummus\b/i, 'sesame');
  hasAllergen(/\bsoy\b/i, 'soy');
  hasAllergen(/\bcreamed\b/i, 'milk');
  for (const ingredient of INGREDIENTS.filter((item) => /fruit butter/i.test(item.name))) {
    assert.ok(!ingredient.allergens.includes('milk'), `${ingredient.name} is not dairy`);
  }
  // The original hand-written catalog data is unchanged.
  assert.ok(INGREDIENTS.every((ingredient) => /\b(\w+)\s+\1\b/i.test(ingredient.name) === false), 'no doubled words in ingredient names');
  assert.ok(RECIPES.length >= 50);
  for (const recipe of RECIPES) {
    for (const item of recipe.ingredients) {
      assert.ok(
        INGREDIENTS.some((ingredient) => ingredient.id === item.ingredientId),
        `${recipe.id} uses unknown ingredient ${item.ingredientId}`,
      );
    }
  }
});

test('hard filters: allergens, appliances, time, skill, diet, dislikes', () => {
  const cases: Array<{ label: string; settings: Settings }> = [
    {
      label: 'multiple allergies',
      settings: settingsWith({
        allergies: ['milk', 'gluten', 'peanuts', 'eggs'],
        budget: 400,
        days: 3,
      }),
    },
    {
      label: 'vegan + gluten-free + no appliances',
      settings: settingsWith({
        diets: ['vegan', 'gluten_free'],
        appliances: [],
        skill: 3,
        maxTime: 0,
        budget: 500,
        people: 1,
        days: 3,
        mealsPerDay: 4,
        reuseLeftovers: false,
      }),
    },
    {
      label: 'vegetarian beginner microwave/rice cooker',
      settings: settingsWith({
        diets: ['vegetarian'],
        appliances: ['microwave', 'rice_cooker'],
        skill: 1,
        maxTime: 30,
        people: 3,
        days: 4,
        budget: 600,
        atHome: ['olive_oil', 'rice', 'oats', 'peanut_butter'],
      }),
    },
    {
      label: 'gluten-free dairy-free high-protein with fish/shellfish/soy/sesame allergies',
      settings: settingsWith({
        diets: ['gluten_free', 'dairy_free', 'high_protein'],
        allergies: ['fish', 'shellfish', 'sesame', 'soy'],
        appliances: ['stove', 'oven', 'air_fryer', 'toaster_oven', 'microwave'],
        dislikes: ['mushrooms', 'zucchini'],
        cuisines: ['Mexican', 'Mediterranean'],
        budget: 700,
        days: 4,
      }),
    },
  ];

  for (const { label, settings } of cases) {
    const plan = generatePlan(settings, DEFAULT_STORES, SEED, NOW);
    const evaluation = checkPlanRules(plan, settings, DEFAULT_STORES, NOW, label);
    assert.equal(evaluation.slots.length, buildSchedule(settings).length, `${label}: slot count`);
    assert.ok(evaluation.cookedMeals > 0, `${label}: should plan at least one cooked meal`);
    const noOption = evaluation.issues.filter((issue) => issue.code === 'no_option');
    assert.deepEqual(noOption, [], `${label}: every meal type should have a fitting recipe`);
  }
});

test('vegan + gluten-free + no appliances uses only no-cook recipes', () => {
  const settings = settingsWith({ diets: ['vegan', 'gluten_free'], appliances: [], skill: 3, maxTime: 0 });
  const plan = generatePlan(settings, DEFAULT_STORES, SEED, NOW);
  const evaluation = checkPlanRules(plan, settings, DEFAULT_STORES, NOW, 'strict no-cook');
  assert.ok(evaluation.slots.length > 0);
  for (const view of evaluation.slots) {
    if (!view.recipe) continue;
    assert.deepEqual(view.recipe.appliances, [], `${view.recipe.name} should need no appliances`);
    for (const item of view.recipe.ingredients) {
      const ingredient = INGREDIENTS.find((candidate) => candidate.id === item.ingredientId);
      assert.ok(ingredient);
      assert.ok(!ingredient.groups.includes('meat'), 'vegan recipe has meat');
      assert.ok(!ingredient.groups.includes('fish'), 'vegan recipe has fish');
      assert.ok(!ingredient.groups.includes('shellfish'), 'vegan recipe has shellfish');
      assert.ok(!ingredient.groups.includes('dairy'), 'vegan recipe has dairy');
      assert.ok(!ingredient.groups.includes('egg'), 'vegan recipe has egg');
      assert.ok(!ingredient.groups.includes('honey'), 'vegan recipe has honey');
      assert.ok(!ingredient.allergens.includes('gluten'), 'gluten-free recipe has gluten');
    }
  }
});

test('default plan fits the budget, reuses leftovers, and uses real public prices with tagged estimates', () => {
  const settings = settingsWith({});
  const plan = generatePlan(settings, DEFAULT_STORES, SEED, NOW);
  const evaluation = checkPlanRules(plan, settings, DEFAULT_STORES, NOW, 'default');
  assert.ok(evaluation.dataMode === 'mixed' || evaluation.dataMode === 'real');
  assert.equal(evaluation.budget.over, false);
  assert.ok(evaluation.total <= settings.budget + 0.004);
  assert.ok(evaluation.budget.difference > 0);
  assert.ok(evaluation.leftoverCount > 0 && evaluation.leftoverCount <= leftoverLimit(settings));
  assert.equal(evaluation.issues.filter((issue) => issue.code === 'no_option').length, 0);
  assert.equal(evaluation.issues.filter((issue) => issue.code === 'over_budget').length, 0);
  assert.equal(evaluation.slots.length, settings.days * settings.mealsPerDay);
  // No daily deals are invented: every plan price is a regular public observation or a tagged estimate.
  assert.equal(evaluation.totalSaved, 0);
  assert.equal(evaluation.dealsUsed, 0);
  assert.ok(evaluation.priceBasis.totalItems > 0);
  assert.ok(evaluation.priceBasis.realItems > 0, 'most grocery items must use real public prices');
  assert.ok(
    evaluation.priceBasis.realItems >= evaluation.priceBasis.totalItems * 0.4,
    'at least 40% of grocery items should have a public price',
  );
  const realKinds = new Set(
    evaluation.grocery.flatMap((group) =>
      group.sections.flatMap((section) => section.items.filter((item) => !item.evidence.estimate).map((item) => item.evidence.kind)),
    ),
  );
  assert.ok(realKinds.has('bls'), 'BLS averages must drive some prices');
  assert.ok(
    Math.abs(evaluation.priceBasis.realCost + evaluation.priceBasis.estimateCost - evaluation.total) < 0.06,
    'real and estimated item costs must sum to the list total',
  );
});

test('low budget: says over budget and shows the closest option', () => {
  const low = settingsWith({ budget: 25 });
  const lowPlan = generatePlan(low, DEFAULT_STORES, SEED, NOW);
  const lowEval = evaluatePlan(lowPlan, low, DEFAULT_STORES, NOW);
  assert.equal(lowEval.budget.over, true);
  assert.ok(lowEval.budget.shortfall > 0);
  assert.ok(Math.abs(lowEval.budget.shortfall - (lowEval.total - 25)) < 0.011);
  assert.equal(lowEval.budget.closestOption, lowEval.total);
  assert.ok(lowEval.issues.some((issue) => issue.code === 'over_budget'));
  assert.equal(lowEval.slots.length, buildSchedule(low).length);
  assert.ok(lowEval.cookedMeals > 0, 'closest option should still contain meals');

  const regular = evaluatePlan(generatePlan(settingsWith({}), DEFAULT_STORES, SEED, NOW), settingsWith({}), DEFAULT_STORES, NOW);
  assert.ok(
    lowEval.total <= regular.total + 0.01,
    'the closest option for a tight budget should not cost more than an unconstrained plan',
  );
});

test('full-package pricing: buys whole packs and does not charge only what is used', () => {
  const offer: StoreOffer = {
    storeId: 'heb',
    ingredientId: 'eggs',
    packs: [
      { label: '6 ct', size: 6, regularPrice: 2.5, salePrice: 2.5 },
      { label: '12 ct', size: 12, regularPrice: 4.2, salePrice: 4.2 },
    ],
    deal: null,
  };
  const priced = priceNeedFromOffer(offer, 7, 'each', NOW);
  assert.equal(priced.complete, true);
  assert.equal(priced.total, 4.2, '7 eggs should buy one 12-count pack, not 7/12 of packs');
  assert.equal(priced.boughtQty, 12);
  assert.ok(Math.abs(priced.extraQty - 5) < 1e-9);
  assert.equal(priced.lines.length, 1);
  assert.equal(priced.lines[0].packLabel, '12 ct');
  assert.equal(priced.lines[0].units, 1);
  assert.equal(priced.dealApplied, false);
});

test('minimum-quantity deals apply only when the required number of packs is bought', () => {
  const deal: Deal = {
    id: 'test:eggs:min2',
    storeId: 'heb',
    ingredientId: 'eggs',
    productName: 'Large eggs',
    packLabel: '6 ct',
    packSize: 6,
    unit: 'each',
    regularPrice: 2.5,
    salePrice: 0.9,
    savings: 1.6,
    savingsPct: 64,
    dealType: 'weekly_ad',
    endDate: new Date(NOW.getTime() + 2 * 86_400_000).toISOString(),
    lastCheckedAt: NOW.toISOString(),
    requirements: { minQty: 2 },
    mode: 'live',
    weekKey: 'test-week',
    source: { kind: 'official-api', label: 'Test' },
  };
  const offer: StoreOffer = {
    storeId: 'heb',
    ingredientId: 'eggs',
    packs: [{ label: '6 ct', size: 6, regularPrice: 2.5, salePrice: 0.9 }],
    deal,
  };

  // Need 4 eggs. One pack is enough, but the deal requires 2 packs. Two packs at $0.90
  // costs $1.80, less than one regular pack at $2.50, so the buyer must buy 2 packs (12 eggs).
  const priced = priceNeedFromOffer(offer, 4, 'each', NOW);
  assert.equal(priced.dealApplied, true);
  assert.equal(priced.lines.length, 1);
  assert.equal(priced.lines[0].units, 2);
  assert.equal(priced.lines[0].minQty, 2);
  assert.equal(priced.total, 1.8);
  assert.equal(priced.regularTotal, 5);
  assert.ok(Math.abs(priced.savings - 3.2) < 1e-9);
  assert.equal(priced.boughtQty, 12);
  assert.ok(Math.abs(priced.extraQty - 8) < 1e-9);

  // Without the minimum quantity the same deal would only need one pack.
  const noMin: StoreOffer = { ...offer, deal: { ...deal, requirements: {} } };
  const single = priceNeedFromOffer(noMin, 4, 'each', NOW);
  assert.equal(single.dealApplied, true);
  assert.equal(single.lines[0].units, 1);
  assert.equal(single.total, 0.9);
});

test('expired deals are ignored in pricing and observed deals come only from the price book', () => {
  const expired: Deal = {
    id: 'test:eggs:expired',
    storeId: 'heb',
    ingredientId: 'eggs',
    productName: 'Large eggs',
    packLabel: '6 ct',
    packSize: 6,
    unit: 'each',
    regularPrice: 2.5,
    salePrice: 0.5,
    savings: 2,
    savingsPct: 80,
    dealType: 'digital_coupon',
    endDate: new Date(NOW.getTime() - 60_000).toISOString(),
    lastCheckedAt: NOW.toISOString(),
    requirements: { appCoupon: true, appName: 'Test app' },
    mode: 'live',
    weekKey: 'test-week',
    source: { kind: 'official-api', label: 'Test' },
  };
  const offer: StoreOffer = {
    storeId: 'heb',
    ingredientId: 'eggs',
    packs: [{ label: '6 ct', size: 6, regularPrice: 2.5, salePrice: 0.5 }],
    deal: expired,
  };
  assert.equal(isDealActive(expired, NOW), false);
  const priced = priceNeedFromOffer(offer, 6, 'each', NOW);
  assert.equal(priced.dealApplied, false);
  assert.equal(priced.deal, null);
  assert.equal(priced.total, 2.5);
  assert.equal(priced.savings, 0);

  // The built-in snapshot book carries no invented deals.
  const snapshotBook = new PricingBook(DEFAULT_STORES, NOW);
  assert.equal(snapshotBook.activeDeals().length, 0);
  for (const deal of buildSnapshotPriceBook(DEFAULT_STORES, NOW).deals) {
    assert.equal(deal.mode, 'observed');
    assert.equal(deal.source.kind, 'open-data');
  }

  // Deals only enter the book from real sources, and an expired one never becomes active.
  const observed: Deal = {
    id: 'op:1',
    storeId: 'heb',
    ingredientId: 'eggs',
    productName: 'Large eggs',
    packLabel: '12 ct',
    packSize: 12,
    unit: 'each',
    regularPrice: 4.2,
    salePrice: 3.2,
    savings: 1,
    savingsPct: 24,
    dealType: 'price_drop',
    endDate: null,
    lastCheckedAt: '2026-12-20T12:00:00.000Z',
    requirements: {},
    mode: 'observed',
    weekKey: '2026-12-20',
    source: { kind: 'open-data', label: 'Open Prices contributor', url: 'https://prices.openfoodfacts.org/' },
  };
  const base = buildPriceBookData(PRICE_SNAPSHOT_RAW, ['heb'], {});
  const withDeals: PriceBookData = {
    ...base,
    deals: [observed, { ...observed, id: 'op:2', endDate: new Date(NOW.getTime() - 60_000).toISOString() }],
  };
  const dealBook = new PricingBook(['heb'], NOW, withDeals);
  assert.deepEqual(dealBook.activeDeals().map((deal) => deal.id), ['op:1']);
  assert.equal(dealBook.activeDeals(['whole_foods']).length, 0);
});

test('swap one meal keeps filters and leftover links valid', () => {
  const settings = settingsWith({});
  const plan = generatePlan(settings, DEFAULT_STORES, SEED, NOW);
  const evaluation = evaluatePlan(plan, settings, DEFAULT_STORES, NOW);
  const slot = evaluation.slots.find((view) => view.slot.kind === 'cook' && view.recipe)?.slot;
  assert.ok(slot, 'plan should have a cooked slot');
  const candidates = getSwapCandidates(plan, slot.id, settings, DEFAULT_STORES, NOW, 8);
  assert.ok(candidates.length > 0, 'swap sheet should offer alternatives');
  const pick = candidates[0];
  const swapped = swapSlot(plan, slot.id, pick.recipe.id, settings, DEFAULT_STORES, NOW);
  const swappedSlot = swapped.slots.find((candidate) => candidate.id === slot.id);
  assert.equal(swappedSlot?.recipeId, pick.recipe.id);
  assert.ok(swappedSlot?.kind === 'cook');
  const swappedEval = checkPlanRules(swapped, settings, DEFAULT_STORES, NOW, 'after swap');

  const byId = new Map(swappedEval.slots.map((view) => [view.slot.id, view.slot]));
  for (const view of swappedEval.slots) {
    if (view.slot.kind === 'leftover') {
      assert.ok(view.slot.leftoverFromSlotId, `${view.slot.id} leftover needs a source`);
      const source = byId.get(view.slot.leftoverFromSlotId);
      assert.ok(source && source.kind === 'cook', 'leftover source must be a cooked meal');
      assert.equal(source.coversLeftoverSlotId, view.slot.id);
    }
    if (view.slot.coversLeftoverSlotId) {
      const target = byId.get(view.slot.coversLeftoverSlotId);
      assert.ok(target && target.kind === 'leftover' && target.leftoverFromSlotId === view.slot.id);
    }
  }
  assert.ok(swappedEval.leftoverCount <= leftoverLimit(settings));
});

test('breaking a leftover link with a swap adds a cooked replacement', () => {
  const settings = settingsWith({});
  const plan = generatePlan(settings, DEFAULT_STORES, SEED, NOW);
  const evaluation = evaluatePlan(plan, settings, DEFAULT_STORES, NOW);
  const dinner = evaluation.slots.find(
    (view) => view.slot.kind === 'cook' && view.slot.coversLeftoverSlotId && view.recipe,
  );
  assert.ok(dinner, 'default plan should have a dinner that covers a leftover lunch');

  let brokeLink = false;
  for (const candidate of getSwapCandidates(plan, dinner.slot.id, settings, DEFAULT_STORES, NOW, 12)) {
    if (candidate.recipe.leftoverFriendly) continue;
    const swapped = swapSlot(plan, dinner.slot.id, candidate.recipe.id, settings, DEFAULT_STORES, NOW);
    const swappedEval = checkPlanRules(swapped, settings, DEFAULT_STORES, NOW, 'leftover break');
    const targetId = dinner.slot.coversLeftoverSlotId as string;
    const target = swapped.slots.find((candidate) => candidate.id === targetId);
    assert.ok(target && target.kind === 'cook', 'orphaned leftover slot must become a cooked meal');
    assert.ok(target.recipeId && recipeAllowed(RECIPES.find((r) => r.id === target.recipeId)!, settings));
    assert.equal(target.leftoverFromSlotId, undefined);
    assert.equal(target.coversLeftoverSlotId, undefined);
    const newDinner = swapped.slots.find((candidate) => candidate.id === dinner.slot.id);
    assert.equal(newDinner?.coversLeftoverSlotId, undefined);
    assert.ok(
      swappedEval.leftoverCount <= leftoverLimit(settings),
      'new leftover count must stay within storage limit',
    );
    brokeLink = true;
    break;
  }
  assert.ok(brokeLink, 'expected at least one non-leftover-friendly swap candidate');
});

test('make it cheaper lowers the total and keeps every rule', () => {
  const settings = settingsWith({});
  const plan = generatePlan(settings, DEFAULT_STORES, SEED, NOW);
  const baseEval = evaluatePlan(plan, settings, DEFAULT_STORES, NOW);
  const result = makePlanCheaper(plan, settings, DEFAULT_STORES, NOW, 8);
  assert.ok(result.saved > 0.004, 'cheaper should find savings on the default plan');
  assert.ok(result.swaps.length > 0);
  assert.ok(result.evaluation.total < baseEval.total - 0.004);
  assert.ok(Math.abs(result.evaluation.total - (baseEval.total - result.saved)) < 0.06);
  checkPlanRules(result.plan, settings, DEFAULT_STORES, NOW, 'cheaper');
  assert.ok(result.evaluation.totalTimeMin > 0);
  assert.ok(result.evaluation.leftoverCount <= leftoverLimit(settings));
});

test('make it faster cuts cooking time and keeps every rule', () => {
  const settings = settingsWith({});
  const plan = generatePlan(settings, DEFAULT_STORES, SEED, NOW);
  const baseEval = evaluatePlan(plan, settings, DEFAULT_STORES, NOW);
  const result = makePlanFaster(plan, settings, DEFAULT_STORES, NOW, 6);
  assert.ok(result.savedMinutes > 0, 'faster should reduce total cooking time');
  assert.ok(result.swaps.length > 0);
  assert.ok(result.evaluation.totalTimeMin < baseEval.totalTimeMin);
  checkPlanRules(result.plan, settings, DEFAULT_STORES, NOW, 'faster');
  assert.ok(result.evaluation.leftoverCount <= leftoverLimit(settings));
});
