// Real-price engine. Turns public price observations (BLS monthly averages via Grocery Charts and
// the ScraperCompany Whole Foods / Wegmans daily panel) into store offers for the Tallyfork catalog.
// Ingredients that no public source covers get a clearly labelled reference estimate.
import type {
  Deal,
  Ingredient,
  PriceBookData,
  PriceEvidence,
  PriceSourceStatus,
  PriceTrend,
  StoreOffer,
} from './types';
import { INGREDIENTS, round2 } from './catalog';
import { PRICE_SNAPSHOT } from './priceSnapshot';

export interface RawBlsItem {
  name: string;
  price: number;
  unit: string;
  latestMonth: string;
  change12mPct: number | null;
}

export interface RawBasketChain {
  chain: string;
  channel: string;
  items: Record<string, { median: number; stores: number }>;
}

export interface RawBasketDef {
  description: string;
  per: string;
}

/** Shape of a raw price snapshot (the checked-in one, or a freshly fetched one from the server). */
export interface RawPriceSnapshot {
  generatedAt: string;
  bls: { source: string; url: string; items: Record<string, RawBlsItem> };
  basket: {
    source: string;
    url: string;
    updatedAt: string;
    defs: Record<string, RawBasketDef>;
    chains: Record<string, RawBasketChain>;
  };
}

const SNAPSHOT = PRICE_SNAPSHOT as unknown as RawPriceSnapshot;

const KG_TO_LB = 2.20462;
const BLS_URL = 'https://grocerycharts.com/api';
const BASKET_URL = 'https://scrapercompany.com/data/grocery-prices';
const OPEN_PRICES_URL = 'https://prices.openfoodfacts.org/';

// ---------------------------------------------------------------------------
// Mapping rules: public observation -> catalog unit
// ---------------------------------------------------------------------------

interface BlsRule {
  ingredientId: string;
  slug: string;
  unitPrice: (price: number) => number;
  conversion: string;
  note?: string;
}

export const BLS_RULES: BlsRule[] = [
  { ingredientId: 'rice', slug: 'rice', unitPrice: (p) => p * 0.4, conversion: '1 lb dry rice ≈ 2.5 cups, so 1 cup ≈ 0.4 lb' },
  { ingredientId: 'pasta', slug: 'pasta', unitPrice: (p) => p / 16, conversion: '1 lb box priced per oz' },
  { ingredientId: 'spaghetti', slug: 'pasta', unitPrice: (p) => p / 16, conversion: '1 lb box priced per oz' },
  { ingredientId: 'ziti', slug: 'pasta', unitPrice: (p) => p / 16, conversion: '1 lb box priced per oz' },
  { ingredientId: 'bread', slug: 'whole-wheat-bread', unitPrice: (p) => (p * 1.25) / 16, conversion: 'one 20 oz (1.25 lb) loaf cut into 16 slices' },
  { ingredientId: 'ground_beef', slug: 'ground-beef', unitPrice: (p) => p, conversion: 'price per lb' },
  { ingredientId: 'beef_stew', slug: 'stew-beef', unitPrice: (p) => p, conversion: 'price per lb' },
  { ingredientId: 'chicken_breast', slug: 'chicken-breast', unitPrice: (p) => p, conversion: 'price per lb' },
  { ingredientId: 'eggs', slug: 'eggs', unitPrice: (p) => p / 12, conversion: 'dozen price divided by 12 eggs' },
  { ingredientId: 'milk', slug: 'milk', unitPrice: (p) => p / 16, conversion: '1 gal = 16 cups' },
  { ingredientId: 'butter', slug: 'butter', unitPrice: (p) => p / 32, conversion: '1 lb = 32 tbsp' },
  {
    ingredientId: 'greek_yogurt',
    slug: 'yogurt',
    unitPrice: (p) => p,
    conversion: '8 oz yogurt cup ≈ 1 cup',
    note: 'The BLS series is plain yogurt, not specifically Greek yogurt',
  },
  { ingredientId: 'cheddar_cheese', slug: 'cheddar-cheese', unitPrice: (p) => p / 4, conversion: '1 cup shredded cheese ≈ 0.25 lb' },
  { ingredientId: 'bananas', slug: 'bananas', unitPrice: (p) => (p * 2.2) / 5, conversion: '5 bananas ≈ 2.2 lb' },
  { ingredientId: 'potatoes', slug: 'potatoes', unitPrice: (p) => p, conversion: 'price per lb' },
  { ingredientId: 'lemon', slug: 'lemons', unitPrice: (p) => p * 0.33, conversion: 'one lemon ≈ 0.33 lb' },
  { ingredientId: 'lettuce', slug: 'romaine-lettuce', unitPrice: (p) => p, conversion: 'one head ≈ 1 lb' },
  { ingredientId: 'tomatoes', slug: 'tomatoes', unitPrice: (p) => p * 0.4, conversion: 'one tomato ≈ 0.4 lb' },
  { ingredientId: 'corn', slug: 'canned-corn', unitPrice: (p) => p * 0.9375, conversion: '15 oz can = 0.9375 lb' },
  {
    ingredientId: 'lentils',
    slug: 'dried-beans',
    unitPrice: (p) => p / 16,
    conversion: 'price per oz',
    note: 'The BLS series is dried beans; used as a proxy for dry lentils',
  },
];

