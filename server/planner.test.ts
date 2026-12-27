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

test('catalogs are valid: 91 ingredients, 50+ recipes, no bad links', () => {
  assert.deepEqual(validateRecipes(), []);
  assert.deepEqual(validateIngredientGroups(), []);
  assert.equal(INGREDIENTS.length, 91);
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

test('store comparison: cheapest single store and cheapest two-store split', () => {
  const settings = settingsWith({});
  const plan = generatePlan(settings, DEFAULT_STORES, SEED, NOW);
  const evaluation = evaluatePlan(plan, settings, DEFAULT_STORES, NOW);
  const comparison = evaluation.comparison;

  assert.equal(comparison.singles.length, DEFAULT_STORES.length);
  assert.ok(comparison.bestSingle);

  const bestSingle = comparison.bestSingle!;
  const bestSplit = comparison.bestSplit;
  // Pinned for the default picks and seed: Whole Foods' cheaper items beat the shared baseline
  // on part of the list, so auto really selects a two-store split.
  assert.ok(bestSplit, 'expected a real two-store split for the default picks');
  assert.equal(bestSplit!.pair.includes('whole_foods'), true);
  assert.ok(bestSplit!.total < bestSingle.total - 0.004);
  assert.equal(comparison.splitBeatsSingle, true);
  assert.equal(comparison.autoBest?.kind, 'split');
  assert.equal(comparison.selected?.kind, 'split');
  assert.equal(comparison.selected?.total, bestSplit!.total);
  for (const single of comparison.singles) {
    if (!single.complete) continue;
    assert.ok(bestSingle.total <= single.total + 0.004, 'best single must be cheapest complete single store');
    if (bestSplit) {
      assert.ok(bestSplit.total <= single.total - 0.004, 'best split must cost less than every complete single store');
    }
  }

  // Baseline stores (no chain data) share the US baseline, so their totals tie. Whole Foods uses its own chain prices.
  const baselineSingles = comparison.singles.filter((single) => single.complete && single.basis === 'baseline');
  assert.ok(baselineSingles.length >= 2, 'expected several baseline stores in the default picks');
  for (const single of baselineSingles) {
    assert.ok(Math.abs(single.total - bestSingle.total) < 0.06, 'baseline stores must tie for the same list');
    assert.equal(single.specificItems, 0);
  }
  const wholeFoods = comparison.singles.find((single) => single.storeId === 'whole_foods')!;
  assert.ok(wholeFoods.basis === 'mixed' || wholeFoods.basis === 'chain');
  assert.ok(wholeFoods.specificItems > 0, 'Whole Foods must use its own chain shelf prices');
  assert.ok(wholeFoods.total >= bestSingle.total - 0.004, 'Whole Foods total is compared honestly against the baseline');

  if (bestSplit) {
    assert.equal(bestSplit.pair.length, 2);
    assert.notEqual(bestSplit.pair[0], bestSplit.pair[1]);
    assert.ok(bestSplit.lines.length > 0);
    assert.ok(bestSplit.itemCounts[bestSplit.pair[0]] > 0 && bestSplit.itemCounts[bestSplit.pair[1]] > 0);
    assert.ok(bestSplit.total < bestSingle.total - 0.004);
  }

  // Auto picks the cheaper of one store and the best split (only when the split really costs less).
  if (comparison.splitBeatsSingle && bestSplit) {
    assert.equal(comparison.autoBest?.kind, 'split');
    assert.equal(comparison.selected?.kind, 'split');
    assert.equal(comparison.selected?.total, bestSplit.total);
    assert.deepEqual(comparison.selected?.storesUsed, bestSplit.pair);
  } else {
    assert.equal(bestSplit, null, 'no split is offered when it does not beat the cheapest single store');
    assert.equal(comparison.autoBest?.kind, 'single');
    assert.equal(comparison.selected?.kind, 'single');
    assert.equal(comparison.selected?.total, bestSingle.total);
    assert.deepEqual(comparison.selected?.storesUsed, [bestSingle.storeId]);
  }

  // Strategy override: single store.
  const singleSettings = settingsWith({ listStrategy: { mode: 'single', singleStoreId: bestSingle.storeId } });
  const singleEval = evaluatePlan(plan, singleSettings, DEFAULT_STORES, NOW);
  assert.equal(singleEval.comparison.selected?.kind, 'single');
  assert.equal(singleEval.comparison.selected?.storesUsed.length, 1);
  assert.equal(singleEval.comparison.selected?.storesUsed[0], bestSingle.storeId);
  assert.equal(singleEval.comparison.selected?.total, bestSingle.total);
  assert.equal(singleEval.grocery.length, 1);
  assert.equal(singleEval.total, bestSingle.total);

  // Strategy override: two-store split. Without a cheaper split it falls back to the cheapest single store.
  const splitSettings = settingsWith({ listStrategy: { mode: 'split' } });
  const splitEval = evaluatePlan(plan, splitSettings, DEFAULT_STORES, NOW);
  if (bestSplit) {
    assert.equal(splitEval.comparison.selected?.kind, 'split');
    assert.equal(splitEval.comparison.selected?.storesUsed.length, 2);
    assert.equal(splitEval.comparison.selected?.total, bestSplit.total);
    assert.equal(splitEval.grocery.length, 2);
    assert.equal(splitEval.total, bestSplit.total);
    const groupTotals = splitEval.grocery.map((group) => group.total);
    assert.ok(Math.abs(groupTotals.reduce((sum, value) => sum + value, 0) - bestSplit.total) < 0.06);
  } else {
    assert.equal(splitEval.comparison.selected?.kind, 'single');
    assert.equal(splitEval.comparison.selected?.total, bestSingle.total);
  }

  // Direct comparison API gives the same best options.
  const needs: NeedLine[] = evaluation.needs.map((need) => ({
    ingredientId: need.ingredientId,
    qty: need.qty,
    unit: need.unit,
  }));
  const direct = computeComparison(new PricingBook(DEFAULT_STORES, NOW), needs, 'auto');
  assert.equal(direct.bestSingle?.storeId, bestSingle.storeId);
  assert.equal(Boolean(direct.bestSplit), Boolean(bestSplit));
  if (direct.bestSplit && bestSplit) {
    assert.ok(Math.abs(direct.bestSplit.total - bestSplit.total) < 0.05);
  }
  assert.ok(Math.abs((direct.selected?.total ?? 0) - (comparison.selected?.total ?? -1)) < 0.05);
  assert.equal(direct.selected?.kind, comparison.selected?.kind);
});

test('a real cheaper split is offered when a chain store beats the baseline on part of the list', () => {
  const settings = settingsWith({});
  const stores = ['heb', 'wegmans'];
  const plan = generatePlan(settings, stores, SEED, NOW);
  const evaluation = evaluatePlan(plan, settings, stores, NOW);
  const comparison = evaluation.comparison;
  assert.ok(comparison.bestSingle);
  const bestSingle = comparison.bestSingle!;
  const bestSplit = comparison.bestSplit;
  if (bestSplit) {
    assert.ok(bestSplit.total < bestSingle.total - 0.004);
    assert.equal(comparison.splitBeatsSingle, true);
    assert.equal(comparison.selected?.kind, 'split');
    assert.ok(bestSplit.itemCounts[bestSplit.pair[0]] > 0 && bestSplit.itemCounts[bestSplit.pair[1]] > 0);
    assert.notEqual(bestSplit.pair[0], bestSplit.pair[1]);
  } else {
    assert.equal(comparison.selected?.kind, 'single');
  }
});

test('stores in the fixed list have a clear source tier', () => {
  assert.equal(STORES.length, 31);
  assert.equal(STORES.filter((store) => store.sourceTier === 'official-api').length, 1);
  assert.ok(STORES.find((store) => store.id === 'kroger')?.liveConnector);
  for (const store of STORES) {
    assert.ok(store.adUrl.startsWith('https://'), `${store.name} needs an official ad URL`);
    assert.ok(store.sourceUrl.startsWith('https://'), `${store.name} needs a source URL`);
    assert.ok(!store.sourceNote.toLowerCase().includes('scrape'), `${store.name} note mentions scraping`);
  }
});

test('fish and shellfish groups always carry their allergens and block recipes', () => {
  for (const ingredient of INGREDIENTS) {
    if (ingredient.groups.includes('fish')) {
      assert.ok(ingredient.allergens.includes('fish'), `${ingredient.id} is fish but lacks the fish allergen`);
    }
    if (ingredient.groups.includes('shellfish')) {
      assert.ok(
        ingredient.allergens.includes('shellfish'),
        `${ingredient.id} is shellfish but lacks the shellfish allergen`,
      );
    }
    if (ingredient.groups.includes('dairy')) {
      assert.ok(ingredient.allergens.includes('milk'), `${ingredient.id} is dairy but lacks the milk allergen`);
    }
    if (ingredient.groups.includes('egg')) {
      assert.ok(ingredient.allergens.includes('eggs'), `${ingredient.id} is egg but lacks the egg allergen`);
    }
  }
  const fishRecipes = RECIPES.filter((recipe) =>
    recipe.ingredients.some((item) => INGREDIENT_BY_ID[item.ingredientId]?.groups.includes('fish')),
  );
  const shellfishRecipes = RECIPES.filter((recipe) =>
    recipe.ingredients.some((item) => INGREDIENT_BY_ID[item.ingredientId]?.groups.includes('shellfish')),
  );
  assert.ok(fishRecipes.length >= 3, 'expected salmon, cod, and tuna recipes');
  assert.ok(shellfishRecipes.length >= 1, 'expected a shrimp or curry recipe');
  for (const recipe of fishRecipes) {
    assert.ok(getRecipeAllergens(recipe).includes('fish'), `${recipe.name} must disclose fish`);
  }
  for (const recipe of shellfishRecipes) {
    assert.ok(getRecipeAllergens(recipe).includes('shellfish'), `${recipe.name} must disclose shellfish`);
  }
  const fishFree = settingsWith({ allergies: ['fish'], budget: 500 });
  const shellfishFree = settingsWith({ allergies: ['shellfish'], budget: 500 });
  for (const recipe of RECIPES) {
    if (getRecipeAllergens(recipe).includes('fish')) {
      assert.equal(recipeAllowed(recipe, fishFree), false, `${recipe.name} must be blocked for a fish allergy`);
    }
    if (getRecipeAllergens(recipe).includes('shellfish')) {
      assert.equal(
        recipeAllowed(recipe, shellfishFree),
        false,
        `${recipe.name} must be blocked for a shellfish allergy`,
      );
    }
  }
  const fishPlan = generatePlan(fishFree, DEFAULT_STORES, SEED, NOW);
  checkPlanRules(fishPlan, fishFree, DEFAULT_STORES, NOW, 'fish allergy');
  const shellfishPlan = generatePlan(shellfishFree, DEFAULT_STORES, SEED, NOW);
  const shellfishEval = checkPlanRules(shellfishPlan, shellfishFree, DEFAULT_STORES, NOW, 'shellfish allergy');
  for (const view of shellfishEval.slots) {
    if (!view.recipe) continue;
    assert.ok(!getRecipeAllergens(view.recipe).includes('shellfish'), `${view.recipe.name} contains shellfish`);
  }
});

test('bulk needs above 24 packages still price as full packages', () => {
  const offer: StoreOffer = {
    storeId: 'heb',
    ingredientId: 'chickpeas',
    packs: [{ label: '15 oz can', size: 1, regularPrice: 1.5, salePrice: 1.5 }],
    deal: null,
  };
  const priced = priceNeedFromOffer(offer, 32, 'can', NOW);
  assert.equal(priced.complete, true);
  assert.equal(priced.lines[0].units, 32);
  assert.equal(priced.boughtQty, 32);
  assert.equal(priced.total, 48);
});

test('maximum household settings still produce a priced grocery list', () => {
  const settings = settingsWith({ people: 8, days: 7, mealsPerDay: 5, budget: 5000, atHome: [] });
  const plan = generatePlan(settings, DEFAULT_STORES, SEED, NOW);
  const evaluation = checkPlanRules(plan, settings, DEFAULT_STORES, NOW, 'max settings');
  assert.equal(evaluation.slots.length, 35);
  assert.equal(evaluation.budget.priced, true);
  assert.ok(evaluation.comparison.selected, 'max settings must have a complete store option');
  assert.ok(evaluation.total > 0);
  assert.ok(evaluation.grocery.length > 0);
  assert.equal(evaluation.issues.filter((issue) => issue.code === 'no_pricing').length, 0);
  const maxPacks = Math.max(
    ...evaluation.grocery.flatMap((group) =>
      group.sections.flatMap((section) =>
        section.items.map((item) => item.packages.reduce((sum, pack) => sum + pack.units, 0)),
      ),
    ),
  );
  assert.ok(maxPacks >= 24, `expected a bulk item that reaches the old 24-pack cap, got ${maxPacks}`);
});

test('normalizePlan drops recipes that fail a newly added filter', () => {
  const baseSettings = settingsWith({});
  const plan = generatePlan(baseSettings, DEFAULT_STORES, SEED, NOW);
  const milkFree = settingsWith({ allergies: ['milk'], budget: 500 });
  const ctx = createPlanContext(milkFree, DEFAULT_STORES, NOW, SEED);
  const normalized = normalizePlan(plan, ctx);
  const evaluation = evaluatePlanWithContext(normalized, ctx);
  for (const view of evaluation.slots) {
    if (!view.recipe) continue;
    assert.ok(recipeAllowed(view.recipe, milkFree), `${view.recipe.name} breaks a filter after normalizePlan`);
    assert.ok(!getRecipeAllergens(view.recipe).includes('milk'), `${view.recipe.name} still contains milk`);
  }
  const dairyIds = new Set(INGREDIENTS.filter((item) => item.allergens.includes('milk')).map((item) => item.id));
  for (const group of evaluation.grocery) {
    for (const section of group.sections) {
      for (const item of section.items) {
        assert.ok(!dairyIds.has(item.ingredientId), `${item.name} is dairy and should not be on the list`);
      }
    }
  }
  const byId = new Map(normalized.slots.map((slot) => [slot.id, slot]));
  for (const slot of normalized.slots) {
    if (slot.kind === 'leftover') {
      const source = slot.leftoverFromSlotId ? byId.get(slot.leftoverFromSlotId) : undefined;
      assert.ok(source && source.kind === 'cook', `${slot.id} leftover needs a cooked source`);
      assert.equal(source?.coversLeftoverSlotId, slot.id);
      assert.equal(source?.recipeId, slot.recipeId);
    }
    if (slot.coversLeftoverSlotId) {
      const target = byId.get(slot.coversLeftoverSlotId);
      assert.ok(target && target.kind === 'leftover' && target.leftoverFromSlotId === slot.id);
    }
  }

  // Tamper: force a forbidden recipe into a cooked slot while a fish allergy is active.
  const fishFree = settingsWith({ allergies: ['fish'], days: 3, budget: 500 });
  const fishCtx = createPlanContext(fishFree, DEFAULT_STORES, NOW, SEED);
  const fishPlan = generatePlan(settingsWith({ days: 3 }), DEFAULT_STORES, SEED, NOW);
  const targetSlot = fishPlan.slots.find((slot) => slot.kind === 'cook');
  assert.ok(targetSlot, 'expected a cooked slot');
  const forbidden = RECIPES.find(
    (recipe) => recipe.mealType === targetSlot!.mealType && !recipeAllowed(recipe, fishFree),
  );
  assert.ok(forbidden, 'expected a forbidden recipe for the chosen meal type');
  targetSlot!.recipeId = forbidden!.id;
  const repaired = normalizePlan(fishPlan, fishCtx);
  for (const slot of repaired.slots) {
    if (!slot.recipeId) continue;
    const recipe = RECIPES.find((candidate) => candidate.id === slot.recipeId);
    assert.ok(recipe && recipeAllowed(recipe, fishFree), 'tampered slot must be replaced with an allowed recipe');
  }
});

test('real price engine: BLS averages, chain medians, and tagged estimates', () => {
  const book = buildSnapshotPriceBook(['heb', 'whole_foods', 'wegmans', 'trader_joes'], NOW);
  assert.equal(Object.keys(book.offers.whole_foods).length, INGREDIENTS.length);

  // Whole Foods eggs use the observed chain medians for both carton sizes.
  const wfEggs = book.offers.whole_foods.eggs;
  assert.equal(wfEggs.evidence?.kind, 'wholefoods');
  assert.equal(wfEggs.evidence?.estimate, false);
  assert.equal(wfEggs.evidence?.scope, 'chain');
  assert.equal(wfEggs.packs.length, 2);
  assert.equal(wfEggs.packs[0].regularPrice, 3.99);
  assert.equal(wfEggs.packs[1].regularPrice, 5.79);

  // H-E-B has no chain data: the BLS monthly average drives the price ($2.301 per dozen -> $2.30 per 12).
  const hebEggs = book.offers.heb.eggs;
  assert.equal(hebEggs.evidence?.kind, 'bls');
  assert.equal(hebEggs.evidence?.scope, 'national');
  assert.equal(hebEggs.packs[0].regularPrice, 2.3);

  // An ingredient no public source covers is flagged as an estimate at every store.
  assert.equal(book.offers.heb.olive_oil.evidence?.estimate, true);
  assert.equal(book.offers.heb.olive_oil.evidence?.short, 'Estimate');
  assert.equal(book.offers.whole_foods.olive_oil.evidence?.estimate, true);

  // Wegmans uses its own in-store medians (milk 1 gal $3.09).
  const wegmansMilk = book.offers.wegmans.milk;
  assert.equal(wegmansMilk.evidence?.kind, 'wegmans');
  assert.equal(wegmansMilk.packs[0].regularPrice, 3.09);

  // Baseline stores share identical offers for the same ingredient; no invented jitter or deals.
  assert.deepEqual(book.offers.heb.eggs.packs, book.offers.trader_joes.eggs.packs);
  for (const store of Object.values(book.offers)) {
    for (const offer of Object.values(store)) {
      assert.equal(offer.deal, null, 'the price book never invents a deal');
      assert.ok(offer.evidence, 'every offer carries its source');
      assert.ok(offer.packs.every((pack) => pack.salePrice === pack.regularPrice));
    }
  }
  assert.equal(book.coverage.totalOffers, 4 * INGREDIENTS.length);
  assert.ok(book.coverage.realOffers >= INGREDIENTS.length, 'whole catalog must have a real public price for many items');
  assert.ok(book.coverage.estimateOffers > 0, 'some specialty items remain tagged estimates');
  assert.ok(book.trends.length >= 15);
  assert.ok(book.trends.some((trend) => trend.change12mPct !== null));
  assert.equal(book.deals.length, 0);
  assert.ok(book.sources.some((source) => source.id === 'openprices'));
  assert.ok(book.sources.some((source) => source.id === 'bls' && source.ok));
});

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
