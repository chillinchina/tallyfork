import type {
  ComparisonResult,
  ComparisonSelected,
  Deal,
  PriceBasis,
  PriceBookData,
  PricedPackLine,
  PricedNeed,
  PricingStrategy,
  SplitOption,
  StoreOffer,
  StoreSingleOption,
} from './types';
import {
  INGREDIENT_BY_ID,
  isDealActive,
  round2,
} from './catalog';
import { buildSnapshotPriceBook } from './priceEngine';
import { getStore } from './stores';

// ---------------------------------------------------------------------------
// Pricing book: real public price observations with labelled estimate fallbacks,
// priced as exact full packages.
// ---------------------------------------------------------------------------

interface PackChoice {
  counts: number[];
  total: number;
  regularTotal: number;
  units: number;
  boughtQty: number;
  lines: PricedPackLine[];
}

function choosePacks(
  offer: StoreOffer,
  needQty: number,
  useSale: boolean,
  enforceMinQty: boolean,
): PackChoice | null {
  const packs = offer.packs;
  if (!packs.length) return null;
  const deal = offer.deal;
  const minQty = enforceMinQty && deal?.requirements.minQty ? deal.requirements.minQty : 1;
  // No fixed small cap: large households (7-8 people, 7 days, 5 meals) can need 30+ packs.
  // An optimal solution never needs more than enough packs for the need plus the deal minimum.
  const maxCounts = packs.map((pack) => {
    const base = Math.ceil(needQty / pack.size) + Math.max(minQty, 1) + 1;
    return Math.min(Math.max(base, 1), 600);
  });

  let best: PackChoice | null = null;
  const counts = new Array<number>(packs.length).fill(0);

  const visit = (index: number, totalUnits: number, sizeSum: number, costSum: number, regSum: number) => {
    // Cost is monotonic in units, so stop exploring branches that already cost more.
    if (best && costSum >= best.total + 0.0001) {
      if (index < packs.length) return;
    }
    if (index === packs.length) {
      if (sizeSum + 1e-9 < needQty) return;
      if (totalUnits < minQty) return;
      const total = round2(costSum);
      const regularTotal = round2(regSum);
      const better =
        !best ||
        total < best.total - 0.004 ||
        (Math.abs(total - best.total) <= 0.004 &&
          (totalUnits < best.units || (totalUnits === best.units && sizeSum < best.boughtQty - 1e-9)));
      if (!better) return;
      const lines: PricedPackLine[] = [];
      packs.forEach((pack, packIndex) => {
        const count = counts[packIndex];
        if (!count) return;
        const unitPrice = useSale && deal ? pack.salePrice : pack.regularPrice;
        lines.push({
          packLabel: pack.label,
          packageSize: pack.size,
          units: count,
          unitRegularPrice: pack.regularPrice,
          unitPrice,
          regularTotal: round2(pack.regularPrice * count),
          total: round2(unitPrice * count),
          savings: round2((pack.regularPrice - unitPrice) * count),
          dealApplied: Boolean(useSale && deal),
          minQty: useSale && deal?.requirements.minQty ? deal.requirements.minQty : undefined,
        });
      });
      best = { counts: [...counts], total, regularTotal, units: totalUnits, boughtQty: sizeSum, lines };
      return;
    }
    const pack = packs[index];
    const unitPrice = useSale && deal ? pack.salePrice : pack.regularPrice;
    for (let count = 0; count <= maxCounts[index]; count += 1) {
      counts[index] = count;
      visit(
        index + 1,
        totalUnits + count,
        sizeSum + pack.size * count,
        costSum + unitPrice * count,
        regSum + pack.regularPrice * count,
      );
    }
    counts[index] = 0;
  };

  visit(0, 0, 0, 0, 0);
  return best;
}

/**
 * Price the exact number of full packages that must be bought for an ingredient.
 * Deals with a minimum quantity are only applied when buying at least that many.
 */