export const BLS_SLUGS = Array.from(new Set(BLS_RULES.map((rule) => rule.slug)));

interface BasketRule {
  ingredientId: string;
  keys: string[];
  unitPrice: (values: Record<string, number>) => number;
  packs?: (values: Record<string, number>) => Record<number, number>;
  conversion: string;
  note?: string;
}

const lb = (perKg: number) => perKg / KG_TO_LB;

export const BASKET_RULES: BasketRule[] = [
  {
    ingredientId: 'milk',
    keys: ['milk_whole_1gal'],
    unitPrice: (v) => v.milk_whole_1gal / 16,
    packs: (v) => ({ 16: v.milk_whole_1gal, 8: v.milk_whole_1gal / 2 }),
    conversion: '1 gal = 16 cups; the half gallon uses half the gallon median',
  },
  {
    ingredientId: 'eggs',
    keys: ['eggs_large_12', 'eggs_large_18'],
    unitPrice: (v) => v.eggs_large_12 / 12,
    packs: (v) => ({ 12: v.eggs_large_12, 18: v.eggs_large_18 }),
    conversion: 'a dozen eggs priced per egg; both carton sizes use their own observed median',
  },
  { ingredientId: 'butter', keys: ['butter_salted_1lb'], unitPrice: (v) => v.butter_salted_1lb / 32, conversion: '1 lb salted butter = 32 tbsp' },
  { ingredientId: 'cheddar_cheese', keys: ['cheddar_block_8oz'], unitPrice: (v) => v.cheddar_block_8oz / 2, conversion: '8 oz block = 2 cups shredded' },
  {
    ingredientId: 'greek_yogurt',
    keys: ['yogurt_plain_32oz'],
    unitPrice: (v) => v.yogurt_plain_32oz / 4,
    conversion: '32 oz tub = 4 cups',
    note: 'Plain yogurt, not specifically Greek yogurt',
  },
  { ingredientId: 'cream_cheese', keys: ['cream_cheese_8oz'], unitPrice: (v) => v.cream_cheese_8oz / 8, conversion: '8 oz block priced per oz' },
  { ingredientId: 'mozzarella', keys: ['mozzarella_shredded_8oz'], unitPrice: (v) => v.mozzarella_shredded_8oz / 2, conversion: '8 oz bag = 2 cups shredded' },
  { ingredientId: 'bread', keys: ['bread_whole_wheat_loaf'], unitPrice: (v) => v.bread_whole_wheat_loaf / 16, conversion: 'one 20 oz loaf cut into 16 slices' },
  { ingredientId: 'rice', keys: ['rice_white_long_2lb'], unitPrice: (v) => v.rice_white_long_2lb / 5, conversion: '2 lb bag = 5 cups dry rice' },
  { ingredientId: 'pasta', keys: ['pasta_spaghetti_1lb'], unitPrice: (v) => v.pasta_spaghetti_1lb / 16, conversion: '1 lb box priced per oz' },
  { ingredientId: 'spaghetti', keys: ['pasta_spaghetti_1lb'], unitPrice: (v) => v.pasta_spaghetti_1lb / 16, conversion: '1 lb box priced per oz' },
  {
    ingredientId: 'ziti',
    keys: ['pasta_spaghetti_1lb'],
    unitPrice: (v) => v.pasta_spaghetti_1lb / 16,
    conversion: '1 lb spaghetti box priced per oz',
    note: 'Spaghetti is used as the proxy for ziti',
  },
  { ingredientId: 'peanut_butter', keys: ['peanut_butter_16oz'], unitPrice: (v) => v.peanut_butter_16oz / 16, conversion: '16 oz jar priced per oz' },
  { ingredientId: 'tuna', keys: ['canned_tuna_5oz'], unitPrice: (v) => v.canned_tuna_5oz, conversion: '5 oz can price' },
  { ingredientId: 'black_beans', keys: ['canned_black_beans'], unitPrice: (v) => v.canned_black_beans, conversion: '15 oz can price' },
  { ingredientId: 'chickpeas', keys: ['canned_chickpeas'], unitPrice: (v) => v.canned_chickpeas, conversion: '15 oz can price' },
  { ingredientId: 'diced_tomatoes', keys: ['canned_tomatoes_28oz'], unitPrice: (v) => (v.canned_tomatoes_28oz * 14.5) / 28, conversion: '28 oz can median scaled to a 14.5 oz can' },
  { ingredientId: 'crushed_tomatoes', keys: ['canned_tomatoes_28oz'], unitPrice: (v) => (v.canned_tomatoes_28oz * 15) / 28, conversion: '28 oz can median scaled to a 15 oz can' },
  { ingredientId: 'oats', keys: ['oats_rolled_42oz'], unitPrice: (v) => v.oats_rolled_42oz / 42, conversion: '42 oz canister priced per oz' },
  { ingredientId: 'mayo', keys: ['mayonnaise_30oz'], unitPrice: (v) => v.mayonnaise_30oz / 60, conversion: '30 oz jar = 60 tbsp' },
  { ingredientId: 'marinara', keys: ['pasta_sauce_24oz'], unitPrice: (v) => v.pasta_sauce_24oz / 24, conversion: '24 oz jar priced per oz' },
  { ingredientId: 'chicken_broth', keys: ['chicken_broth_32oz'], unitPrice: (v) => v.chicken_broth_32oz / 32, conversion: '32 oz carton priced per oz' },
  { ingredientId: 'flour_tortillas', keys: ['flour_tortillas_pack'], unitPrice: (v) => v.flour_tortillas_pack / 10, conversion: '10-count pack priced per tortilla' },
  { ingredientId: 'bananas', keys: ['bananas'], unitPrice: (v) => (lb(v.bananas) * 2.2) / 5, conversion: 'per kg converted to per lb; 5 bananas ≈ 2.2 lb' },
  { ingredientId: 'apples', keys: ['apples_gala'], unitPrice: (v) => (lb(v.apples_gala) * 3) / 6, conversion: 'per kg converted to per lb; 3 lb bag of 6 apples' },
  {
    ingredientId: 'potatoes',
    keys: ['potatoes_russet_5lb'],
    unitPrice: (v) => v.potatoes_russet_5lb / 5,
    packs: (v) => ({ 5: v.potatoes_russet_5lb, 10: v.potatoes_russet_5lb * 2 }),
    conversion: '5 lb bag priced per lb; the 10 lb bag uses 2× the 5 lb median',
  },
  { ingredientId: 'onions', keys: ['onions_yellow_3lb'], unitPrice: (v) => (v.onions_yellow_3lb / 3) * 0.5, conversion: '3 lb bag priced per lb; one onion ≈ 0.5 lb' },
  { ingredientId: 'carrots', keys: ['carrots_2lb'], unitPrice: (v) => v.carrots_2lb / 2, conversion: '2 lb bag priced per lb' },
  { ingredientId: 'tomatoes', keys: ['tomatoes_roma'], unitPrice: (v) => lb(v.tomatoes_roma) * 0.25, conversion: 'per kg converted to per lb; one roma tomato ≈ 0.25 lb' },
  { ingredientId: 'lettuce', keys: ['lettuce_romaine'], unitPrice: (v) => v.lettuce_romaine, conversion: 'one head price' },
  { ingredientId: 'avocado', keys: ['avocado_hass'], unitPrice: (v) => v.avocado_hass, conversion: 'one avocado price' },
  { ingredientId: 'broccoli', keys: ['broccoli'], unitPrice: (v) => lb(v.broccoli), conversion: 'per kg converted to per lb' },
  { ingredientId: 'cucumber', keys: ['cucumber'], unitPrice: (v) => v.cucumber, conversion: 'one cucumber price' },
  { ingredientId: 'bell_pepper', keys: ['green_bell_pepper'], unitPrice: (v) => lb(v.green_bell_pepper) * 0.4, conversion: 'per kg converted to per lb; one pepper ≈ 0.4 lb' },
  { ingredientId: 'lemon', keys: ['lemons'], unitPrice: (v) => v.lemons, conversion: 'one lemon price' },
  {
    ingredientId: 'spinach',
    keys: ['baby_spinach'],
    unitPrice: (v) => v.baby_spinach / 5,
    conversion: 'median pack price applied to a 5 oz bag',
    note: 'Package sizes vary (5–16 oz)',
  },
  { ingredientId: 'chicken_breast', keys: ['chicken_breast_boneless'], unitPrice: (v) => lb(v.chicken_breast_boneless), conversion: 'per kg converted to per lb' },
  { ingredientId: 'chicken_thighs', keys: ['chicken_thighs_boneless'], unitPrice: (v) => lb(v.chicken_thighs_boneless), conversion: 'per kg converted to per lb' },
  { ingredientId: 'ground_beef', keys: ['ground_beef_lean'], unitPrice: (v) => lb(v.ground_beef_lean), conversion: 'per kg converted to per lb (lean ground beef)' },
  {
    ingredientId: 'frozen_peas_carrots',
    keys: ['frozen_peas'],
    unitPrice: (v) => v.frozen_peas / 3.5,
    conversion: '16 oz (≈3.5 cups) bag priced per cup',
    note: 'Frozen peas price used as the proxy for the peas-and-carrots blend',
  },
  { ingredientId: 'frozen_berries', keys: ['frozen_blueberries'], unitPrice: (v) => v.frozen_blueberries, conversion: '16 oz bag price' },
];

