import type { Deal, KrogerLiveResult } from '../shared/types';
import { getWeekInfo, round2 } from '../shared/catalog';

// Official Kroger Public API connector — one store at a time.
// Docs: https://developer.kroger.com/
// Uses OAuth2 client_credentials with the product.compact scope.
// No scraping. No invented end dates. Data is only shown in Kroger-only view.

const KROGER_BASE = 'https://api.kroger.com/v1';
const TOKEN_URL = `${KROGER_BASE}/connect/oauth2/token`;

interface ChainInfo {
  name: string;
  domain: string;
}

const SUPPORTED_CHAINS: Record<string, ChainInfo> = {
  KROGER: { name: 'Kroger', domain: 'kroger.com' },
  RALPHS: { name: 'Ralphs', domain: 'ralphs.com' },
  'FOOD 4 LESS': { name: 'Food 4 Less', domain: 'food4less.com' },
  'FOOD 4 LESS MARKETS': { name: 'Food 4 Less', domain: 'food4less.com' },
  FOOD4LESS: { name: 'Food 4 Less', domain: 'food4less.com' },
};

export class KrogerApiError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = 'KrogerApiError';
    this.status = status;
  }
}

interface KrogerLocation {
  locationId?: string;
  chain?: string;
  name?: string;
  address?: {
    addressLine1?: string;
    city?: string;
    state?: string;
    zipCode?: string;
  };
}

interface ResolvedKrogerStore {
  locationId: string;
  chainName: string;
  domain: string;
  address: string;
}

interface KrogerItem {
  itemId?: string;
  size?: string;
  soldBy?: string;
  fulfillment?: { instore?: boolean; curbside?: boolean; delivery?: boolean; shiptohome?: boolean };
  price?: { regular?: number; promo?: number; expirationDate?: { value?: string } };
  nationalPrice?: { regular?: number; promo?: number; expirationDate?: { value?: string } };
}

interface KrogerProduct {
  productId?: string;
  upc?: string;
  description?: string;
  brand?: string;
  productPageURI?: string;
  categories?: string[];
  items?: KrogerItem[];
  images?: Array<{
    perspective?: string;
    default?: boolean;
    sizes?: Array<{ size?: string; url?: string }>;
  }>;
}

let tokenCache: { token: string; expiresAt: number } | null = null;

export function isKrogerConfigured(): boolean {
  return Boolean(process.env.KROGER_CLIENT_ID?.trim() && process.env.KROGER_CLIENT_SECRET?.trim());
}

function normalizeChain(chain: string | undefined): string {
  return (chain ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
}

async function getAccessToken(force = false): Promise<string> {
  const clientId = process.env.KROGER_CLIENT_ID?.trim();
  const clientSecret = process.env.KROGER_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new KrogerApiError('Kroger is not connected. Add KROGER_CLIENT_ID and KROGER_CLIENT_SECRET on the server.', 503);
  }
  if (!force && tokenCache && tokenCache.expiresAt > Date.now() + 30_000) return tokenCache.token;

  let response: Response;
  try {
    response = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'product.compact' }),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new KrogerApiError('Kroger authorization did not respond. Try again in a moment.', 502);
  }
  if (!response.ok) {
    let detail = '';
    try {
      const body = (await response.json()) as { error_description?: string; error?: string };
      detail = body.error_description || body.error || '';
    } catch {
      // Keep the generic message.
    }
    throw new KrogerApiError(
      `Kroger authorization failed (${response.status})${detail ? `: ${detail.slice(0, 180)}` : ''}. Check the API keys and app scopes.`,
      502,
    );
  }
  const data = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new KrogerApiError('Kroger returned no access token.', 502);
  tokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + Math.max(60, (data.expires_in ?? 1800) - 60) * 1000,
  };
  return tokenCache.token;
}

async function krogerGet(pathname: string, params: Record<string, string>): Promise<{ data?: unknown[] }> {
  const url = `${KROGER_BASE}${pathname}?${new URLSearchParams(params).toString()}`;
  const run = async (): Promise<Response> => {
    const token = await getAccessToken();
    return fetch(url, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(14_000),
    });
  };

  let response: Response;
  try {
    response = await run();
    if (response.status === 401) {
      tokenCache = null;
      response = await run();
    }
  } catch (error) {
    if (error instanceof KrogerApiError) throw error;
    throw new KrogerApiError('The Kroger API did not respond. Try again in a moment.', 502);
  }

  if (!response.ok) {
    let detail = '';
    try {
      const body = (await response.json()) as { errors?: Array<{ message?: string; reason?: string }> };
      detail = body.errors?.[0]?.message || body.errors?.[0]?.reason || '';
    } catch {
      // Ignore body parse failures.
    }
    if (response.status === 403) {
      throw new KrogerApiError(
        'Kroger refused this request (403). Make sure the app has Locations and Products API access and the product.compact scope.',
        502,
      );
    }
    throw new KrogerApiError(
      `Kroger API error (${response.status})${detail ? `: ${detail.slice(0, 180)}` : ''}.`,
      502,
    );
  }
  return (await response.json()) as { data?: unknown[] };
}

