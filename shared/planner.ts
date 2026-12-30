import type {
  Allergen,
  BudgetStatus,
  DaySummary,
  Deal,
  Diet,
  GroceryItemView,
  GrocerySection,
  GroceryStoreGroup,
  MealPlan,
  MealType,
  PlanEvaluation,
  PlanIssue,
  PlanSlot,
  PriceBookData,
  PriceEvidence,
  PricedNeed,
  Recipe,
  RecipeBatch,
  Settings,
  SlotView,
  SwapCandidate,
} from './types';
import { ALLERGEN_LABELS, APPETITE_FACTORS, MEAL_TYPE_LABELS, MEAL_TYPE_ORDER, SECTION_ORDER } from './types';
import { INGREDIENT_BY_ID, hashUnit, isDealActive, round2 } from './catalog';
import { PricingBook, computeComparison, type NeedLine } from './pricing';
import {
  RECIPES,
  RECIPE_BY_ID,
  getRecipeAllergens,
  getRecipeDiets,
  recipeMatchesAppliances,
} from './recipes';

export const DEFAULT_SETTINGS: Settings = {
  budget: 175,
  budgetPeriod: 'week',
  people: 2,
  days: 7,
  mealsPerDay: 3,
  appetite: 'normal',
  appliances: ['stove', 'oven', 'microwave', 'air_fryer', 'toaster_oven'],
  fridgeSpace: 'medium',
  diets: [],
  allergies: [],
  dislikes: [],
  skill: 2,
  maxTime: 45,
  cuisines: [],
  atHome: ['olive_oil'],
  reuseLeftovers: true,
  listStrategy: { mode: 'auto' },
};

export const DEFAULT_STORES = ['heb', 'whole_foods', 'trader_joes', 'target', 'sprouts'];

/** Portions each person eats at a meal. Normal is one serving. */
export function appetiteFactor(settings: Pick<Settings, 'appetite'>): number {
  return APPETITE_FACTORS[settings.appetite] ?? 1;
}

/** Servings one meal makes for the household at the chosen portion size. */
export function householdServings(settings: Pick<Settings, 'people' | 'appetite'>): number {
  return settings.people * appetiteFactor(settings);
}

/**
 * Servings the recipe sheet opens with for a recipe in the current plan.
 * A single batch that covers a leftover lunch counts the next-day meal too.
 */
export function plannedRecipeServings(
  recipeId: string | null | undefined,
  batches: RecipeBatch[],
  settings: Pick<Settings, 'people' | 'appetite'>,
): number | undefined {
  if (!recipeId) return undefined;
  const perMeal = householdServings(settings);
  const batch = batches.find((entry) => entry.recipeId === recipeId);
  const cooksForLeftovers =
    batch !== undefined &&
    batch.batches === 1 &&
    batch.slots.some((slot) => Boolean(slot.coversLeftoverSlotId));
  return perMeal * (cooksForLeftovers ? 2 : 1);
}

// ---------------------------------------------------------------------------
// Hard filters and meal schedule
// ---------------------------------------------------------------------------

export function recipeAllowed(recipe: Recipe, settings: Settings): boolean {
  const allergens = getRecipeAllergens(recipe);
  if (allergens.some((allergen) => settings.allergies.includes(allergen))) return false;
  if (recipe.ingredients.some((item) => settings.dislikes.includes(item.ingredientId))) return false;
  const diets = getRecipeDiets(recipe);
  if (!settings.diets.every((diet) => diets.includes(diet))) return false;
  if (!recipeMatchesAppliances(recipe, settings.appliances)) return false;
  if (recipe.skill > settings.skill) return false;
  if (settings.maxTime > 0 && recipe.totalMin > settings.maxTime) return false;
  return true;
}

export function getMealPattern(mealsPerDay: number): MealType[] {
  switch (Math.max(1, Math.min(5, Math.round(mealsPerDay)))) {
    case 1:
      return ['dinner'];
    case 2:
      return ['lunch', 'dinner'];
    case 3:
      return ['breakfast', 'lunch', 'dinner'];
    case 4:
      return ['breakfast', 'lunch', 'dinner', 'snack'];
    default:
      return ['breakfast', 'lunch', 'dinner', 'snack', 'snack'];
  }
}

export interface ScheduleItem {
  slotId: string;
  day: number;
  index: number;
  mealType: MealType;
}

export function buildSchedule(settings: Settings): ScheduleItem[] {
  const pattern = getMealPattern(settings.mealsPerDay);
  const days = Math.max(1, Math.min(7, Math.round(settings.days)));
  const items: ScheduleItem[] = [];
  for (let day = 0; day < days; day += 1) {
    pattern.forEach((mealType, index) => {
      items.push({ slotId: `d${day}-m${index}-${mealType}`, day, index, mealType });
    });
  }
  return items;
}

export function leftoverLimit(settings: Settings): number {
  if (!settings.reuseLeftovers) return 0;
  if (settings.days <= 1 || settings.mealsPerDay < 2) return 0;
  const base = settings.fridgeSpace === 'small' ? 1 : settings.fridgeSpace === 'medium' ? 3 : 4;
  return Math.min(base, settings.days - 1);
}

// ---------------------------------------------------------------------------
// Planning context
// ---------------------------------------------------------------------------

export interface PlanContext {
  settings: Settings;
  storeIds: string[];
  hasStores: boolean;
  now: Date;
  seed: number;
  book: PricingBook;
  allowedByType: Record<MealType, Recipe[]>;
  /** How hard the planner pushes the price down. Smaller when the budget is generous. */
  costWeight: number;
  /** 0 for a tight budget, up to 1 when the budget is generous. */
  luxury: number;
  /** Budget per serving per meal slot. */
  perServingBudget: number;
  /** Lazily built cheap-first / fast-first orderings of each meal type's allowed recipes. */
  cheapOrder: Partial<Record<MealType, Recipe[]>>;
  fastOrder: Partial<Record<MealType, Recipe[]>>;
  dealIndex: Map<string, Map<string, Deal>>;
  costCache: Map<string, number>;
  dealIdsCache: Map<string, string[]>;
  estimateCache: Map<string, number>;
  baseIssues: PlanIssue[];
  recipeCostPerServing: (recipeId: string) => number;
  recipeDealIds: (recipeId: string) => string[];
  /** Number of distinct ingredients in a recipe that have no public price (priced from an estimate). */
  recipeEstimateCount: (recipeId: string) => number;
}