const CHAIN_LABELS: Record<string, { name: string; short: string; channel: string }> = {
  whole_foods: { name: 'Whole Foods Market', short: 'Whole Foods', channel: 'online prices' },
  wegmans: { name: 'Wegmans', short: 'Wegmans', channel: 'in-store prices' },
};

/** Stores that have chain-specific observed prices in the basket data. */
export const CHAIN_DATA_STORES = Object.keys(CHAIN_LABELS);

// ---------------------------------------------------------------------------
// Resolving prices
// ---------------------------------------------------------------------------

interface ResolvedPrice {
  unitPrice: number;
  packPrices?: Record<number, number>;
  evidence: PriceEvidence;
}

function blsPrice(ingredientId: string, raw: RawPriceSnapshot): ResolvedPrice | null {
  const rule = BLS_RULES.find((item) => item.ingredientId === ingredientId);
  if (!rule) return null;
  const item = raw.bls.items[rule.slug];
  if (!item || !(item.price > 0)) return null;
  return {
    unitPrice: rule.unitPrice(item.price),
    evidence: {
      kind: 'bls',
      label: `U.S. BLS average — ${item.name}`,
      short: 'BLS avg',
      detail: `BLS average price $${item.price.toFixed(3)} ${item.unit} (${item.latestMonth}); ${rule.conversion}${rule.note ? `. Note: ${rule.note}` : ''}.`,
      observedAt: item.latestMonth,
      url: raw.bls.url || BLS_URL,
      scope: 'national',
      estimate: false,
    },
  };
}