function formatAddress(location: KrogerLocation): string {
  const a = location.address;
  if (!a) return '';
  return [a.addressLine1, a.city, [a.state, a.zipCode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}

function resolveStore(location: KrogerLocation): ResolvedKrogerStore | null {
  if (!location.locationId) return null;
  const chain = SUPPORTED_CHAINS[normalizeChain(location.chain)];
  if (!chain) return null;
  return {
    locationId: location.locationId,
    chainName: chain.name,
    domain: chain.domain,
    address: formatAddress(location),
  };
}

async function findStores(zip: string): Promise<ResolvedKrogerStore[]> {
  const body = await krogerGet('/locations', {
    'filter.zipCode.near': zip,
    'filter.radiusInMiles': '20',
    'filter.limit': '50',
  });
  const locations = (body.data ?? []) as KrogerLocation[];
  return locations
    .map(resolveStore)
    .filter((store): store is ResolvedKrogerStore => Boolean(store));
}

function finiteNumber(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function parseExpiry(value: string | undefined, now: Date): { endDate: string | null; expired: boolean } {
  if (!value) return { endDate: null, expired: false };
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return { endDate: null, expired: false };
  // Kroger uses 9999-12-31 as a sentinel for "no expiration".
  if (date.getUTCFullYear() >= 9000) return { endDate: null, expired: false };
  if (date.getTime() <= now.getTime()) return { endDate: null, expired: true };
  return { endDate: date.toISOString(), expired: false };
}

function pickItem(product: KrogerProduct): KrogerItem | null {
  const items = product.items ?? [];
  if (!items.length) return null;
  const withPrice = items.filter((item) => {
    const p = item.price ?? item.nationalPrice;
    return p && (finiteNumber(p.regular) !== null || finiteNumber(p.promo) !== null);
  });
  const pool = withPrice.length ? withPrice : items;
  return pool.find((item) => item.fulfillment?.instore === true) ?? pool[0] ?? null;
}

function pickImage(product: KrogerProduct): string | undefined {
  const images = product.images ?? [];
  if (!images.length) return undefined;
  const preferred = images.find((image) => image.default) ?? images[0];
  const sizes = preferred.sizes ?? [];
  const size =
    sizes.find((s) => s.size === 'medium') ??
    sizes.find((s) => s.size === 'large') ??
    sizes[sizes.length - 1];
  const url = size?.url?.trim().replace(/^<|>$/g, '');
  if (!url || !/^https?:\/\//i.test(url)) return undefined;
  return url;
}

function buildProductUrl(product: KrogerProduct, store: ResolvedKrogerStore): string {
  const uri = product.productPageURI?.trim();
  if (uri && /^https?:\/\//i.test(uri)) return uri;
  if (uri && uri.startsWith('/')) return `https://www.${store.domain}${uri}`;
  const query = encodeURIComponent(product.description?.trim() || product.brand?.trim() || 'groceries');
  return `https://www.${store.domain}/search?query=${query}`;
}

function mapProduct(
  product: KrogerProduct,
  index: number,
  store: ResolvedKrogerStore,
  now: Date,
  weekKey: string,
): Deal | null {
  const item = pickItem(product);
  if (!item) return null;
  const price = item.price ?? {};
  const national = item.nationalPrice ?? {};
  const regular = finiteNumber(price.regular) ?? finiteNumber(national.regular) ?? finiteNumber(price.promo) ?? 0;
  const promo = finiteNumber(price.promo) ?? finiteNumber(national.promo);
  if (regular <= 0) return null;

  const expiryRaw = price.expirationDate?.value ?? national.expirationDate?.value;
  const expiry = parseExpiry(expiryRaw, now);
  const hasSale = promo !== null && promo > 0 && promo < regular - 0.004 && !expiry.expired;
  const salePrice = hasSale ? round2(promo as number) : round2(regular);
  const regularPrice = round2(regular);
  const savings = hasSale ? round2(regularPrice - salePrice) : 0;
  const savingsPct = hasSale ? Math.round((savings / regularPrice) * 100) : 0;

  const rawId = product.productId || product.upc || `item-${index}`;
  const description = product.description?.trim() || product.brand?.trim() || 'Kroger product';
  const productUrl = buildProductUrl(product, store);
  const imageUrl = pickImage(product);

  const note = hasSale
    ? 'Official Kroger price for this store. Loyalty, coupon, membership and minimum-quantity rules are not returned by the API.'
    : 'Official regular price for this store. No lower promotional price was returned by the API.';

  return {
    id: `kroger:${store.locationId}:${rawId}`,
    storeId: store.locationId === '' ? 'kroger' : store.chainName === 'Ralphs' ? 'ralphs' : store.chainName === 'Food 4 Less' ? 'food_4_less' : 'kroger',
    ingredientId: null,
    productId: rawId,
    productName: description.slice(0, 160),
    packLabel: item.size?.trim() || 'Size not listed',
    packSize: 0,
    unit: 'package',
    regularPrice,
    salePrice,
    savings,
    savingsPct,
    dealType: hasSale ? 'weekly_ad' : 'regular_price',
    endDate: hasSale ? expiry.endDate : null,
    lastCheckedAt: now.toISOString(),
    requirements: {},
    mode: 'live',
    weekKey,
    source: {
      kind: 'official-api',
      label: 'Kroger official Products API',
      url: productUrl,
    },
    productUrl,
    imageUrl,
    note,
  };
}

/**
 * Search official Kroger-family product prices for one store near a ZIP.
 * One store at a time, Kroger-family banners only, no cross-retailer merge.
 */
export async function searchKrogerLive(rawQuery: string, rawZip: string): Promise<KrogerLiveResult> {
  const zip = rawZip.trim();
  const now = new Date();
  const fetchedAt = now.toISOString();
  if (!isKrogerConfigured()) {
    return {
      configured: false,
      zip,
      stores: [],
      products: [],
      fetchedAt,
      message:
        'Kroger live prices are not connected. Add KROGER_CLIENT_ID and KROGER_CLIENT_SECRET to the server environment to turn on the official connector.',
    };
  }
  if (!/^\d{5}$/.test(zip)) throw new KrogerApiError('Enter a 5-digit US ZIP code for Kroger live search.', 400);

  const query = rawQuery.trim().replace(/\s+/g, ' ').split(' ').slice(0, 8).join(' ').slice(0, 80);
  if (query.length < 3) {
    return {
      configured: true,
      zip,
      stores: [],
      products: [],
      fetchedAt,
      message: 'Type at least 3 characters to search live Kroger prices.',
    };
  }

  const resolvedStores = await findStores(zip);
  if (!resolvedStores.length) {
    return {
      configured: true,
      zip,
      stores: [],
      products: [],
      fetchedAt,
      message: 'No Kroger, Ralphs, or Food 4 Less store was returned by the official Kroger Locations API near this ZIP.',
    };
  }
  const store = resolvedStores[0];
  const body = await krogerGet('/products', {
    'filter.term': query,
    'filter.locationId': store.locationId,
    'filter.limit': '16',
  });
  const rawProducts = (body.data ?? []) as KrogerProduct[];
  const weekKey = getWeekInfo(now).weekKey;
  const mapped = rawProducts
    .map((product, index) => mapProduct(product, index, store, now, weekKey))
    .filter((deal): deal is Deal => Boolean(deal));

  // De-duplicate by productId (keep the first, which has the preferred item).
  const seen = new Set<string>();
  const unique = mapped.filter((deal) => {
    const key = deal.productId || deal.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  unique.sort((a, b) => {
    const aDeal = a.savings > 0 ? 1 : 0;
    const bDeal = b.savings > 0 ? 1 : 0;
    if (aDeal !== bDeal) return bDeal - aDeal;
    if (aDeal && bDeal) return b.savingsPct - a.savingsPct || a.salePrice - b.salePrice;
    return a.salePrice - b.salePrice;
  });

  // Products are fetched for resolvedStores[0] only, so report just that store as the price source.
  const listedStores = [
    {
      locationId: store.locationId,
      name: store.chainName,
      address: store.address ?? '',
    },
  ];

  return {
    configured: true,
    zip,
    stores: listedStores,
    products: unique.slice(0, 16),
    fetchedAt,
    message: unique.length
      ? undefined
      : `Kroger returned no products for "${query}" at ${store.chainName}${store.address ? ` (${store.address})` : ''}.`,
  };
}