export function createPlanContext(
  settings: Settings,
  storeIds: string[],
  now: Date = new Date(),
  seed = 1,
  bookData?: PriceBookData,
): PlanContext {
  const book = new PricingBook(storeIds, now, bookData);
  const validIds = book.storeIds;
  const hasStores = storeIds.length > 0;
  // In "one store" mode, recipe costs and sale badges follow the chosen store only.
  const preferredSingle =
    settings.listStrategy.mode === 'single' ? settings.listStrategy.singleStoreId : undefined;
  const estimateStoreIds =
    preferredSingle && validIds.includes(preferredSingle) ? [preferredSingle] : validIds;

  const allowedByType: Record<MealType, Recipe[]> = {
    breakfast: [],
    lunch: [],
    dinner: [],
    snack: [],
  };
  for (const recipe of RECIPES) {
    if (recipeAllowed(recipe, settings)) allowedByType[recipe.mealType].push(recipe);
  }

  // With a generous budget, price matters less and the seed can pick nicer dishes.
  // With a tight budget, the cheapest good recipe wins.
  const slotCount = Math.max(1, Math.round(settings.days)) * getMealPattern(settings.mealsPerDay).length;
  // Portion size is left out here: eating less does not make recipe choice richer.
  const perServingBudget = Math.max(0, settings.budget) / (slotCount * Math.max(1, settings.people));
  const luxury = Math.max(0, Math.min(1, (perServingBudget - 4.5) / 8));
  const costWeight = 1.2 - luxury * 0.85;

  const dealIndex = new Map<string, Map<string, Deal>>();
  for (const deal of book.activeDeals(estimateStoreIds)) {
    if (!deal.ingredientId || !isDealActive(deal, now)) continue;
    let storeMap = dealIndex.get(deal.storeId);
    if (!storeMap) {
      storeMap = new Map();
      dealIndex.set(deal.storeId, storeMap);
    }
    // Keep the strongest discount if a feed ever supplies duplicates.
    const existing = storeMap.get(deal.ingredientId);
    if (!existing || deal.savings > existing.savings) storeMap.set(deal.ingredientId, deal);
  }

  const costCache = new Map<string, number>();
  const dealIdsCache = new Map<string, string[]>();
  const estimateCache = new Map<string, number>();
  const realPriceCache = new Map<string, boolean>();
  const hasPublicPrice = (ingredientId: string): boolean => {
    const cached = realPriceCache.get(ingredientId);
    if (cached !== undefined) return cached;
    const real = estimateStoreIds.some((storeId) => {
      const offer = book.getOffer(storeId, ingredientId);
      return Boolean(offer?.evidence && !offer.evidence.estimate);
    });
    realPriceCache.set(ingredientId, real);
    return real;
  };

  const recipeCostPerServing = (recipeId: string): number => {
    const cached = costCache.get(recipeId);
    if (cached !== undefined) return cached;
    const recipe = RECIPE_BY_ID[recipeId];
    if (!recipe) return 0;
    let total = 0;
    for (const item of recipe.ingredients) {
      const unitPrice = book.cheapestUnitPrice(item.ingredientId, estimateStoreIds) ?? 0;
      total += unitPrice * item.qty;
    }
    const perServing = round2(total / recipe.baseServings);
    costCache.set(recipeId, perServing);
    return perServing;
  };

  const recipeDealIds = (recipeId: string): string[] => {
    const cached = dealIdsCache.get(recipeId);
    if (cached) return cached;
    const recipe = RECIPE_BY_ID[recipeId];
    if (!recipe) return [];
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const item of recipe.ingredients) {
      if (seen.has(item.ingredientId)) continue;
      seen.add(item.ingredientId);
      const onSale = estimateStoreIds.some((storeId) => dealIndex.get(storeId)?.has(item.ingredientId));
      if (onSale) ids.push(item.ingredientId);
    }
    dealIdsCache.set(recipeId, ids);
    return ids;
  };

  const recipeEstimateCount = (recipeId: string): number => {
    const cached = estimateCache.get(recipeId);
    if (cached !== undefined) return cached;
    const recipe = RECIPE_BY_ID[recipeId];
    if (!recipe) return 0;
    const seen = new Set<string>();
    let count = 0;
    for (const item of recipe.ingredients) {
      if (seen.has(item.ingredientId)) continue;
      seen.add(item.ingredientId);
      if (!hasPublicPrice(item.ingredientId)) count += 1;
    }
    estimateCache.set(recipeId, count);
    return count;
  };

  const baseIssues: PlanIssue[] = [];
  if (!hasStores) {
    baseIssues.push({ code: 'no_store', message: 'Pick at least one nearby store to price your plan.' });
  }
  if (Object.values(allowedByType).every((list) => list.length === 0)) {
    baseIssues.push({
      code: 'empty_library',
      message:
        'No recipe fits every filter right now. Try adding an appliance, choosing a longer max time, or relaxing a filter.',
    });
  }

  return {
    settings,
    storeIds: validIds,
    hasStores,
    now,
    seed,
    book,
    allowedByType,
    costWeight,
    luxury,
    perServingBudget,
    cheapOrder: {},
    fastOrder: {},
    dealIndex,
    costCache,
    dealIdsCache,
    estimateCache,
    baseIssues,
    recipeCostPerServing,
    recipeDealIds,
    recipeEstimateCount,
  };
}

// ---------------------------------------------------------------------------
// Scoring and plan generation
// ---------------------------------------------------------------------------

interface BuildState {
  recipeUses: Map<string, number>;
  cuisineUses: Map<string, number>;
  leftoverCount: number;
}

function freshState(): BuildState {
  return { recipeUses: new Map(), cuisineUses: new Map(), leftoverCount: 0 };
}

function recordUsage(recipe: Recipe, state: BuildState): void {
  state.recipeUses.set(recipe.id, (state.recipeUses.get(recipe.id) ?? 0) + 1);
  for (const cuisine of recipe.cuisines) {
    state.cuisineUses.set(cuisine, (state.cuisineUses.get(cuisine) ?? 0) + 1);
  }
}

function buildStateFromSlots(slots: PlanSlot[]): BuildState {
  const state = freshState();
  const recipeIdsUsed = new Set<string>();
  for (const slot of slots) {
    if (slot.kind === 'cook' && slot.recipeId && RECIPE_BY_ID[slot.recipeId]) {
      if (!recipeIdsUsed.has(slot.recipeId)) {
        recordUsage(RECIPE_BY_ID[slot.recipeId], state);
        recipeIdsUsed.add(slot.recipeId);
      }
      if (slot.coversLeftoverSlotId) state.leftoverCount += 1;
    }
  }
  return state;
}

/**
 * Nudge toward recipes whose prices come from public shelf data: each ingredient that
 * only has an estimate counts a little against a recipe, so a plan built on the growing
 * catalog keeps a solid share of public prices in its grocery list.
 */
const ESTIMATE_ITEM_WEIGHT = 6;

function scoreRecipe(
  recipe: Recipe,
  slot: { id: string; day: number; mealType: MealType },
  ctx: PlanContext,
  state: BuildState,
  allowLeftover: boolean,
): number {
  const cost = ctx.recipeCostPerServing(recipe.id);
  const deals = ctx.recipeDealIds(recipe.id);
  const estimates = ctx.recipeEstimateCount(recipe.id) * ESTIMATE_ITEM_WEIGHT;
  let score =
    deals.length * 1.15 - cost * ctx.costWeight - estimates + ctx.luxury * Math.min(cost, ctx.perServingBudget) * 0.36;
  if (ctx.settings.cuisines.length > 0) {
    if (recipe.cuisines.some((cuisine) => ctx.settings.cuisines.includes(cuisine))) score += 2.6;
  }
  const uses = state.recipeUses.get(recipe.id) ?? 0;
  score -= uses * 5.5;
  let cuisineMax = 0;
  for (const cuisine of recipe.cuisines) {
    cuisineMax = Math.max(cuisineMax, state.cuisineUses.get(cuisine) ?? 0);
  }
  score -= cuisineMax * 1.15;
  if (recipe.highProtein && (slot.mealType === 'dinner' || slot.mealType === 'lunch')) score += 0.25;
  if (allowLeftover && recipe.leftoverFriendly) score += 2.1;
  score += (hashUnit(`${ctx.seed}|${slot.id}|${recipe.id}`) - 0.5) * 1.0;
  return score;
}

