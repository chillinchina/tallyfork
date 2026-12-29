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
  const wfBasket = PRICE_SNAPSHOT_RAW.basket.chains.whole_foods.items;
  assert.equal(wfEggs.packs[0].regularPrice, round2(wfBasket.eggs_large_12.median));
  assert.equal(wfEggs.packs[1].regularPrice, round2(wfBasket.eggs_large_18.median));

  // H-E-B has no chain data: the BLS monthly average drives the price (per dozen -> 12-pack).
  const hebEggs = book.offers.heb.eggs;
  assert.equal(hebEggs.evidence?.kind, 'bls');
  assert.equal(hebEggs.evidence?.scope, 'national');
  assert.equal(hebEggs.packs[0].regularPrice, round2(PRICE_SNAPSHOT_RAW.bls.items.eggs.price));

  // An ingredient no public source covers is flagged as an estimate at every store.
  assert.equal(book.offers.heb.olive_oil.evidence?.estimate, true);
  assert.equal(book.offers.heb.olive_oil.evidence?.short, 'Estimate');
  assert.equal(book.offers.whole_foods.olive_oil.evidence?.estimate, true);

  // Wegmans uses its own in-store medians (the snapshot's milk 1 gal median).
  const wegmansMilk = book.offers.wegmans.milk;
  assert.equal(wegmansMilk.evidence?.kind, 'wegmans');
  assert.equal(wegmansMilk.packs[0].regularPrice, round2(PRICE_SNAPSHOT_RAW.basket.chains.wegmans.items.milk_whole_1gal.median));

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
  assert.ok(book.coverage.realOffers >= 4 * 40, 'the hand-written staples carry real public prices at every store');
  assert.ok(book.coverage.realOffers < book.coverage.totalOffers, 'generated catalog items stay tagged estimates');
  assert.ok(book.coverage.estimateOffers > 4 * 20_000, 'generated catalog items are estimates at every store');
  assert.equal(book.coverage.realOffers + book.coverage.estimateOffers, book.coverage.totalOffers);
  const gouda = book.offers.heb.gouda_cheese;
  assert.ok(gouda, 'generated ingredients get an offer at every store');
  assert.equal(gouda.evidence?.estimate, true, 'generated ingredients never claim a real public price');
  assert.equal(gouda.evidence?.short, 'Estimate');
  const halibut = book.offers.whole_foods.halibut_fillets;
  assert.equal(halibut.evidence?.estimate, true);
  assert.ok(halibut.packs.length >= 1 && halibut.packs[0].regularPrice > 0);
  assert.ok(book.trends.length >= 15);
  assert.ok(book.trends.some((trend) => trend.change12mPct !== null));
  assert.equal(book.deals.length, 0);
  assert.ok(book.sources.some((source) => source.id === 'openprices'));
  assert.ok(book.sources.some((source) => source.id === 'bls' && source.ok));
});

