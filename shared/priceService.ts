// Price service: refreshes public price observations, builds the real price book for
// the selected stores, and finds real observed price drops near a ZIP. The snapshot-based
// functions (getSnapshotPriceBookData, getSnapshotPriceStatus) also run in the browser.
import type { Deal, PriceBookData, PriceSourceStatus } from './types';
import { INGREDIENT_BY_ID, round2 } from './catalog';
import {
  BLS_SLUGS,
  OPEN_PRICES_URL,
  PRICE_SNAPSHOT_RAW,
  buildPriceBookData,
  catalogRealCoverage,
  type RawBasketChain,
  type RawBasketDef,
  type RawBlsItem,
  type RawPriceSnapshot,
} from './priceEngine';
import { lookupNearbyStores, matchStoreId } from './nearby';

const REFRESH_TTL_MS = 6 * 3_600_000;
const LOCAL_DEALS_TTL_MS = 3 * 3_600_000;
const BASKET_URL = 'https://api.scrapercompany.com/datasets/summary?name=grocery-prices';

export const DEALS_ATTRIBUTION =
  'Price drops are real shelf-price observations from Open Prices contributors (Open Food Facts, ODbL). They are receipt snapshots, not weekly-ad guarantees. Price watch changes are U.S. BLS 12-month averages via Grocery Charts.';

export interface PriceServiceOptions {
  krogerConfigured?: boolean;
}

interface RawCache {
  fetchedAt: number;
  raw: RawPriceSnapshot;
  refresh: { blsOk: boolean; basketOk: boolean; note: string };
}

let rawCache: RawCache | null = null;
let rawInflight: Promise<RawCache> | null = null;

async function getJson(url: string, timeoutMs = 12_000): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'Tallyfork/1.0 (price refresh)' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function fetchBls(): Promise<Record<string, RawBlsItem> | null> {
  const results = await Promise.allSettled(
    BLS_SLUGS.map(async (slug) => {
      const data = (await getJson(`https://grocerycharts.com/api/price?item=${encodeURIComponent(slug)}&region=us`)) as {
        latest_price?: number;
        latest_month?: string;
        unit?: string;
        name?: string;
        still_published?: boolean;
        change?: Record<string, { percent?: number } | undefined>;
      };
      if (typeof data.latest_price !== 'number' || data.latest_price <= 0 || data.still_published === false) {
        throw new Error(`${slug} unavailable`);
      }
      const change = data.change?.['1_year'];
      const item: RawBlsItem = {
        name: data.name ?? slug,
        price: data.latest_price,
        unit: data.unit ?? '',
        latestMonth: data.latest_month ?? '',
        change12mPct: typeof change?.percent === 'number' ? change.percent : null,
      };
      return [slug, item] as const;
    }),
  );
  const items: Record<string, RawBlsItem> = {};
  for (const result of results) {
    if (result.status === 'fulfilled') items[result.value[0]] = result.value[1];
  }
  // A refresh must cover most series to replace the checked-in snapshot.
  return Object.keys(items).length >= Math.ceil(BLS_SLUGS.length * 0.75) ? items : null;
}

async function fetchBasket(): Promise<{
  updatedAt: string;
  defs: Record<string, RawBasketDef>;
  chains: Record<string, RawBasketChain>;
} | null> {
  const summary = (await getJson(BASKET_URL, 20_000)) as {
    stats?: { last_day?: string };
    basket?: Record<string, { description?: string; per?: string }>;
    basket_items?: Array<{
      country?: string;
      chain?: string;
      channel?: string;
      basket_key?: string;
      median?: number | null;
      stores?: number | null;
    }>;
  };
  const rows = summary.basket_items ?? [];
  const chains: Record<string, RawBasketChain> = {};
  for (const spec of [
    { id: 'whole_foods', chain: 'wholefoods', channel: 'online' },
    { id: 'wegmans', chain: 'wegmans', channel: 'in_store' },
  ]) {
    const items: Record<string, { median: number; stores: number }> = {};
    for (const row of rows) {
      if (row.country !== 'US' || row.chain !== spec.chain || row.channel !== spec.channel) continue;
      if (!row.basket_key || typeof row.median !== 'number' || !(row.median > 0)) continue;
      items[row.basket_key] = { median: row.median, stores: typeof row.stores === 'number' ? row.stores : 0 };
    }
    chains[spec.id] = { chain: spec.chain, channel: spec.channel, items };
  }
  if (Object.keys(chains.whole_foods.items).length < 20) return null;
  const defs: Record<string, RawBasketDef> = {};
  const wanted = new Set(Object.values(chains).flatMap((entry) => Object.keys(entry.items)));
  for (const key of wanted) {
    const def = summary.basket?.[key];
    if (def) defs[key] = { description: def.description ?? key, per: def.per ?? 'pack' };
  }
  return { updatedAt: summary.stats?.last_day ?? new Date().toISOString().slice(0, 10), defs, chains };
}