function pickBestRecipe(
  candidates: Recipe[],
  slot: { id: string; day: number; mealType: MealType },
  ctx: PlanContext,
  state: BuildState,
  allowLeftover: boolean,
): Recipe | null {
  let best: Recipe | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const recipe of candidates) {
    const score = scoreRecipe(recipe, slot, ctx, state, allowLeftover);
    if (score > bestScore + 1e-9 || (Math.abs(score - bestScore) <= 1e-9 && best && recipe.name < best.name)) {
      best = recipe;
      bestScore = score;
    }
  }
  return best;
}

function findSlot(slots: PlanSlot[], id: string | undefined): PlanSlot | undefined {
  if (!id) return undefined;
  return slots.find((slot) => slot.id === id);
}

function clonePlan(plan: MealPlan): MealPlan {
  return { ...plan, slots: plan.slots.map((slot) => ({ ...slot })) };
}

/**
 * A cheap preview of what swapping one cooked slot to `recipe` would do, without
 * re-validating the whole plan. Mirrors applySwapWithContext for a cook slot.
 */
function projectedSwap(current: MealPlan, ctx: PlanContext, slot: PlanSlot, recipe: Recipe): MealPlan {
  if (!slot.coversLeftoverSlotId || recipe.leftoverFriendly) {
    const coverId = slot.coversLeftoverSlotId;
    return {
      ...current,
      slots: current.slots.map((candidate) => {
        if (candidate.id === slot.id) return { ...candidate, recipeId: recipe.id };
        if (coverId && candidate.id === coverId) return { ...candidate, recipeId: recipe.id };
        return candidate;
      }),
    };
  }
  const next = clonePlan(current);
  const nextSlot = next.slots.find((candidate) => candidate.id === slot.id);
  if (!nextSlot) return next;
  const target = nextSlot.coversLeftoverSlotId ? next.slots.find((candidate) => candidate.id === nextSlot.coversLeftoverSlotId) : undefined;
  delete nextSlot.coversLeftoverSlotId;
  nextSlot.recipeId = recipe.id;
  if (target) {
    target.kind = 'cook';
    delete target.leftoverFromSlotId;
    target.recipeId = null;
    const state = buildStateFromSlots(next.slots);
    const best = pickBestRecipe(ctx.allowedByType[target.mealType], target, ctx, state, false);
    if (best) target.recipeId = best.id;
  }
  return next;
}

/**
 * Repair leftover links after a swap or external change. Orphaned leftover
 * lunches become cooked meals again, and missing recipes are refilled with the
 * best allowed option. Hard filters are always respected.
 */
export function normalizePlan(plan: MealPlan, ctx: PlanContext): MealPlan {
  const next = clonePlan(plan);
  const slots = next.slots;
  const byId = new Map(slots.map((slot) => [slot.id, slot]));

  // 0. Drop any cooked recipe that no longer passes the hard filters (diet, allergy,
  //    dislike, appliance, skill, time). Leftover links that relied on it break in step 1.
  for (const slot of slots) {
    if (slot.kind !== 'cook' || !slot.recipeId) continue;
    const allowed = ctx.allowedByType[slot.mealType];
    if (!allowed.some((recipe) => recipe.id === slot.recipeId)) {
      slot.recipeId = null;
    }
  }

  // 1. Validate every leftover slot against its source dinner.
  for (const slot of slots) {
    if (slot.kind !== 'leftover') continue;
    const source = findSlot(slots, slot.leftoverFromSlotId);
    const sourceRecipe = source?.recipeId ? RECIPE_BY_ID[source.recipeId] : undefined;
    const valid =
      Boolean(source) &&
      source!.kind === 'cook' &&
      source!.coversLeftoverSlotId === slot.id &&
      source!.mealType === 'dinner' &&
      source!.day === slot.day - 1 &&
      Boolean(sourceRecipe?.leftoverFriendly) &&
      ctx.settings.reuseLeftovers;

    if (valid && source) {
      // Dinner swaps that stay leftover-friendly keep the leftover lunch in sync.
      slot.recipeId = source.recipeId;
      continue;
    }
    if (source && source.coversLeftoverSlotId === slot.id) {
      delete source.coversLeftoverSlotId;
    }
    slot.kind = 'cook';
    delete slot.leftoverFromSlotId;
    slot.recipeId = null;
  }

  // 2. Clear cook slots that point at a leftover link that no longer exists.
  for (const slot of slots) {
    if (slot.kind !== 'cook' || !slot.coversLeftoverSlotId) continue;
    const target = byId.get(slot.coversLeftoverSlotId);
    if (!target || target.kind !== 'leftover' || target.leftoverFromSlotId !== slot.id) {
      delete slot.coversLeftoverSlotId;
    } else {
      target.recipeId = slot.recipeId;
    }
  }

  // 3. Fill any unset cook slots with the best allowed recipe.
  const state = buildStateFromSlots(slots);
  for (const slot of slots) {
    if (slot.kind !== 'cook' || slot.recipeId) continue;
    const options = ctx.allowedByType[slot.mealType];
    if (!options.length) continue;
    const best = pickBestRecipe(options, slot, ctx, state, false);
    if (!best) continue;
    slot.recipeId = best.id;
    recordUsage(best, state);
  }

  return next;
}

/** Build a full plan with leftover reuse and budget-aware optimization. */
export function generatePlan(
  settings: Settings,
  storeIds: string[],
  seed: number = Math.floor(Date.now() % 1_000_000_000),
  now: Date = new Date(),
  bookData?: PriceBookData,
): MealPlan {
  const ctx = createPlanContext(settings, storeIds, now, seed, bookData);
  const schedule = buildSchedule(settings);
  const slots: PlanSlot[] = schedule.map((item) => ({
    id: item.slotId,
    day: item.day,
    mealType: item.mealType,
    recipeId: null,
    kind: 'cook',
  }));
  const state = freshState();
  const limit = leftoverLimit(settings);

  for (let i = 0; i < schedule.length; i += 1) {
    const item = schedule[i];
    const slot = slots[i];
    if (slot.kind === 'leftover') continue;
    const options = ctx.allowedByType[slot.mealType];
    if (!options.length) {
      slot.recipeId = null;
      continue;
    }

    let nextLunch: PlanSlot | null = null;
    if (
      slot.mealType === 'dinner' &&
      ctx.settings.reuseLeftovers &&
      state.leftoverCount < limit &&
      slot.day + 1 < settings.days
    ) {
      const candidateLunch = slots.find(
        (candidate) =>
          candidate.day === slot.day + 1 && candidate.mealType === 'lunch' && candidate.kind === 'cook' && !candidate.recipeId,
      );
      if (candidateLunch) nextLunch = candidateLunch;
    }

    const allowLeftover = Boolean(nextLunch);
    const chosen = pickBestRecipe(options, slot, ctx, state, allowLeftover);
    if (!chosen) continue;
    slot.recipeId = chosen.id;
    recordUsage(chosen, state);

    if (allowLeftover && nextLunch && chosen.leftoverFriendly) {
      nextLunch.kind = 'leftover';
      nextLunch.recipeId = chosen.id;
      nextLunch.leftoverFromSlotId = slot.id;
      slot.coversLeftoverSlotId = nextLunch.id;
      state.leftoverCount += 1;
    }
  }

  const plan: MealPlan = { slots, seed, generatedAt: now.toISOString() };
  const normalized = normalizePlan(plan, ctx);
  const initialEval = evaluatePlanWithContext(normalized, ctx);

  if (initialEval.total > 0 && initialEval.budget.over) {
    // A short budget-fitting pass only: the full "Make it cheaper" search runs when the user asks.
    const optimized = optimizeCheaper(normalized, ctx, { maxIterations: 4, stopWhenWithinBudget: false, marginalRanking: false });
    return optimized.plan;
  }
  return normalized;
}

