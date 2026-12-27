// Nearby store lookup (Zippopotam ZIP lookup + OpenStreetMap Overpass). Browser-safe:
// only fetch and an in-memory cache, so the Node server and the static site share it.
import type { NearbyResponse, NearbyStore } from './types';
import { FALLBACK_COORDS, FALLBACK_NEARBY, STORES } from './stores';

const CACHE_TTL_MS = 7 * 86_400_000;
const SEARCH_RADIUS_METERS = 32_000; // about 20 miles
const SEARCH_RADIUS_MILES = 20.5;

export class NearbyError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = 'NearbyError';
    this.status = status;
  }
}

interface CacheEntry {
  expiresAt: number;
  response: NearbyResponse;
}

const cache: Record<string, CacheEntry> = {};

// Matching is done on the store name only (never operator/brand) to avoid
// false positives such as "Tom Thumb" being tagged as Safeway.
const STORE_MATCHERS: Array<{ storeId: string; pattern: RegExp }> = [
  { storeId: 'walmart', pattern: /\bwalmart\b/i },
  { storeId: 'target', pattern: /^target\b/i },
  { storeId: 'costco', pattern: /^costco\b/i },
  { storeId: 'sams_club', pattern: /^sam'?s\s+club\b/i },
  { storeId: 'bjs', pattern: /^bj'?s\b/i },
  { storeId: 'kroger', pattern: /^kroger\b/i },
  { storeId: 'ralphs', pattern: /^ralphs\b/i },
  { storeId: 'food_4_less', pattern: /^food\s*4\s*less\b/i },
  { storeId: 'safeway', pattern: /^safeway\b/i },
  { storeId: 'vons', pattern: /^vons\b/i },
  { storeId: 'albertsons', pattern: /^albertsons\b/i },
  { storeId: 'publix', pattern: /^publix\b/i },
  { storeId: 'heb', pattern: /^h[\s-]?e[\s-]?b\b/i },
  { storeId: 'meijer', pattern: /^meijer\b/i },
  { storeId: 'aldi', pattern: /^aldi\b/i },
  { storeId: 'lidl', pattern: /^lidl\b/i },
  { storeId: 'trader_joes', pattern: /^trader\s+joe'?s\b/i },
  { storeId: 'whole_foods', pattern: /^whole\s+foods(\s+market)?\b/i },
  { storeId: 'sprouts', pattern: /^sprouts\b|\bsprouts\s+farmers\s+market\b/i },
  { storeId: 'food_lion', pattern: /^food\s+lion\b/i },
  {
    storeId: 'giant',
    pattern: /^giant(\s+(food|foods|eagle|supermarket|supermarkets))?(\s*#\s*\d+)?(\s*[-–,].*)?$/i,
  },
  { storeId: 'stop_and_shop', pattern: /^stop\s*(&|and)\s*shop\b/i },
  { storeId: 'shoprite', pattern: /^shop\s*rite\b/i },
  { storeId: 'wegmans', pattern: /^wegmans\b/i },
  { storeId: 'hy_vee', pattern: /^hy[\s-]?vee\b/i },
  { storeId: 'winn_dixie', pattern: /^winn[\s-]*dixie\b/i },
  { storeId: 'winco', pattern: /^winco\b/i },
  { storeId: 'grocery_outlet', pattern: /^grocery\s+outlet\b/i },
  {
    storeId: 'lucky',
    pattern: /^lucky(\s+(supermarket|supermarkets|california|super\s+center))?(\s*#\s*\d+)?(\s*[-–,].*)?$/i,
  },
  { storeId: 'save_mart', pattern: /^save\s*mart\b/i },
  { storeId: 'foodmaxx', pattern: /^food\s*maxx\b/i },
];

const OVERPASS_NAME_FILTER =
  "Walmart|Target|Costco|Sam's Club|BJ's|Kroger|Ralphs|Food 4 Less|Safeway|Vons|Albertsons|Publix|H-E-B|HEB|Meijer|Aldi|Lidl|Trader Joe's|Whole Foods|Sprouts|Food Lion|Giant|Stop & Shop|ShopRite|Wegmans|Hy-Vee|Winn-Dixie|WinCo|Grocery Outlet|Lucky|Save Mart|FoodMaxx";

export function matchStoreId(name: string): string | null {
  const clean = name.trim();
  for (const matcher of STORE_MATCHERS) {
    if (matcher.pattern.test(clean)) return matcher.storeId;
  }
  return null;
}

function haversineMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthMiles = 3958.8;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * earthMiles * Math.asin(Math.min(1, Math.sqrt(a)));
}

function fallbackResponse(zip: string, reason: string): NearbyResponse | null {
  const fallback = FALLBACK_NEARBY[zip];
  if (!fallback) return null;
  const stores: NearbyStore[] = fallback.stores
    .filter(([storeId]) => STORES.some((store) => store.id === storeId))
    .map(([storeId, distanceMiles]) => ({ storeId, distanceMiles, placeName: STORES.find((s) => s.id === storeId)?.name }))
    .sort((a, b) => a.distanceMiles - b.distanceMiles);
  const coords = FALLBACK_COORDS[zip];
  return {
    zip,
    place: fallback.place,
    state: fallback.state,
    lat: coords?.lat,
    lon: coords?.lon,
    stores,
    source: 'fallback',
    fetchedAt: new Date().toISOString(),
    message: `${reason} Showing a saved nearby list for ${fallback.place}, ${fallback.state}; distances are approximate.`,
  };
}

interface OverpassElement {
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
}

async function fetchZipPlace(zip: string): Promise<{ lat: number; lon: number; place: string; state: string }> {
  let response: Response;
  try {
    response = await fetch(`https://api.zippopotam.us/us/${zip}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'Tallyfork/1.0 (ZIP lookup)' },
      signal: AbortSignal.timeout(9000),
    });
  } catch {
    throw new NearbyError('The ZIP lookup service did not respond.', 503);
  }
  if (response.status === 404) throw new NearbyError("We couldn't find that ZIP code.", 404);
  if (!response.ok) throw new NearbyError('The ZIP lookup service is unavailable right now.', 503);
  const data = (await response.json()) as {
    places?: Array<{ latitude: string; longitude: string; 'place name': string; 'state abbreviation': string }>;
  };
  const place = data.places?.[0];
  if (!place) throw new NearbyError("We couldn't find that ZIP code.", 404);
  return {
    lat: Number(place.latitude),
    lon: Number(place.longitude),
    place: place['place name'],
    state: place['state abbreviation'],
  };
}

async function fetchOverpassStores(
  lat: number,
  lon: number,
): Promise<Array<{ storeId: string; distanceMiles: number; placeName: string }>> {
  const query = `[out:json][timeout:22];nwr["shop"~"supermarket|wholesale|club|department_store|general|variety_store|grocery"]["name"~"${OVERPASS_NAME_FILTER}",i](around:${SEARCH_RADIUS_METERS},${lat},${lon});out center tags;`;
  let response: Response;
  try {
    response = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'User-Agent': 'Tallyfork/1.0 (nearby store lookup)',
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.timeout(26_000),
    });
  } catch {
    throw new NearbyError('The nearby-store map did not respond.', 503);
  }
  if (!response.ok) {
    throw new NearbyError(
      response.status === 429
        ? 'The nearby-store map is busy right now.'
        : `The nearby-store map returned an error (${response.status}).`,
      503,
    );
  }
  const data = (await response.json()) as { elements?: OverpassElement[] };
  const best = new Map<string, { storeId: string; distanceMiles: number; placeName: string }>();
  for (const element of data.elements ?? []) {
    const name = element.tags?.name?.trim();
    if (!name) continue;
    const storeId = matchStoreId(name);
    if (!storeId) continue;
    const elLat = element.lat ?? element.center?.lat;
    const elLon = element.lon ?? element.center?.lon;
    if (typeof elLat !== 'number' || typeof elLon !== 'number') continue;
    const miles = haversineMiles(lat, lon, elLat, elLon);
    if (miles > SEARCH_RADIUS_MILES) continue;
    const rounded = Math.round(miles * 10) / 10;
    const existing = best.get(storeId);
    if (!existing || rounded < existing.distanceMiles) {
      best.set(storeId, { storeId, distanceMiles: rounded, placeName: name });
    }
  }
  return Array.from(best.values()).sort((a, b) => a.distanceMiles - b.distanceMiles);
}

/**
 * Find stores from the fixed Tallyfork list near a ZIP code.
 * Uses Zippopotam.us for ZIP coordinates and OpenStreetMap via Overpass for
 * store locations. Falls back to a small saved list if upstream is busy.
 */
export async function lookupNearbyStores(zipInput: string): Promise<NearbyResponse> {
  const zip = zipInput.trim();
  if (!/^\d{5}$/.test(zip)) throw new NearbyError('Enter a 5-digit US ZIP code.', 400);

  const cached = cache[zip];
  // Old cache entries from before coordinates were stored are refreshed once so local deal lookup works.
  if (cached && cached.expiresAt > Date.now() && typeof cached.response.lat === 'number' && typeof cached.response.lon === 'number') {
    return { ...cached.response, stores: cached.response.stores.map((store) => ({ ...store })) };
  }

  let place: { lat: number; lon: number; place: string; state: string };
  try {
    place = await fetchZipPlace(zip);
  } catch (error) {
    const fallback = fallbackResponse(zip, 'ZIP lookup is unavailable right now.');
    if (fallback) return fallback;
    throw error;
  }

  try {
    const stores = await fetchOverpassStores(place.lat, place.lon);
    if (!stores.length) {
      const fallback = fallbackResponse(zip, 'No matching stores were found in the live map.');
      if (fallback) return fallback;
      const empty: NearbyResponse = {
        zip,
        place: place.place,
        state: place.state,
        lat: place.lat,
        lon: place.lon,
        stores: [],
        source: 'osm',
        fetchedAt: new Date().toISOString(),
        message: `No stores from the Tallyfork list were found within 20 miles of ${place.place}, ${place.state}. Try another ZIP code.`,
      };
      return empty;
    }
    const response: NearbyResponse = {
      zip,
      place: place.place,
      state: place.state,
      lat: place.lat,
      lon: place.lon,
      stores,
      source: 'osm',
      fetchedAt: new Date().toISOString(),
    };
    cache[zip] = { expiresAt: Date.now() + CACHE_TTL_MS, response };
    return { ...response, stores: response.stores.map((store) => ({ ...store })) };
  } catch (error) {
    const reason = error instanceof NearbyError ? `${error.message}` : 'The live map is unavailable.';
    const fallback = fallbackResponse(zip, reason);
    if (fallback) return fallback;
    throw error instanceof NearbyError ? error : new NearbyError('Nearby-store lookup failed. Try again in a minute.', 503);
  }
}