/**
 * Fresh public observations with a checked-in fallback. Refreshes at most every 6 hours.
 * If either source fails or looks wrong, the last good data (or snapshot) is kept.
 */
export async function getRawSnapshot(): Promise<{ raw: RawPriceSnapshot; refresh: RawCache['refresh'] }> {
  if (rawCache && Date.now() - rawCache.fetchedAt < REFRESH_TTL_MS) {
    return { raw: rawCache.raw, refresh: rawCache.refresh };
  }
  if (rawInflight) {
    const done = await rawInflight;
    return { raw: done.raw, refresh: done.refresh };
  }
  rawInflight = (async (): Promise<RawCache> => {
    const base = PRICE_SNAPSHOT_RAW;
    const [blsResult, basketResult] = await Promise.allSettled([fetchBls(), fetchBasket()]);
    const bls = blsResult.status === 'fulfilled' ? blsResult.value : null;
    const basket = basketResult.status === 'fulfilled' ? basketResult.value : null;
    const blsOk = Boolean(bls);
    const basketOk = Boolean(basket);
    const raw: RawPriceSnapshot = {
      generatedAt: blsOk || basketOk ? new Date().toISOString() : base.generatedAt,
      bls: { source: base.bls.source, url: base.bls.url, items: bls ?? base.bls.items },
      basket: {
        source: base.basket.source,
        url: base.basket.url,
        updatedAt: basket?.updatedAt ?? base.basket.updatedAt,
        defs: basket?.defs ?? base.basket.defs,
        chains: basket?.chains ?? base.basket.chains,
      },
    };
    const notes: string[] = [];
    if (!blsOk) notes.push('BLS refresh failed; using the saved snapshot for BLS averages');
    if (!basketOk) notes.push('ScraperCompany refresh failed; using the saved snapshot for chain medians');
    const refresh = {
      blsOk,
      basketOk,
      note: notes.length ? notes.join('. ') + '.' : 'Fresh public price data loaded.',
    };
    rawCache = { fetchedAt: Date.now(), raw, refresh };
    return rawCache;
  })();
  try {
    const done = await rawInflight;
    return { raw: done.raw, refresh: done.refresh };
  } finally {
    rawInflight = null;
  }
}

// ---------------------------------------------------------------------------
// Open Prices: real community-observed price drops near the shopper
// ---------------------------------------------------------------------------

interface OpenPricesLocation {
  id: number;
  osm_name?: string | null;
  osm_brand?: string | null;
  osm_address_city?: string | null;
  price_count?: number | null;
}

interface OpenPricesRow {
  id: number;
  price: number;
  price_is_discounted?: boolean;
  price_without_discount?: number | null;
  date?: string | null;
  price_per?: string | null;
  category_tag?: string | null;
  product_name?: string | null;
  product?: { product_name?: string | null; quantity?: string | null; categories_tags?: string[] | null } | null;
  location?: { osm_name?: string | null; osm_address_city?: string | null } | null;
}