// ---------------------------------------------------------------------------
// Evaluation: meal slots, recipe batches, full-package grocery list, budget
// ---------------------------------------------------------------------------

function coversValidLeftover(slot: PlanSlot, byId: Map<string, PlanSlot>): boolean {
  if (slot.kind !== 'cook' || !slot.coversLeftoverSlotId || !slot.recipeId) return false;
  const target = byId.get(slot.coversLeftoverSlotId);
  return Boolean(
    target &&
      target.kind === 'leftover' &&
      target.leftoverFromSlotId === slot.id &&
      target.recipeId === slot.recipeId,
  );
}

function isRealLeftover(slot: PlanSlot, byId: Map<string, PlanSlot>): boolean {
  if (slot.kind !== 'leftover' || !slot.leftoverFromSlotId || !slot.recipeId) return false;
  const source = byId.get(slot.leftoverFromSlotId);
  return Boolean(
    source &&
      source.kind === 'cook' &&
      source.coversLeftoverSlotId === slot.id &&
      source.recipeId === slot.recipeId,
  );
}

function buildGroceryGroups(selectedLines: PricedNeed[], storesUsed: string[]): GroceryStoreGroup[] {
  const linesByStore = new Map<string, PricedNeed[]>();
  for (const line of selectedLines) {
    if (!(line.needQty > 0) || !ingredientExists(line.ingredientId)) continue;
    const bucket = linesByStore.get(line.storeId) ?? [];
    bucket.push(line);
    linesByStore.set(line.storeId, bucket);
  }

  const groups: GroceryStoreGroup[] = [];
  for (const storeId of storesUsed) {
    const lines = linesByStore.get(storeId) ?? [];
    if (!lines.length) continue;
    const bySection = new Map<GrocerySection, GroceryItemView[]>();
    for (const line of lines) {
      const ingredient = INGREDIENT_BY_ID[line.ingredientId];
      const view: GroceryItemView = {
        key: `${storeId}:${line.ingredientId}`,
        ingredientId: line.ingredientId,
        name: ingredient.name,
        section: ingredient.section,
        unit: line.unit,
        needQty: line.needQty,
        boughtQty: line.boughtQty,
        extraQty: line.extraQty,
        packages: line.lines,
        total: line.total,
        regularTotal: line.regularTotal,
        savings: line.dealApplied ? line.savings : 0,
        dealApplied: line.dealApplied,
        deal: line.deal,
        evidence: line.evidence ?? {
          kind: 'estimate',
          label: `Tallyfork reference estimate — ${ingredient.name}`,
          short: 'Estimate',
          detail: 'No public price observation matches this item; reference price used.',
          observedAt: new Date().toISOString().slice(0, 10),
          url: '',
          scope: 'national',
          estimate: true,
        } satisfies PriceEvidence,
      };
      const bucket = bySection.get(ingredient.section) ?? [];
      bucket.push(view);
      bySection.set(ingredient.section, bucket);
    }
    const sections = SECTION_ORDER.map((section) => ({
      section,
      items: (bySection.get(section) ?? []).sort((a, b) => a.name.localeCompare(b.name)),
    })).filter((group) => group.items.length > 0);
    const allItems = sections.flatMap((group) => group.items);
    groups.push({
      storeId,
      sections,
      total: round2(allItems.reduce((sum, item) => sum + item.total, 0)),
      regularTotal: round2(allItems.reduce((sum, item) => sum + item.regularTotal, 0)),
      savings: round2(allItems.reduce((sum, item) => sum + item.savings, 0)),
    });
  }
  return groups;
}

function ingredientExists(ingredientId: string): boolean {
  return Boolean(INGREDIENT_BY_ID[ingredientId]);
}

