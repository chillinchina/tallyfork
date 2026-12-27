// Browser-only replacements for the API server, used by the static build (GitHub Pages).
// Everything here runs from the bundled public price snapshot plus CORS-open public
// services: Open Prices for local drops, Zippopotam + OpenStreetMap for nearby stores.
import type {
  DataMode,
  NearbyResponse,
  PriceBookData,
  ShareItem,
  SharePayload,
  ShareRecord,
  ShareStore,
  SourcesStatus,
} from '../../shared/types';
import { isDealActive } from '../../shared/catalog';
import { lookupNearbyStores } from '../../shared/nearby';
import {
  DEALS_ATTRIBUTION,
  getDealsForStores,
  getSnapshotPriceBookData,
  getSnapshotPriceStatus,
} from '../../shared/priceService';
import type { AiNoteResponse, DealsResponse, ShareCreated } from './api';

export async function staticGetStatus(): Promise<SourcesStatus> {
  return {
    ...getSnapshotPriceStatus(),
    krogerConfigured: false,
    aiConfigured: false,
    aiChefName: 'Tallyfork planner',
    lastCheckedAt: new Date().toISOString(),
  };
}

export async function staticGetNearby(zip: string): Promise<NearbyResponse> {
  return lookupNearbyStores(zip);
}

export async function staticGetPriceBook(storeIds: string[], zip: string): Promise<PriceBookData> {
  return getSnapshotPriceBookData(storeIds, zip);
}

export async function staticGetDeals(storeIds: string[], zip: string): Promise<DealsResponse> {
  const now = new Date();
  // The price book call also fills the local-deals cache, so the second call is free.
  const book = await getSnapshotPriceBookData(storeIds, zip);
  const { local } = await getDealsForStores(storeIds, zip);
  const deals = local.deals.filter((deal) => isDealActive(deal, now));
  return {
    mode: 'observed',
    storeIds,
    zip: /^\d{5}$/.test(zip) ? zip : null,
    deals,
    trends: book.trends,
    local,
    lastCheckedAt: now.toISOString(),
    attribution: DEALS_ATTRIBUTION,
  };
}

export async function staticAiNote(): Promise<AiNoteResponse> {
  return { note: null, configured: false, chefName: 'Tallyfork planner' };
}

// ---------------------------------------------------------------------------
// Share links without a server: the list travels in the URL hash, compressed.
// ---------------------------------------------------------------------------

const HASH_PREFIX = '#share=';

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(text: string): Uint8Array {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function runStream(bytes: Uint8Array, kind: 'compress' | 'decompress'): Promise<Uint8Array | null> {
  const hasStreams =
    typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
  if (!hasStreams) return null;
  try {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const source = new Blob([copy.buffer]).stream();
    const stream =
      kind === 'compress'
        ? source.pipeThrough(new CompressionStream('deflate-raw'))
        : source.pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

export async function encodeSharePayload(payload: SharePayload): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(payload));
  const packed = await runStream(json, 'compress');
  if (packed && packed.length + 1 < json.length) return 'z' + bytesToBase64Url(packed);
  return 'j' + bytesToBase64Url(json);
}

function cleanDataMode(value: unknown): DataMode {
  return value === 'real' || value === 'estimate' || value === 'live' ? value : 'mixed';
}

function finiteNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function sanitizeSharePayload(raw: unknown): SharePayload {
  const damaged = () => new Error('This shared link is damaged. Ask for a new link.');
  if (!raw || typeof raw !== 'object') throw damaged();
  const input = raw as Partial<SharePayload>;
  if (typeof input.title !== 'string' || !input.title.trim()) throw damaged();
  if (typeof input.total !== 'number' || !Number.isFinite(input.total) || input.total < 0) throw damaged();
  if (!Array.isArray(input.stores) || input.stores.length > 40) throw damaged();
  const stores: ShareStore[] = input.stores.map((store) => {
    if (!store || typeof store !== 'object' || !Array.isArray(store.sections)) throw damaged();
    const sections = store.sections.slice(0, 20).map((section) => {
      if (!section || typeof section !== 'object' || !Array.isArray(section.items)) throw damaged();
      const items: ShareItem[] = section.items.slice(0, 150).map((item) => ({
        name: String(item?.name ?? 'Item').slice(0, 120),
        packageText: String(item?.packageText ?? '').slice(0, 160),
        needText: String(item?.needText ?? '').slice(0, 120),
        total: finiteNumber(item?.total),
        regularTotal: finiteNumber(item?.regularTotal),
        dealText: item?.dealText ? String(item.dealText).slice(0, 160) : undefined,
        checked: Boolean(item?.checked),
      }));
      return { name: String(section.name ?? 'Items').slice(0, 60), items };
    });
    return {
      storeId: String(store.storeId ?? '').slice(0, 60),
      name: String(store.name ?? 'Store').slice(0, 80),
      monogram: String(store.monogram ?? '?').slice(0, 4),
      color: String(store.color ?? '#1e3529').slice(0, 20),
      total: finiteNumber(store.total),
      sections,
    };
  });
  const itemCount = stores.reduce(
    (sum, store) => sum + store.sections.reduce((sectionSum, section) => sectionSum + section.items.length, 0),
    0,
  );
  if (itemCount === 0 || itemCount > 400) throw damaged();
  return {
    title: input.title.trim().slice(0, 120),
    subtitle: String(input.subtitle ?? '').slice(0, 200),
    total: input.total,
    saved: finiteNumber(input.saved),
    budgetText: String(input.budgetText ?? '').slice(0, 200),
    dataMode: cleanDataMode(input.dataMode),
    checkedCount: Math.max(0, Math.min(999, Number(input.checkedCount) || 0)),
    itemCount,
    stores,
    safetyNote: String(input.safetyNote ?? '').slice(0, 300),
    sharedAt: typeof input.sharedAt === 'string' ? input.sharedAt : new Date().toISOString(),
  };
}

export async function staticCreateShare(payload: SharePayload): Promise<ShareCreated> {
  const safe = sanitizeSharePayload(payload);
  const encoded = await encodeSharePayload(safe);
  const base = window.location.href.split('#')[0];
  return {
    id: 'link',
    url: `${base}${HASH_PREFIX}${encoded}`,
    createdAt: new Date().toISOString(),
  };
}

export async function decodeSharePayload(encoded: string): Promise<ShareRecord> {
  const damaged = () => new Error('This shared link is damaged. Ask for a new link.');
  if (!/^[zj][A-Za-z0-9_-]+$/.test(encoded) || encoded.length > 400_000) throw damaged();
  let bytes: Uint8Array;
  try {
    bytes = base64UrlToBytes(encoded.slice(1));
  } catch {
    throw damaged();
  }
  const mode = encoded[0];
  const jsonBytes = mode === 'z' ? await runStream(bytes, 'decompress') : bytes;
  if (!jsonBytes) throw damaged();
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(jsonBytes));
  } catch {
    throw damaged();
  }
  const payload = sanitizeSharePayload(raw);
  return { id: 'link', ...payload, createdAt: payload.sharedAt };
}