export function priceNeedFromOffer(
  offer: StoreOffer,
  needQty: number,
  unit: string,
  now: Date = new Date(),
): PricedNeed {
  const base: PricedNeed = {
    ingredientId: offer.ingredientId,
    storeId: offer.storeId,
    needQty,
    unit,
    lines: [],
    total: 0,
    regularTotal: 0,
    savings: 0,
    dealApplied: false,
    deal: null,
    boughtQty: 0,
    extraQty: 0,
    complete: true,
    evidence: offer.evidence,
  };
  if (!(needQty > 0)) return base;
  if (!offer.packs.length) return { ...base, complete: false };

  const regular = choosePacks(offer, needQty, false, false);
  const activeDeal = offer.deal && isDealActive(offer.deal, now) ? offer.deal : null;
  const sale = activeDeal ? choosePacks(offer, needQty, true, true) : null;

  let chosen = regular;
  let appliedDeal: Deal | null = null;
  let applied = false;
  if (sale && (!regular || sale.total < regular.total - 0.004)) {
    chosen = sale;
    appliedDeal = activeDeal;
    applied = true;
  }
  if (!chosen) return { ...base, complete: false };

  return {
    ...base,
    lines: chosen.lines,
    total: chosen.total,
    regularTotal: chosen.regularTotal,
    savings: applied ? round2(chosen.regularTotal - chosen.total) : 0,
    dealApplied: applied,
    deal: appliedDeal,
    boughtQty: chosen.boughtQty,
    extraQty: Math.max(0, chosen.boughtQty - needQty),
    complete: true,
  };
}

export class PricingBook {
  readonly storeIds: string[];
  readonly now: Date;
  readonly bookData: PriceBookData;
  private offerCache = new Map<string, StoreOffer | null>();
  private needCache = new Map<string, PricedNeed>();

  constructor(storeIds: string[], now: Date = new Date(), bookData?: PriceBookData) {
    const unique = Array.from(new Set(storeIds)).filter((id) => Boolean(getStore(id)));
    this.storeIds = unique.length ? unique : ['kroger'];
    this.now = now;
    this.bookData = bookData ?? buildSnapshotPriceBook(this.storeIds, now);
  }

  getOffer(storeId: string, ingredientId: string): StoreOffer | null {
    const key = `${storeId}|${ingredientId}`;
    if (!this.offerCache.has(key)) {
      const offer = this.bookData.offers[storeId]?.[ingredientId] ?? null;
      // Drop any expired deal defensively.
      if (offer?.deal && !isDealActive(offer.deal, this.now)) {
        const packs = offer.packs.map((pack) => ({ ...pack, salePrice: pack.regularPrice }));
        this.offerCache.set(key, { ...offer, packs, deal: null });
      } else {
        this.offerCache.set(key, offer);
      }
    }
    return this.offerCache.get(key) ?? null;
  }

  priceAtStore(storeId: string, ingredientId: string, needQty: number): PricedNeed {
    const ingredient = INGREDIENT_BY_ID[ingredientId];
    const unit = ingredient?.unit ?? 'each';
    const key = `${storeId}|${ingredientId}|${needQty.toFixed(4)}`;
    const cached = this.needCache.get(key);
    if (cached) return cached;

    const offer = this.getOffer(storeId, ingredientId);
    let result: PricedNeed;
    if (!offer) {
      result = {
        ingredientId,
        storeId,
        needQty,
        unit,
        lines: [],
        total: 0,
        regularTotal: 0,
        savings: 0,
        dealApplied: false,
        deal: null,
        boughtQty: 0,
        extraQty: 0,
        complete: false,
      };
    } else {
      result = priceNeedFromOffer(offer, needQty, unit, this.now);
    }
    this.needCache.set(key, result);
    return result;
  }

  /** Cheapest pro-rata unit price across the selected stores, used for plate-cost estimates. */
  cheapestUnitPrice(ingredientId: string, storeIds: string[] = this.storeIds): number | null {
    let best: number | null = null;
    for (const storeId of storeIds) {
      const offer = this.getOffer(storeId, ingredientId);
      if (!offer) continue;
      for (const pack of offer.packs) {
        if (!(pack.size > 0)) continue;
        const unitPrice = pack.salePrice / pack.size;
        if (best === null || unitPrice < best) best = unitPrice;
      }
    }
    return best;
  }