export function evaluatePlanWithContext(plan: MealPlan, ctx: PlanContext): PlanEvaluation {
  const settings = ctx.settings;
  const servingsPerMeal = householdServings(settings);
  const ordered = plan.slots
    .map((slot, index) => ({ slot, index }))
    .sort(
      (a, b) =>
        a.slot.day - b.slot.day ||
        MEAL_TYPE_ORDER.indexOf(a.slot.mealType) - MEAL_TYPE_ORDER.indexOf(b.slot.mealType) ||
        a.index - b.index,
    )
    .map((entry) => entry.slot);
  const byId = new Map(ordered.map((slot) => [slot.id, slot]));
  const issues: PlanIssue[] = ctx.baseIssues.map((issue) => ({ ...issue }));
  const views: SlotView[] = [];
  const needsMap = new Map<string, number>();
  const atHomeSet = new Set<string>();

  const noOptionTypes = new Set<MealType>();

  for (const slot of ordered) {
    const recipe = slot.recipeId ? RECIPE_BY_ID[slot.recipeId] ?? null : null;
    if (!recipe) {
      if (slot.kind !== 'leftover' && !noOptionTypes.has(slot.mealType)) {
        noOptionTypes.add(slot.mealType);
        issues.push({
          code: 'no_option',
          slotId: slot.id,
          mealType: slot.mealType,
          message: `No ${MEAL_TYPE_LABELS[slot.mealType].toLowerCase()} recipe fits your current filters. Try adding an appliance, choosing a longer max time, or relaxing a filter.`,
        });
      }
      views.push({
        slot,
        recipe: null,
        estCost: 0,
        timeMin: 0,
        activeMin: 0,
        dealIngredientIds: [],
        isLeftover: false,
      });
      continue;
    }

    const dealIngredientIds = ctx.recipeDealIds(recipe.id);
    const leftover = isRealLeftover(slot, byId);
    if (leftover) {
      const source = slot.leftoverFromSlotId ? byId.get(slot.leftoverFromSlotId) : undefined;
      const sourceRecipe = source?.recipeId ? RECIPE_BY_ID[source.recipeId] : undefined;
      views.push({
        slot,
        recipe,
        estCost: 0,
        timeMin: 5,
        activeMin: 2,
        dealIngredientIds,
        isLeftover: true,
        leftoverSourceName: sourceRecipe?.name,
      });
      continue;
    }

    const cover = coversValidLeftover(slot, byId);
    const multiplier = cover ? 2 : 1;
    const perServing = ctx.recipeCostPerServing(recipe.id);
    const estCost = round2(perServing * servingsPerMeal * multiplier);
    const target = slot.coversLeftoverSlotId ? byId.get(slot.coversLeftoverSlotId) : undefined;
    const targetRecipe = target?.recipeId ? RECIPE_BY_ID[target.recipeId] : undefined;
    views.push({
      slot,
      recipe,
      estCost,
      timeMin: recipe.totalMin,
      activeMin: recipe.activeMin,
      dealIngredientIds,
      isLeftover: false,
      leftoverTargetName: cover ? targetRecipe?.name : undefined,
    });

    const scale = (servingsPerMeal / recipe.baseServings) * multiplier;
    for (const item of recipe.ingredients) {
      if (settings.atHome.includes(item.ingredientId)) {
        atHomeSet.add(item.ingredientId);
        continue;
      }
      needsMap.set(item.ingredientId, (needsMap.get(item.ingredientId) ?? 0) + item.qty * scale);
    }
  }

  const needs = Array.from(needsMap.entries())
    .map(([ingredientId, qty]) => ({
      ingredientId,
      qty: Math.round(qty * 1000) / 1000,
      unit: INGREDIENT_BY_ID[ingredientId]?.unit ?? 'each',
    }))
    .filter((need) => need.qty > 0 && ingredientExists(need.ingredientId))
    .sort((a, b) => {
      const sectionA = SECTION_ORDER.indexOf(INGREDIENT_BY_ID[a.ingredientId].section);
      const sectionB = SECTION_ORDER.indexOf(INGREDIENT_BY_ID[b.ingredientId].section);
      return sectionA - sectionB || INGREDIENT_BY_ID[a.ingredientId].name.localeCompare(INGREDIENT_BY_ID[b.ingredientId].name);
    });

  const comparison = computeComparison(
    ctx.book,
    needs as NeedLine[],
    settings.listStrategy.mode,
    settings.listStrategy.singleStoreId,
  );
  const selected = comparison.selected;
  const priced = Boolean(selected);

  const grocery: GroceryStoreGroup[] = selected
    ? buildGroceryGroups(selected.lines, selected.storesUsed)
    : [];
  let realItems = 0;
  let estimateItems = 0;
  let realCost = 0;
  let estimateCost = 0;
  for (const group of grocery) {
    for (const section of group.sections) {
      for (const item of section.items) {
        if (item.evidence.estimate) {
          estimateItems += 1;
          estimateCost += item.total;
        } else {
          realItems += 1;
          realCost += item.total;
        }
      }
    }
  }
  const totalItems = realItems + estimateItems;
  const dataMode: PlanEvaluation['dataMode'] =
    totalItems === 0 ? 'mixed' : estimateItems === 0 ? 'real' : realItems === 0 ? 'estimate' : 'mixed';
  const total = selected?.total ?? 0;
  const regularTotalValue = selected?.regularTotal ?? 0;
  const totalSaved = selected?.savings ?? 0;
  const dealsUsed = selected?.lines.filter((line) => line.dealApplied && line.needQty > 0).length ?? 0;

  if (!priced && ctx.hasStores && needs.length > 0 && views.some((view) => view.recipe)) {
    issues.push({
      code: 'no_pricing',
      message:
        'No single store or two-store split carries every item on this list, so it could not be priced. Add a nearby store or change your store picks.',
    });
  }

  const budgetValue = Math.max(0, settings.budget);
  const over = priced && total > budgetValue + 0.004;
  const budget: BudgetStatus = {
    budget: budgetValue,
    priced,
    total,
    difference: round2(budgetValue - total),
    over,
    shortfall: over ? round2(total - budgetValue) : 0,
    closestOption: total,
    autoCheapest: comparison.cheapestOverallTotal,
    autoCheapestKind: comparison.autoBest?.kind ?? null,
  };

  if (over && total > 0 && views.some((view) => view.recipe)) {
    issues.push({
      code: 'over_budget',
      message: `Budget is $${budget.shortfall.toFixed(2)} short. This is the closest option for your settings at $${total.toFixed(2)}.`,
    });
  }

  const batchMap = new Map<string, { slots: PlanSlot[]; totalServings: number; batches: number }>();
  for (const view of views) {
    if (view.isLeftover || !view.recipe) continue;
    const cover = coversValidLeftover(view.slot, byId);
    const servings = servingsPerMeal * (cover ? 2 : 1);
    const entry = batchMap.get(view.recipe.id) ?? { slots: [], totalServings: 0, batches: 0 };
    entry.slots.push(view.slot);
    entry.totalServings += servings;
    entry.batches += 1;
    batchMap.set(view.recipe.id, entry);
  }
  const batches: RecipeBatch[] = Array.from(batchMap.entries()).map(([recipeId, entry]) => {
    const costPerServing = ctx.recipeCostPerServing(recipeId);
    return {
      recipeId,
      slots: entry.slots,
      totalServings: entry.totalServings,
      batches: entry.batches,
      costPerServing,
      totalEstimatedCost: round2(costPerServing * entry.totalServings),
    };
  });

  const dayCount = Math.max(settings.days, ...ordered.map((slot) => slot.day + 1), 1);
  const days: DaySummary[] = [];
  for (let day = 0; day < dayCount; day += 1) {
    const daySlots = views.filter((view) => view.slot.day === day);
    days.push({
      day,
      slots: daySlots,
      cost: round2(daySlots.reduce((sum, view) => sum + view.estCost, 0)),
      timeMin: daySlots.reduce((sum, view) => sum + view.timeMin, 0),
    });
  }

  const atHomeUsed = Array.from(atHomeSet)
    .filter((id) => ingredientExists(id))
    .sort((a, b) => INGREDIENT_BY_ID[a].name.localeCompare(INGREDIENT_BY_ID[b].name));

  return {
    slots: views,
    days,
    batches,
    needs,
    atHomeUsed,
    grocery,
    comparison,
    total,
    regularTotal: regularTotalValue,
    totalSaved,
    dealsUsed,
    budget,
    totalTimeMin: views.reduce((sum, view) => sum + view.timeMin, 0),
    activeTimeMin: views.reduce((sum, view) => sum + view.activeMin, 0),
    leftoverCount: views.filter((view) => view.isLeftover).length,
    cookedMeals: views.filter((view) => view.recipe && !view.isLeftover).length,
    mealCount: views.filter((view) => view.recipe).length,
    issues,
    lastCheckedAt: ctx.now.toISOString(),
    dataMode,
    priceBasis: {
      realItems,
      estimateItems,
      totalItems,
      realCost: round2(realCost),
      estimateCost: round2(estimateCost),
    },
  };
}

export function evaluatePlan(
  plan: MealPlan,
  settings: Settings,
  storeIds: string[],
  now: Date = new Date(),
  bookData?: PriceBookData,
): PlanEvaluation {
  const ctx = createPlanContext(settings, storeIds, now, plan.seed, bookData);
  return evaluatePlanWithContext(plan, ctx);
}

// ---------------------------------------------------------------------------
// Swaps, "Make it cheaper" and "Make it faster"
// ---------------------------------------------------------------------------