function basketPrice(ingredientId: string, chainId: string, raw: RawPriceSnapshot): ResolvedPrice | null {
  const rule = BASKET_RULES.find((item) => item.ingredientId === ingredientId);
  const chain = raw.basket.chains[chainId];
  const label = CHAIN_LABELS[chainId];
  if (!rule || !chain || !label) return null;
  const values: Record<string, number> = {};
  for (const key of rule.keys) {
    const row = chain.items[key];
    if (!row || !(row.median > 0)) return null;
    values[key] = row.median;
  }
  const primaryKey = rule.keys[0];
  const primary = chain.items[primaryKey];
  const def = raw.basket.defs[primaryKey];
  const per = def?.per === 'kg' ? 'per kg' : 'per pack';
  const description = def?.description ?? primaryKey;
  const unitPrice = rule.unitPrice(values);
  const packs = rule.packs?.(values);
  const packPrices: Record<number, number> = {};
  if (packs) {
    for (const [size, value] of Object.entries(packs)) packPrices[Number(size)] = round2(value);
  }
  const evidence: PriceEvidence = {
    kind: chainId === 'whole_foods' ? 'wholefoods' : 'wegmans',
    label: `${label.name} ${label.channel} — ${description}`,
    short: label.short,
    detail: `${label.name} ${label.channel}: median $${primary.median.toFixed(2)} ${per} for ${description} across ${primary.stores} stores (ScraperCompany daily panel, ${raw.basket.updatedAt}); ${rule.conversion}${rule.note ? `. Note: ${rule.note}` : ''}.`,
    observedAt: raw.basket.updatedAt,
    url: raw.basket.url || BASKET_URL,
    scope: 'chain',
    estimate: false,
  };
  return { unitPrice, packPrices: packs ? packPrices : undefined, evidence };
}