  activeDeals(storeIds: string[] = this.storeIds): Deal[] {
    const wanted = new Set(storeIds);
    return this.bookData.deals.filter((deal) => wanted.has(deal.storeId) && isDealActive(deal, this.now));
  }
}

// ---------------------------------------------------------------------------
// Store comparison
// ---------------------------------------------------------------------------

export interface NeedLine {
  ingredientId: string;
  qty: number;
}

function singleStoreOption(book: PricingBook, storeId: string, needs: NeedLine[]): StoreSingleOption {
  const lines: PricedNeed[] = [];
  const missing: string[] = [];
  let total = 0;
  let regularTotal = 0;
  let savings = 0;
  let realLines = 0;
  let chainLines = 0;
  let storeLines = 0;
  for (const need of needs) {
    const priced = book.priceAtStore(storeId, need.ingredientId, need.qty);
    if (!priced.complete) missing.push(need.ingredientId);
    lines.push(priced);
    total += priced.total;
    regularTotal += priced.regularTotal;
    savings += priced.dealApplied ? priced.savings : 0;
    const evidence = priced.evidence;
    if (evidence && !evidence.estimate) {
      realLines += 1;
      if (evidence.scope === 'chain') chainLines += 1;
      else if (evidence.scope === 'store') storeLines += 1;
    }
  }
  // Real lines can be chain- or store-specific. Estimate lines fall back to the reference baseline.
  let basis: PriceBasis = 'baseline';
  if (realLines > 0) {
    if (storeLines === realLines) basis = 'store';
    else if (chainLines === realLines) basis = 'chain';
    else if (chainLines + storeLines > 0) basis = 'mixed';
  }
  return {
    storeId,
    total: round2(total),
    regularTotal: round2(regularTotal),
    savings: round2(savings),
    lines,
    missing,
    complete: missing.length === 0,
    basis,
    specificItems: chainLines + storeLines,
  };
}

function pairSplitOption(
  book: PricingBook,
  storeA: string,
  storeB: string,
  needs: NeedLine[],
  singleTotals: Map<string, number>,
): SplitOption {
  const lines: PricedNeed[] = [];
  const missing: string[] = [];
  const storeTotals: Record<string, number> = { [storeA]: 0, [storeB]: 0 };
  const itemCounts: Record<string, number> = { [storeA]: 0, [storeB]: 0 };
  let total = 0;
  let regularTotal = 0;
  let savings = 0;

  // Put the cheaper single-store option first so exact ties stay consistent.
  const order: [string, string] =
    (singleTotals.get(storeA) ?? Number.POSITIVE_INFINITY) <=
    (singleTotals.get(storeB) ?? Number.POSITIVE_INFINITY)
      ? [storeA, storeB]
      : [storeB, storeA];

  for (const need of needs) {
    const first = book.priceAtStore(order[0], need.ingredientId, need.qty);
    const second = book.priceAtStore(order[1], need.ingredientId, need.qty);
    let chosen = first;
    if (!first.complete && second.complete) chosen = second;
    else if (first.complete && second.complete && second.total < first.total - 0.004) chosen = second;
    if (!chosen.complete) missing.push(need.ingredientId);
    lines.push(chosen);
    total += chosen.total;
    regularTotal += chosen.regularTotal;
    savings += chosen.dealApplied ? chosen.savings : 0;
    storeTotals[chosen.storeId] = round2((storeTotals[chosen.storeId] ?? 0) + chosen.total);
    itemCounts[chosen.storeId] = (itemCounts[chosen.storeId] ?? 0) + 1;
  }

  return {
    pair: [order[0], order[1]],
    total: round2(total),
    regularTotal: round2(regularTotal),
    savings: round2(savings),
    lines,
    missing,
    storeTotals,
    itemCounts,
  };
}