export function applySwapWithContext(
  plan: MealPlan,
  ctx: PlanContext,
  slotId: string,
  recipeId: string,
): MealPlan {
  const base = normalizePlan(plan, ctx);
  const next = clonePlan(base);
  const slot = next.slots.find((candidate) => candidate.id === slotId);
  const recipe = RECIPE_BY_ID[recipeId];
  if (!slot || !recipe) return base;
  if (recipe.mealType !== slot.mealType) return base;
  if (!ctx.allowedByType[slot.mealType].some((candidate) => candidate.id === recipeId)) return base;

  if (slot.kind === 'leftover') {
    const source = findSlot(next.slots, slot.leftoverFromSlotId);
    if (source && source.coversLeftoverSlotId === slot.id) delete source.coversLeftoverSlotId;
    slot.kind = 'cook';
    delete slot.leftoverFromSlotId;
    slot.recipeId = recipeId;
  } else {
    slot.recipeId = recipeId;
  }
  return normalizePlan(next, ctx);
}

export function swapSlot(
  plan: MealPlan,
  slotId: string,
  recipeId: string,
  settings: Settings,
  storeIds: string[],
  now: Date = new Date(),
  bookData?: PriceBookData,
): MealPlan {
  const ctx = createPlanContext(settings, storeIds, now, plan.seed, bookData);
  return applySwapWithContext(plan, ctx, slotId, recipeId);
}

function swapSortScore(
  recipe: Recipe,
  slot: { id: string; day: number; mealType: MealType },
  ctx: PlanContext,
  state: BuildState,
): number {
  const cost = ctx.recipeCostPerServing(recipe.id);
  let score = ctx.recipeDealIds(recipe.id).length * 1.1 - cost * ctx.costWeight * 0.75;
  if (ctx.settings.cuisines.length > 0 && recipe.cuisines.some((cuisine) => ctx.settings.cuisines.includes(cuisine))) {
    score += 1.4;
  }
  score -= (state.recipeUses.get(recipe.id) ?? 0) * 2.2;
  score += (hashUnit(`${ctx.seed}|swap|${slot.id}|${recipe.id}`) - 0.5) * 0.4;
  return score;
}

export function getSwapCandidates(
  plan: MealPlan,
  slotId: string,
  settings: Settings,
  storeIds: string[],
  now: Date = new Date(),
  limit = 8,
  bookData?: PriceBookData,
): SwapCandidate[] {
  const ctx = createPlanContext(settings, storeIds, now, plan.seed, bookData);
  const base = normalizePlan(plan, ctx);
  const slot = base.slots.find((candidate) => candidate.id === slotId);
  if (!slot) return [];
  if (!ctx.allowedByType[slot.mealType].length) return [];
  const state = buildStateFromSlots(base.slots);
  const breakingLeftover = Boolean(slot.coversLeftoverSlotId && slot.kind === 'cook');
  const ranked = ctx.allowedByType[slot.mealType]
    .filter((recipe) => recipe.id !== slot.recipeId)
    .map((recipe) => ({ recipe, score: swapSortScore(recipe, slot, ctx, state) }))
    .sort((a, b) => b.score - a.score || a.recipe.name.localeCompare(b.recipe.name));
  let options = ranked.slice(0, limit);
  // When this swap would break a leftover lunch, always show a couple of dishes that
  // are not leftover-friendly too, so the choice is visible in the swap sheet.
  if (breakingLeftover && options.length && options.every(({ recipe }) => recipe.leftoverFriendly)) {
    const breakers = ranked.filter(({ recipe }) => !recipe.leftoverFriendly).slice(0, Math.min(2, limit));
    if (breakers.length) options = [...options.slice(0, limit - breakers.length), ...breakers];
  }

  return options.map(({ recipe }) => {
    const swapped = applySwapWithContext(base, ctx, slotId, recipe.id);
    const projected = evaluatePlanWithContext(swapped, ctx);
    return {
      recipe,
      costPerServing: ctx.recipeCostPerServing(recipe.id),
      timeMin: recipe.totalMin,
      dealIngredientIds: ctx.recipeDealIds(recipe.id),
      extraMeals: breakingLeftover && !recipe.leftoverFriendly ? 1 : 0,
      projectedTotal: projected.total,
    };
  });
}

export interface PlanSwapRecord {
  slotId: string;
  fromRecipeId: string;
  toRecipeId: string;
  amount: number;
}

export interface CheapResult {
  plan: MealPlan;
  evaluation: PlanEvaluation;
  saved: number;
  swaps: PlanSwapRecord[];
}

export interface FastResult {
  plan: MealPlan;
  evaluation: PlanEvaluation;
  savedMinutes: number;
  swaps: PlanSwapRecord[];
}

// With a recipe box this large, a full sort of every allowed recipe for every slot and every
// optimization pass is far too slow. Each meal type is sorted once per context, and
// the optimizer only looks at the first few dozen fresh recipes of that order.
const SHORTLIST = 36;

function usedRecipeIds(slot: PlanSlot, current: MealPlan): Set<string> {
  return new Set(
    current.slots
      .filter((candidate) => candidate.id !== slot.id && candidate.kind === 'cook' && candidate.recipeId)
      .map((candidate) => candidate.recipeId as string),
  );
}

function getCheapOrder(ctx: PlanContext, mealType: MealType): Recipe[] {
  let list = ctx.cheapOrder[mealType];
  if (!list) {
    list = ctx.allowedByType[mealType]
      .map((recipe) => ({
        recipe,
        rank:
          ctx.recipeCostPerServing(recipe.id) -
          ctx.recipeDealIds(recipe.id).length * 0.45 +
          ctx.recipeEstimateCount(recipe.id) * ESTIMATE_ITEM_WEIGHT,
      }))
      .sort((a, b) => a.rank - b.rank || a.recipe.name.localeCompare(b.recipe.name))
      .map((entry) => entry.recipe);
    ctx.cheapOrder[mealType] = list;
  }
  return list;
}

function getFastOrder(ctx: PlanContext, mealType: MealType): Recipe[] {
  let list = ctx.fastOrder[mealType];
  if (!list) {
    list = ctx.allowedByType[mealType]
      .slice()
      .sort((a, b) => a.totalMin - b.totalMin || a.name.localeCompare(b.name));
    ctx.fastOrder[mealType] = list;
  }
  return list;
}

/** Take the first `want` fresh recipes from an ordered list, then top up with repeats. */
function shortlistFrom(order: Recipe[], currentRecipeId: string, used: Set<string>, want: number): Recipe[] {
  const picks: Recipe[] = [];
  for (const recipe of order) {
    if (recipe.id === currentRecipeId || used.has(recipe.id)) continue;
    picks.push(recipe);
    if (picks.length >= SHORTLIST) break;
  }
  if (picks.length < want) {
    const seen = new Set(picks.map((recipe) => recipe.id));
    for (const recipe of order) {
      if (recipe.id === currentRecipeId || seen.has(recipe.id)) continue;
      picks.push(recipe);
      seen.add(recipe.id);
      if (picks.length >= SHORTLIST) break;
    }
  }
  return picks;
}

interface OptimizeCheaperOptions {
  maxIterations: number;
  stopWhenWithinBudget: boolean;
  /** Rank swap candidates by the cost of the ingredients they add to the list (default) or by plate cost. */
  marginalRanking?: boolean;
}