function estimatePrice(ingredient: Ingredient, raw: RawPriceSnapshot): ResolvedPrice {
  const unitPrice = ingredient.basePrice / ingredient.basePackSize;
  return {
    unitPrice,
    evidence: {
      kind: 'estimate',
      label: `Tallyfork reference estimate — ${ingredient.name}`,
      short: 'Estimate',
      detail: `No public price observation matches this item yet. Reference price about $${ingredient.basePrice.toFixed(2)} per ${ingredient.basePackLabel} — an estimate, not a store quote. Check the shelf price.`,
      observedAt: raw.generatedAt.slice(0, 10),
      url: '',
      scope: 'national',
      estimate: true,
    },
  };
}

interface IngredientPricing {
  /** Shared baseline used by stores without chain-specific data. */
  baseline: ResolvedPrice;
  /** Chain-specific price, present only for Whole Foods and Wegmans where the item is mapped. */
  chains: Record<string, ResolvedPrice>;
}

function resolveIngredient(ingredient: Ingredient, raw: RawPriceSnapshot): IngredientPricing {
  const bls = blsPrice(ingredient.id, raw);
  let wholeFoods: ResolvedPrice | null = null;
  const chains: Record<string, ResolvedPrice> = {};
  for (const chainId of CHAIN_DATA_STORES) {
    const result = basketPrice(ingredient.id, chainId, raw);
    if (result) chains[chainId] = result;
  }
  wholeFoods = chains.whole_foods ?? null;

  let baseline: ResolvedPrice;
  if (bls) {
    baseline = bls;
  } else if (wholeFoods || chains.wegmans) {
    // No BLS average covers this item: reuse the chain median as the national baseline, labelled.
    const source = wholeFoods ?? chains.wegmans;
    const chainId = wholeFoods ? 'whole_foods' : 'wegmans';
    const label = CHAIN_LABELS[chainId];
    const def = raw.basket.defs[BASKET_RULES.find((rule) => rule.ingredientId === ingredient.id)?.keys[0] ?? ''];
    baseline = {
      unitPrice: source.unitPrice,
      packPrices: source.packPrices,
      evidence: {
        ...source.evidence,
        label: `${label.name} median (no BLS series; used as baseline) — ${def?.description ?? ingredient.name}`,
        short: chainId === 'whole_foods' ? 'WF median' : 'Wegmans median',
        detail: `No BLS average covers this item, so the ${label.name} ${label.channel.replace(' prices', '')} median is used as the baseline price. ${source.evidence.detail}`,
        scope: 'national',
      },
    };
  } else {
    baseline = estimatePrice(ingredient, raw);
  }
  return { baseline, chains };
}