const OP_RULES: Array<{ ingredientId: string; pattern: RegExp }> = [
  { ingredientId: 'bananas', pattern: /\bbananas?\b/i },
  { ingredientId: 'eggs', pattern: /\beggs?\b/i },
  { ingredientId: 'milk', pattern: /\bmilk\b/i },
  { ingredientId: 'butter', pattern: /\bbutter\b/i },
  { ingredientId: 'cheddar_cheese', pattern: /cheddar/i },
  { ingredientId: 'mozzarella', pattern: /mozzarella/i },
  { ingredientId: 'greek_yogurt', pattern: /\byogurt\b/i },
  { ingredientId: 'cream_cheese', pattern: /cream cheese/i },
  { ingredientId: 'bread', pattern: /\b(bread|bagels?|buns?)\b/i },
  { ingredientId: 'peanut_butter', pattern: /peanut butter/i },
  { ingredientId: 'tomatoes', pattern: /\btomato(es)?\b/i },
  { ingredientId: 'lettuce', pattern: /\b(lettuce|romaine|salad mix)\b/i },
  { ingredientId: 'potatoes', pattern: /\bpotato(es)?\b/i },
  { ingredientId: 'chicken_breast', pattern: /chicken breast/i },
  { ingredientId: 'chicken_thighs', pattern: /chicken thigh/i },
  { ingredientId: 'ground_beef', pattern: /ground (beef|chuck|sirloin)/i },
  { ingredientId: 'spaghetti', pattern: /spaghetti/i },
  { ingredientId: 'pasta', pattern: /\b(pasta|penne|ziti|rotini|macaroni|fusilli)\b/i },
  { ingredientId: 'rice', pattern: /\brice\b/i },
  { ingredientId: 'black_beans', pattern: /black beans/i },
  { ingredientId: 'chickpeas', pattern: /chickpeas|garbanzo/i },
  { ingredientId: 'tuna', pattern: /\btuna\b/i },
  { ingredientId: 'olive_oil', pattern: /olive oil/i },
  { ingredientId: 'frozen_berries', pattern: /(blueberr|strawberr|raspberr|mixed berr|frozen berr)/i },
  { ingredientId: 'spinach', pattern: /spinach/i },
  { ingredientId: 'apples', pattern: /\bapples?\b/i },
  { ingredientId: 'avocado', pattern: /\bavocados?\b/i },
  { ingredientId: 'broccoli', pattern: /broccoli/i },
  { ingredientId: 'carrots', pattern: /\bcarrots?\b/i },
  { ingredientId: 'onions', pattern: /\bonions?\b/i },
  { ingredientId: 'bell_pepper', pattern: /\b(bell pepper|bell peppers)\b/i },
];

const ALCOHOL_PATTERN = /(wine|beer|liqueur|vodka|whiskey|whisky|tequila|rum|gin\b|brandy|cocktail|aperitivo|campari|fernet|champagne|prosecco|hard seltzer|margarita|manhattan)/i;
const NON_FOOD_PATTERN = /(candle|soap|shampoo|conditioner|lotion|deodorant|toothpaste|detergent|cleaner|paper towel|toilet paper|facial tissue|vitamin|supplement|bandage|pet food|cat food|dog food|lip balm|body wash|hand sanitizer|sunscreen|makeup|cosmetic|aluminum foil|plastic wrap|batteries|magazine|greeting card|fresh flowers)/i;

function parseQuantity(quantity: string | null | undefined): number {
  if (!quantity) return 1;
  const match = quantity.match(/(\d+(?:\.\d+)?)/);
  const value = match ? Number(match[1]) : 1;
  return value > 0 ? Math.round(value * 100) / 100 : 1;
}

function observedDealFromRow(storeId: string, row: OpenPricesRow): Deal | null {
  if (!row || typeof row.price !== 'number' || !(row.price > 0)) return null;
  const regularPrice = row.price_without_discount;
  if (typeof regularPrice !== 'number' || !(regularPrice > row.price)) return null;
  const productName = (row.product?.product_name || row.product_name || '').trim();
  const categories = row.product?.categories_tags ?? (row.category_tag ? [row.category_tag] : []);
  if (categories.some((tag) => /alcoholic|wine|beer|spirit/i.test(tag))) return null;
  if (ALCOHOL_PATTERN.test(productName)) return null;
  if (NON_FOOD_PATTERN.test(productName)) return null;
  if (categories.some((tag) => /non-food|cosmetic|hygiene|household|cleaning/i.test(tag))) return null;
  const savings = round2(regularPrice - row.price);
  const savingsPct = Math.round((savings / regularPrice) * 100);
  if (savingsPct < 5) return null;
  const ingredientId = productName ? OP_RULES.find((rule) => rule.pattern.test(productName))?.ingredientId ?? null : null;
  const ingredient = ingredientId ? INGREDIENT_BY_ID[ingredientId] : undefined;
  const quantity = row.product?.quantity?.trim() || '';
  const date = (row.date || '').slice(0, 10);
  const locationName = row.location?.osm_name?.trim() || 'store';
  const city = row.location?.osm_address_city?.trim();
  return {
    id: `op:${row.id}`,
    storeId,
    ingredientId,
    productName: productName || 'Observed grocery item',
    packLabel: quantity || 'observed item',
    packSize: parseQuantity(quantity),
    unit: ingredient?.unit ?? 'each',
    regularPrice: round2(regularPrice),
    salePrice: round2(row.price),
    savings,
    savingsPct,
    dealType: 'price_drop',
    endDate: null,
    lastCheckedAt: date ? `${date}T12:00:00.000Z` : new Date().toISOString(),
    requirements: {},
    mode: 'observed',
    weekKey: date || new Date().toISOString().slice(0, 10),
    source: {
      kind: 'open-data',
      label: 'Open Prices contributor (Open Food Facts, ODbL)',
      url: OPEN_PRICES_URL,
    },
    note: `Shelf price observed on ${date || 'an unknown date'} at ${locationName}${city ? `, ${city}` : ''}. One shopper's receipt entry — not a weekly-ad guarantee.`,
  };
}