function optimizeCheaper(plan: MealPlan, ctx: PlanContext, options: OptimizeCheaperOptions): CheapResult {
  let current = normalizePlan(plan, ctx);
  let currentEval = evaluatePlanWithContext(current, ctx);
  const startTotal = currentEval.total;
  const swaps: PlanSwapRecord[] = [];

  for (let iteration = 0; iteration < options.maxIterations; iteration += 1) {
    if (options.stopWhenWithinBudget && !currentEval.budget.over) break;

    // How many cooked slots use each ingredient, so a swap can tell what the shopping list
    // would really add: dishes built from items already needed are the ones that save money.
    const ingredientSlots = new Map<string, number>();
    for (const other of current.slots) {
      if (other.kind !== 'cook' || !other.recipeId) continue;
      const recipe = RECIPE_BY_ID[other.recipeId];
      if (!recipe) continue;
      for (const id of new Set(recipe.ingredients.map((item) => item.ingredientId))) {
        ingredientSlots.set(id, (ingredientSlots.get(id) ?? 0) + 1);
      }
    }

    let bestMove: { plan: MealPlan; evaluation: PlanEvaluation; delta: number; record: PlanSwapRecord } | null = null;
    for (const slot of current.slots) {
      if (slot.kind !== 'cook' || !slot.recipeId) continue;
      const currentRecipe = RECIPE_BY_ID[slot.recipeId];
      if (!currentRecipe) continue;
      const currentIds = new Set(currentRecipe.ingredients.map((item) => item.ingredientId));
      const covered = (ingredientId: string): boolean => {
        const others = (ingredientSlots.get(ingredientId) ?? 0) - (currentIds.has(ingredientId) ? 1 : 0);
        return others > 0 || ctx.settings.atHome.includes(ingredientId);
      };
      const marginalCost = (recipe: Recipe): number => {
        const factor = householdServings(ctx.settings) / Math.max(1, recipe.baseServings);
        let sum = 0;
        for (const id of new Set(recipe.ingredients.map((item) => item.ingredientId))) {
          if (covered(id)) continue;
          const item = recipe.ingredients.find((entry) => entry.ingredientId === id);
          if (!item) continue;
          const unitPrice = ctx.book.cheapestUnitPrice(id, ctx.storeIds) ?? 0;
          sum += unitPrice * item.qty * factor;
        }
        return sum;
      };
      const shortlist = shortlistFrom(getCheapOrder(ctx, slot.mealType), currentRecipe.id, usedRecipeIds(slot, current), 5);
      const marginal = options.marginalRanking !== false;
      const ranked = shortlist
        .map((recipe) => ({
          recipe,
          rank: marginal
            ? marginalCost(recipe) -
              ctx.recipeDealIds(recipe.id).length * 0.45 -
              (slot.coversLeftoverSlotId && recipe.leftoverFriendly ? 0.2 : 0)
            : ctx.recipeCostPerServing(recipe.id) -
              ctx.recipeDealIds(recipe.id).length * 0.45 +
              ctx.recipeEstimateCount(recipe.id) * ESTIMATE_ITEM_WEIGHT -
              (slot.coversLeftoverSlotId && recipe.leftoverFriendly ? 0.2 : 0),
        }))
        .sort((a, b) => a.rank - b.rank || a.recipe.name.localeCompare(b.recipe.name))
        .slice(0, 5);

      for (const { recipe } of ranked) {
        const swapped = projectedSwap(current, ctx, slot, recipe);
        const evaluation = evaluatePlanWithContext(swapped, ctx);
        const delta = round2(currentEval.total - evaluation.total);
        if (delta <= 0.004) continue;
        if (
          !bestMove ||
          delta > bestMove.delta + 0.0001 ||
          (Math.abs(delta - bestMove.delta) <= 0.0001 && evaluation.totalTimeMin < bestMove.evaluation.totalTimeMin)
        ) {
          bestMove = {
            plan: swapped,
            evaluation,
            delta,
            record: {
              slotId: slot.id,
              fromRecipeId: currentRecipe.id,
              toRecipeId: recipe.id,
              amount: delta,
            },
          };
        }
      }
    }

    if (!bestMove) break;
    current = bestMove.plan;
    currentEval = bestMove.evaluation;
    swaps.push(bestMove.record);
  }

  return {
    plan: current,
    evaluation: currentEval,
    saved: round2(startTotal - currentEval.total),
    swaps,
  };
}

export function makePlanCheaper(
  plan: MealPlan,
  settings: Settings,
  storeIds: string[],
  now: Date = new Date(),
  maxIterations = 14,
  bookData?: PriceBookData,
): CheapResult {
  const ctx = createPlanContext(settings, storeIds, now, plan.seed, bookData);
  return optimizeCheaper(plan, ctx, { maxIterations, stopWhenWithinBudget: false });
}

export interface AutoCheaperResult extends CheapResult {
  /** True when the guard looked for cheaper recipes (the total rose or the plan is over budget). */
  triggered: boolean;
  /** Total before the change (previous settings, stores, or price book). */
  previousTotal: number;
  /** Total of the plan the guard started from, before any automatic swaps. */
  newTotalBefore: number;
  /** How much lower the final total is than newTotalBefore. */
  saved: number;
  swaps: PlanSwapRecord[];
  reason: 'price_rise' | 'over_budget' | 'none';
}

export interface ReconcileResult extends AutoCheaperResult {
  /** True when the returned plan comes from the previous plan because it is cheaper than the new one. */
  keptPrevious: boolean;
}

function planMatchesSchedule(plan: MealPlan, settings: Settings): boolean {
  const schedule = buildSchedule(settings);
  if (plan.slots.length !== schedule.length) return false;
  const byId = new Map(plan.slots.map((slot) => [slot.id, slot]));
  return schedule.every((item) => {
    const slot = byId.get(item.slotId);
    return Boolean(slot && slot.mealType === item.mealType && slot.day === item.day);
  });
}

/**
 * Reconcile a plan after a budget, settings, stores, or price change.
 * The cheaper of the new plan and the previous plan (normalized to the new settings) is the
 * starting point. If it costs more than `previousTotal`, the other candidate is over budget,
 * or the starting plan is over budget, cheaper recipes are swapped into the starting plan.
 * A regenerate, budget change, or price refresh therefore never leaves the total higher than
 * it can be.
 */