function packsFor(ingredient: Ingredient, price: ResolvedPrice): StoreOffer['packs'] {
  const specs = [
    { label: ingredient.basePackLabel, size: ingredient.basePackSize },
    ...(ingredient.extraPacks ?? []).map((pack) => ({ label: pack.label, size: pack.size })),
  ];
  return specs.map((spec) => {
    const observed = price.packPrices?.[spec.size];
    const amount = observed !== undefined && observed > 0 ? round2(observed) : round2(price.unitPrice * spec.size);
    return { label: spec.label, size: spec.size, regularPrice: amount, salePrice: amount };
  });
}

// ---------------------------------------------------------------------------
// Price book builder
// ---------------------------------------------------------------------------

export interface PriceBookExtras {
  deals?: Deal[];
  fetchedAt?: string;
  openPrices?: { ok: boolean; detail: string };
  krogerConfigured?: boolean;
}

export function buildTrends(raw: RawPriceSnapshot): PriceTrend[] {
  const trends: PriceTrend[] = [];
  for (const [slug, item] of Object.entries(raw.bls.items)) {
    trends.push({
      id: `bls:${slug}`,
      name: item.name,
      unit: item.unit,
      latestPrice: item.price,
      latestMonth: item.latestMonth,
      change12mPct: item.change12mPct,
      source: 'U.S. BLS average, via Grocery Charts',
      url: raw.bls.url || BLS_URL,
    });
  }
  return trends.sort((a, b) => (a.change12mPct ?? 0) - (b.change12mPct ?? 0));
}