export function computeComparison(
  book: PricingBook,
  needs: NeedLine[],
  strategy: PricingStrategy,
  preferredSingleStoreId?: string,
): ComparisonResult {
  const activeNeeds = needs.filter((need) => need.qty > 0 && INGREDIENT_BY_ID[need.ingredientId]);
  const singles = book.storeIds
    .map((storeId) => singleStoreOption(book, storeId, activeNeeds))
    .sort((a, b) => {
      if (a.complete !== b.complete) return a.complete ? -1 : 1;
      return a.total - b.total;
    });

  const completeSingles = singles.filter((single) => single.complete);
  const bestSingle = completeSingles[0] ?? null;
  const singleTotals = new Map(singles.map((single) => [single.storeId, single.complete ? single.total : 999999]));

  let bestSplit: SplitOption | null = null;
  if (book.storeIds.length >= 2) {
    for (let i = 0; i < book.storeIds.length; i += 1) {
      for (let j = i + 1; j < book.storeIds.length; j += 1) {
        const split = pairSplitOption(book, book.storeIds[i], book.storeIds[j], activeNeeds, singleTotals);
        if (split.missing.length) continue;
        // A split only counts when both stores actually get items and it beats the best single store.
        if (split.itemCounts[split.pair[0]] <= 0 || split.itemCounts[split.pair[1]] <= 0) continue;
        if (bestSingle && split.total >= bestSingle.total - 0.004) continue;
        if (
          !bestSplit ||
          split.total < bestSplit.total - 0.004 ||
          (Math.abs(split.total - bestSplit.total) <= 0.004 &&
            split.pair.join(',').localeCompare(bestSplit.pair.join(',')) < 0)
        ) {
          bestSplit = split;
        }
      }
    }
  }

  const splitBeatsSingle = Boolean(bestSplit && bestSingle);
  const autoKind: 'single' | 'split' | null = bestSingle
    ? splitBeatsSingle
      ? 'split'
      : 'single'
    : null;
  const autoBest = autoKind
    ? autoKind === 'split' && bestSplit && bestSingle
      ? {
          kind: 'split' as const,
          total: bestSplit.total,
          savings: bestSplit.savings,
          storesUsed: bestSplit.pair,
        }
      : bestSingle
        ? {
            kind: 'single' as const,
            total: bestSingle.total,
            savings: bestSingle.savings,
            storesUsed: [bestSingle.storeId],
          }
        : null
    : null;

  let selected: ComparisonSelected | null = null;
  if (strategy === 'single') {
    const preferred = preferredSingleStoreId
      ? singles.find((single) => single.storeId === preferredSingleStoreId) ?? null
      : null;
    const chosen = preferred ?? bestSingle;
    if (chosen) {
      selected = {
        kind: 'single',
        total: chosen.total,
        regularTotal: chosen.regularTotal,
        savings: chosen.savings,
        lines: chosen.lines,
        storesUsed: [chosen.storeId],
        single: chosen,
      };
    }
  } else if (strategy === 'split') {
    if (bestSplit) {
      selected = {
        kind: 'split',
        total: bestSplit.total,
        regularTotal: bestSplit.regularTotal,
        savings: bestSplit.savings,
        lines: bestSplit.lines,
        storesUsed: bestSplit.pair,
        split: bestSplit,
      };
    } else if (bestSingle) {
      selected = {
        kind: 'single',
        total: bestSingle.total,
        regularTotal: bestSingle.regularTotal,
        savings: bestSingle.savings,
        lines: bestSingle.lines,
        storesUsed: [bestSingle.storeId],
        single: bestSingle,
      };
    }
  } else if (autoBest) {
    if (autoBest.kind === 'split' && bestSplit) {
      selected = {
        kind: 'split',
        total: bestSplit.total,
        regularTotal: bestSplit.regularTotal,
        savings: bestSplit.savings,
        lines: bestSplit.lines,
        storesUsed: bestSplit.pair,
        split: bestSplit,
      };
    } else if (bestSingle) {
      selected = {
        kind: 'single',
        total: bestSingle.total,
        regularTotal: bestSingle.regularTotal,
        savings: bestSingle.savings,
        lines: bestSingle.lines,
        storesUsed: [bestSingle.storeId],
        single: bestSingle,
      };
    }
  }

  return {
    strategy,
    preferredSingleStoreId,
    singles,
    bestSingle,
    bestSplit,
    selected,
    autoBest,
    cheapestSingleTotal: bestSingle?.total ?? null,
    cheapestOverallTotal: autoBest?.total ?? null,
    splitBeatsSingle,
  };
}