interface LocalDealsResult {
  deals: Deal[];
  ok: boolean;
  detail: string;
}

const localDealsCache = new Map<string, { expiresAt: number; result: LocalDealsResult }>();

async function fetchLocalDeals(zip: string, storeIds: string[]): Promise<LocalDealsResult> {
  let lat: number | undefined;
  let lon: number | undefined;
  try {
    const nearby = await lookupNearbyStores(zip);
    lat = nearby.lat;
    lon = nearby.lon;
  } catch {
    // ZIP lookup failed; handled below.
  }
  if (typeof lat !== 'number' || typeof lon !== 'number') {
    // Saved nearby lists or old caches may lack coordinates: ask Zippopotam directly.
    try {
      const place = (await getJson(`https://api.zippopotam.us/us/${zip}`, 8000)) as {
        places?: Array<{ latitude?: string; longitude?: string }>;
      };
      const first = place.places?.[0];
      if (first && typeof first.latitude === 'string' && typeof first.longitude === 'string') {
        lat = Number(first.latitude);
        lon = Number(first.longitude);
      }
    } catch {
      // Handled below.
    }
  }
  if (typeof lat !== 'number' || typeof lon !== 'number') {
    return { deals: [], ok: false, detail: `Could not find coordinates for ZIP ${zip} to check nearby shelf prices.` };
  }

  let locations: OpenPricesLocation[] = [];
  try {
    const data = (await getJson(
      `https://prices.openfoodfacts.org/api/v1/locations/nearby?lat=${lat}&lon=${lon}&radius_km=32&size=100`,
      15_000,
    )) as { items?: OpenPricesLocation[] };
    locations = Array.isArray(data.items) ? data.items : [];
  } catch {
    return { deals: [], ok: false, detail: 'Open Prices did not respond. BLS and chain prices are still shown.' };
  }

  const wanted = new Set(storeIds);
  const matched = new Map<string, OpenPricesLocation & { storeId: string }>();
  for (const location of locations) {
    const name = location.osm_name || location.osm_brand || '';
    const storeId = matchStoreId(name);
    if (!storeId || !wanted.has(storeId)) continue;
    if (typeof location.price_count === 'number' && location.price_count < 5) continue;
    const existing = matched.get(storeId);
    if (!existing || (location.price_count ?? 0) > (existing.price_count ?? 0)) {
      matched.set(storeId, { ...location, storeId });
    }
  }
  const targets = Array.from(matched.values()).slice(0, 10);
  if (!targets.length) {
    return {
      deals: [],
      ok: true,
      detail: `No Open Prices contributor locations matched your stores within 20 miles of ${zip} yet.`,
    };
  }

  const deals: Deal[] = [];
  let failed = 0;
  await Promise.all(
    targets.map(async (target) => {
      try {
        const data = (await getJson(
          `https://prices.openfoodfacts.org/api/v1/prices?location_id=${target.id}&price_is_discounted=true&size=40&order_by=-date`,
          15_000,
        )) as { items?: OpenPricesRow[] };
        for (const row of data.items ?? []) {
          const deal = observedDealFromRow(target.storeId, row);
          if (deal) deals.push(deal);
        }
      } catch {
        failed += 1;
      }
    }),
  );
  deals.sort((a, b) => b.lastCheckedAt.localeCompare(a.lastCheckedAt) || b.savingsPct - a.savingsPct);
  const unique = deals.filter((deal, index, list) => list.findIndex((other) => other.id === deal.id) === index).slice(0, 24);
  const ok = failed < targets.length;
  return {
    deals: unique,
    ok,
    detail: unique.length
      ? `${unique.length} observed markdown${unique.length === 1 ? '' : 's'} at ${targets.length} store${targets.length === 1 ? '' : 's'} near ${zip} (Open Prices).`
      : `Checked ${targets.length} store${targets.length === 1 ? '' : 's'} near ${zip}; no discounted receipt entries in Open Prices yet.`,
  };
}