export function buildPriceBookData(
  raw: RawPriceSnapshot,
  storeIds: string[],
  extras: PriceBookExtras = {},
): PriceBookData {
  const uniqueStores = Array.from(new Set(storeIds));
  const resolved = new Map<string, IngredientPricing>();
  for (const ingredient of INGREDIENTS) resolved.set(ingredient.id, resolveIngredient(ingredient, raw));

  const offers: Record<string, Record<string, StoreOffer>> = {};
  let realOffers = 0;
  let estimateOffers = 0;

  for (const storeId of uniqueStores) {
    offers[storeId] = {};
    for (const ingredient of INGREDIENTS) {
      const pricing = resolved.get(ingredient.id);
      if (!pricing) continue;
      const price = pricing.chains[storeId] ?? pricing.baseline;
      if (price.evidence.estimate) estimateOffers += 1;
      else realOffers += 1;
      offers[storeId][ingredient.id] = {
        storeId,
        ingredientId: ingredient.id,
        packs: packsFor(ingredient, price),
        deal: null,
        evidence: price.evidence,
      };
    }
  }

  const wantedStores = new Set(uniqueStores);
  const deals = (extras.deals ?? []).filter((deal) => wantedStores.has(deal.storeId));
  const openPrices = extras.openPrices ?? {
    ok: false,
    detail: 'Local shelf-price check runs on the server.',
  };

  let latestBlsMonth = '';
  for (const item of Object.values(raw.bls.items)) {
    if (item.latestMonth > latestBlsMonth) latestBlsMonth = item.latestMonth;
  }
  const sources: PriceSourceStatus[] = [
    {
      id: 'bls',
      name: 'U.S. Bureau of Labor Statistics average prices',
      url: raw.bls.url || BLS_URL,
      note: 'Monthly national average shelf prices, read from the free Grocery Charts API. Used for staples the BLS tracks.',
      updatedAt: latestBlsMonth,
      ok: Object.keys(raw.bls.items).length > 0,
      detail: `${BLS_RULES.length} catalog items mapped from ${Object.keys(raw.bls.items).length} BLS series.`,
    },
    {
      id: 'wholefoods',
      name: 'Whole Foods Market shelf prices (online)',
      url: raw.basket.url || BASKET_URL,
      note: 'Daily medians from the free ScraperCompany grocery-prices summary. Used for Whole Foods and as the baseline where no BLS average exists.',
      updatedAt: raw.basket.updatedAt,
      ok: Object.keys(raw.basket.chains.whole_foods?.items ?? {}).length > 0,
      detail: `${Object.keys(raw.basket.chains.whole_foods?.items ?? {}).length} basket items in the current build.`,
    },
    {
      id: 'wegmans',
      name: 'Wegmans shelf prices (in-store)',
      url: raw.basket.url || BASKET_URL,
      note: 'Daily medians from the same free ScraperCompany summary. Used only when Wegmans is one of your stores.',
      updatedAt: raw.basket.updatedAt,
      ok: Object.keys(raw.basket.chains.wegmans?.items ?? {}).length > 0,
      detail: `${Object.keys(raw.basket.chains.wegmans?.items ?? {}).length} basket items in the current build.`,
    },
    {
      id: 'openprices',
      name: 'Open Prices (Open Food Facts contributors)',
      url: OPEN_PRICES_URL,
      note: 'Community-contributed shelf prices near your ZIP code, used for observed price drops in the Deals tab (ODbL licence).',
      ok: openPrices.ok,
      detail: openPrices.detail,
    },
    {
      id: 'kroger',
      name: 'Kroger live prices (optional)',
      url: 'https://developer.kroger.com/',
      note: 'Not required. When the server owner sets Kroger API keys, an optional Kroger live search view appears on the Deals tab. Plan prices never depend on it.',
      ok: Boolean(extras.krogerConfigured),
      detail: extras.krogerConfigured ? 'Kroger API keys are set on this server.' : 'No Kroger keys on this server — everything works without them.',
    },
  ];

  return {
    fetchedAt: extras.fetchedAt ?? new Date().toISOString(),
    generatedAt: raw.generatedAt,
    offers,
    deals,
    trends: buildTrends(raw),
    sources,
    coverage: { realOffers, estimateOffers, totalOffers: realOffers + estimateOffers },
  };
}

let cachedSnapshotBook: { key: string; data: PriceBookData } | null = null;

/** Price book built from the checked-in public snapshot (no network). */
export function buildSnapshotPriceBook(storeIds: string[], now: Date = new Date()): PriceBookData {
  const key = [...storeIds].sort().join('|');
  if (cachedSnapshotBook && cachedSnapshotBook.key === key) return cachedSnapshotBook.data;
  const data = buildPriceBookData(SNAPSHOT, storeIds, {
    fetchedAt: now.toISOString(),
    openPrices: { ok: false, detail: 'Local shelf-price check runs on the server.' },
  });
  cachedSnapshotBook = { key, data };
  return data;
}

/** Baseline coverage across the whole catalog (used for status text). */
export function catalogRealCoverage(raw: RawPriceSnapshot = SNAPSHOT): {
  realIngredients: number;
  estimatedIngredients: number;
  totalIngredients: number;
} {
  let real = 0;
  for (const ingredient of INGREDIENTS) {
    const pricing = resolveIngredient(ingredient, raw);
    if (!pricing.baseline.evidence.estimate) real += 1;
  }
  return {
    realIngredients: real,
    estimatedIngredients: INGREDIENTS.length - real,
    totalIngredients: INGREDIENTS.length,
  };
}

export { SNAPSHOT as PRICE_SNAPSHOT_RAW, OPEN_PRICES_URL };