export function reconcilePlanChange(args: {
  previousPlan: MealPlan;
  nextPlan: MealPlan;
  previousTotal: number;
  settings: Settings;
  storeIds: string[];
  now?: Date;
  bookData?: PriceBookData;
  maxIterations?: number;
}): ReconcileResult {
  const { previousPlan, nextPlan, previousTotal, settings, storeIds, bookData, maxIterations = 8 } = args;
  const now = args.now ?? new Date();
  const ctx = createPlanContext(settings, storeIds, now, nextPlan.seed, bookData);
  const tolerance = Math.max(0.5, previousTotal * 0.02);

  const prepare = (plan: MealPlan) => {
    const normalized = normalizePlan(plan, ctx);
    return { plan: normalized, evaluation: evaluatePlanWithContext(normalized, ctx) };
  };

  const nextSide = prepare(nextPlan);
  const samePlan = previousPlan === nextPlan;
  const prevSide = !samePlan && planMatchesSchedule(previousPlan, settings) ? prepare(previousPlan) : null;
  const totalOf = (evaluation: PlanEvaluation) =>
    evaluation.budget.priced ? evaluation.total : Number.POSITIVE_INFINITY;

  const keepPreviousStart = Boolean(prevSide && totalOf(prevSide.evaluation) < totalOf(nextSide.evaluation) - 0.004);
  const start = keepPreviousStart && prevSide ? prevSide : nextSide;
  const other = keepPreviousStart ? nextSide : prevSide;

  const needsGuard = (evaluation: PlanEvaluation) =>
    evaluation.budget.priced && (evaluation.total > previousTotal + tolerance || evaluation.budget.over);
  const triggered = needsGuard(start.evaluation) || Boolean(other && needsGuard(other.evaluation));
  const run = (side: { plan: MealPlan; evaluation: PlanEvaluation }): CheapResult => {
    if (!triggered) {
      return { plan: side.plan, evaluation: side.evaluation, saved: 0, swaps: [] };
    }
    return optimizeCheaper(side.plan, ctx, { maxIterations, stopWhenWithinBudget: false });
  };

  // Only the better starting plan is trimmed. Optimizing the pricier plan as well could
  // replace a cheaper previous plan with a regenerated one, which reconcile must not do.
  const finalRun = run(start);

  const startTotal = totalOf(start.evaluation);
  const finalTotal = totalOf(finalRun.evaluation);
  const saved =
    Number.isFinite(startTotal) && Number.isFinite(finalTotal) ? round2(Math.max(0, startTotal - finalTotal)) : 0;
  const priceRose = previousTotal > 0 && Number.isFinite(startTotal) && startTotal > previousTotal + tolerance;
  const reason: ReconcileResult['reason'] = priceRose
    ? 'price_rise'
    : needsGuard(start.evaluation)
      ? 'over_budget'
      : 'none';
  return {
    plan: finalRun.plan,
    evaluation: finalRun.evaluation,
    saved,
    swaps: finalRun.swaps,
    triggered,
    previousTotal,
    newTotalBefore: Number.isFinite(startTotal) ? startTotal : 0,
    reason,
    keptPrevious: keepPreviousStart,
  };
}

/**
 * Automatic cheaper-recipe guard for one plan. Call after settings, stores, or prices change.
 * If the plan now costs more than the previous total (or is over budget), swap in cheaper
 * recipes until the total drops as far as it can go.
 */
export function autoCheaperAfterIncrease(
  plan: MealPlan,
  previousTotal: number,
  settings: Settings,
  storeIds: string[],
  now: Date = new Date(),
  bookData?: PriceBookData,
  maxIterations = 8,
): AutoCheaperResult {
  const result = reconcilePlanChange({
    previousPlan: plan,
    nextPlan: plan,
    previousTotal,
    settings,
    storeIds,
    now,
    bookData,
    maxIterations,
  });
  return {
    plan: result.plan,
    evaluation: result.evaluation,
    saved: result.saved,
    swaps: result.swaps,
    triggered: result.triggered,
    previousTotal: result.previousTotal,
    newTotalBefore: result.newTotalBefore,
    reason: result.reason,
  };
}

interface OptimizeFasterOptions {
  maxIterations: number;
}

function optimizeFaster(plan: MealPlan, ctx: PlanContext, options: OptimizeFasterOptions): FastResult {
  let current = normalizePlan(plan, ctx);
  let currentEval = evaluatePlanWithContext(current, ctx);
  const startTime = currentEval.totalTimeMin;
  const swaps: PlanSwapRecord[] = [];

  for (let iteration = 0; iteration < options.maxIterations; iteration += 1) {
    let bestMove: { plan: MealPlan; evaluation: PlanEvaluation; delta: number; record: PlanSwapRecord } | null = null;
    for (const slot of current.slots) {
      if (slot.kind !== 'cook' || !slot.recipeId) continue;
      const currentRecipe = RECIPE_BY_ID[slot.recipeId];
      if (!currentRecipe) continue;
      const fastest = shortlistFrom(getFastOrder(ctx, slot.mealType), currentRecipe.id, usedRecipeIds(slot, current), 5)
        .filter((recipe) => recipe.totalMin < currentRecipe.totalMin)
        .sort((a, b) => a.totalMin - b.totalMin || a.name.localeCompare(b.name))
        .slice(0, 5);

      for (const recipe of fastest) {
        const swapped = projectedSwap(current, ctx, slot, recipe);
        const evaluation = evaluatePlanWithContext(swapped, ctx);
        const delta = currentEval.totalTimeMin - evaluation.totalTimeMin;
        if (delta <= 0) continue;
        if (
          !bestMove ||
          delta > bestMove.delta ||
          (delta === bestMove.delta && evaluation.total < bestMove.evaluation.total - 0.004)
        ) {
          bestMove = {
            plan: swapped,
            evaluation,
            delta,
            record: {
              slotId: slot.id,
              fromRecipeId: currentRecipe.id,
              toRecipeId: recipe.id,
              amount: delta,
            },
          };
        }
      }
    }

    if (!bestMove) break;
    current = bestMove.plan;
    currentEval = bestMove.evaluation;
    swaps.push(bestMove.record);
  }

  return {
    plan: current,
    evaluation: currentEval,
    savedMinutes: startTime - currentEval.totalTimeMin,
    swaps,
  };
}

export function makePlanFaster(
  plan: MealPlan,
  settings: Settings,
  storeIds: string[],
  now: Date = new Date(),
  maxIterations = 10,
  bookData?: PriceBookData,
): FastResult {
  const ctx = createPlanContext(settings, storeIds, now, plan.seed, bookData);
  return optimizeFaster(plan, ctx, { maxIterations });
}

/** A plain-language summary that works without any external AI service. */
export function buildLocalChefNote(evaluation: PlanEvaluation): string {
  const dealPart =
    evaluation.dealsUsed > 0
      ? `Built around ${evaluation.dealsUsed} deal${evaluation.dealsUsed === 1 ? '' : 's'} across your stores`
      : 'Built from the lowest-cost ingredients at your stores';
  const pricePart = `Prices use public BLS averages and Whole Foods/Wegmans shelf medians where they exist, and ${evaluation.priceBasis.estimateItems} of ${evaluation.priceBasis.totalItems} grocery items are marked as estimates. Check the shelf price before you buy.`;
  const leftoverPart =
    evaluation.leftoverCount > 0
      ? `${evaluation.leftoverCount} lunch${evaluation.leftoverCount === 1 ? '' : 'es'} reuse${evaluation.leftoverCount === 1 ? 's' : ''} last night's dinner`
      : 'no leftover lunches are needed this week';
  const budgetPart = !evaluation.budget.priced
    ? 'No single store or two-store split carries every item, so this list could not be priced'
    : evaluation.budget.over
      ? `It is $${evaluation.budget.shortfall.toFixed(2)} over budget, and this is the closest option for these settings`
      : `It comes in $${Math.max(0, evaluation.budget.difference).toFixed(2)} under budget`;
  return `${dealPart}. ${leftoverPart.charAt(0).toUpperCase()}${leftoverPart.slice(1)}. ${budgetPart}. ${pricePart}`;
}