async function getLocalDeals(zip: string, storeIds: string[]): Promise<LocalDealsResult> {
  const key = `${zip}|${[...storeIds].sort().join(',')}`;
  const cached = localDealsCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.result;
  let result: LocalDealsResult;
  try {
    result = await fetchLocalDeals(zip, storeIds);
  } catch {
    result = { deals: [], ok: false, detail: 'Local shelf-price check failed. BLS and chain prices are still shown.' };
  }
  if (localDealsCache.size > 200) localDealsCache.clear();
  localDealsCache.set(key, { expiresAt: Date.now() + LOCAL_DEALS_TTL_MS, result });
  return result;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

const NO_ZIP_LOCAL: LocalDealsResult = { deals: [], ok: false, detail: 'Add a ZIP code to check local shelf prices.' };
const OPEN_PRICES_STATUS_DETAIL =
  'Community shelf-price observations are checked for your ZIP when prices or the Deals tab load.';

async function localForZip(zip: string, storeIds: string[]): Promise<LocalDealsResult> {
  return /^\d{5}$/.test(zip) ? getLocalDeals(zip, storeIds) : NO_ZIP_LOCAL;
}

async function buildBook(
  raw: RawPriceSnapshot,
  storeIds: string[],
  zip: string,
  krogerConfigured: boolean,
): Promise<PriceBookData> {
  const local = await localForZip(zip, storeIds);
  return buildPriceBookData(raw, storeIds, {
    deals: local.deals,
    fetchedAt: new Date().toISOString(),
    openPrices: { ok: local.ok, detail: local.detail },
    krogerConfigured,
  });
}

function applyRefreshNote(sources: PriceSourceStatus[], refresh: RawCache['refresh'] | null): PriceSourceStatus[] {
  if (!refresh || refresh.note === 'Fresh public price data loaded.') return sources;
  return sources.map((source) =>
    source.id === 'bls' || source.id === 'wholefoods' || source.id === 'wegmans'
      ? { ...source, detail: `${source.detail ?? ''} ${refresh.note}`.trim() }
      : source,
  );
}

function buildStatus(raw: RawPriceSnapshot, refresh: RawCache['refresh'] | null, krogerConfigured: boolean) {
  const book = buildPriceBookData(raw, [], { krogerConfigured });
  const priceSources = book.sources.map((source) =>
    source.id === 'openprices' ? { ...source, detail: OPEN_PRICES_STATUS_DETAIL } : source,
  );
  return {
    priceUpdatedAt: raw.generatedAt,
    priceGeneratedAt: PRICE_SNAPSHOT_RAW.generatedAt,
    priceCoverage: catalogRealCoverage(raw),
    priceSources: applyRefreshNote(priceSources, refresh),
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Full server price book: refreshes public data (at most every 6 hours), then adds local Open Prices drops. */
export async function getPriceBookData(
  storeIds: string[],
  zip: string,
  options: PriceServiceOptions = {},
): Promise<PriceBookData> {
  const { raw, refresh } = await getRawSnapshot();
  const book = await buildBook(raw, storeIds, zip, Boolean(options.krogerConfigured));
  book.sources = applyRefreshNote(book.sources, refresh);
  return book;
}

/** Server status: live refresh result with the bundled snapshot as fallback. */
export async function getPriceStatus(options: PriceServiceOptions = {}): Promise<{
  priceUpdatedAt: string;
  priceGeneratedAt: string;
  priceCoverage: { realIngredients: number; estimatedIngredients: number; totalIngredients: number };
  priceSources: PriceSourceStatus[];
}> {
  let raw: RawPriceSnapshot = PRICE_SNAPSHOT_RAW;
  let refresh: RawCache['refresh'] | null = null;
  try {
    const loaded = await getRawSnapshot();
    raw = loaded.raw;
    refresh = loaded.refresh;
  } catch {
    // Status still works from the snapshot.
  }
  return buildStatus(raw, refresh, Boolean(options.krogerConfigured));
}

/** Deals endpoint support: observed local price drops (Open Prices) for the selected stores. */
export async function getDealsForStores(
  storeIds: string[],
  zip: string,
): Promise<{ deals: Deal[]; local: LocalDealsResult }> {
  const local = await localForZip(zip, storeIds);
  return { deals: local.deals, local };
}

/** Price book from the bundled public snapshot plus live local Open Prices drops. No server needed. */
export async function getSnapshotPriceBookData(storeIds: string[], zip: string): Promise<PriceBookData> {
  return buildBook(PRICE_SNAPSHOT_RAW, storeIds, zip, false);
}

/** Status built from the bundled public snapshot (static hosting has no server refresh). */
export function getSnapshotPriceStatus(): {
  priceUpdatedAt: string;
  priceGeneratedAt: string;
  priceCoverage: { realIngredients: number; estimatedIngredients: number; totalIngredients: number };
  priceSources: PriceSourceStatus[];
} {
  return buildStatus(PRICE_SNAPSHOT_RAW, null, false);
}
