// Shared grocery-list payloads: validation plus a server-free link codec (#share=<data>).
// Browser- and Node-safe: uses only TextEncoder/Decoder, btoa/atob, and CompressionStream when present.
import type { DataMode, ShareItem, SharePayload, ShareStore } from './types';

const MAX_PAYLOAD_BYTES = 90_000;
const MAX_ENCODED_LENGTH = 400_000;
const HASH_PREFIX = '#share=';

export class SharePayloadError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'SharePayloadError';
    this.status = status;
  }
}

export interface ShareLinkParts {
  /** Compressed (`z`) or plain (`j`) base64url data, without the `#share=` prefix. */
  encoded: string;
  /** Full URL: the current page plus the hash that carries the list. */
  url: string;
}

function cleanDataMode(value: unknown): DataMode {
  return value === 'real' || value === 'estimate' || value === 'live' ? value : 'mixed';
}

/** Validate and trim an untrusted share payload. Same rules for the Node server and the static site. */
export function validateSharePayload(input: unknown): SharePayload {
  if (!input || typeof input !== 'object') throw new SharePayloadError('Share payload must be an object.');
  let serialized = '';
  try {
    serialized = JSON.stringify(input);
  } catch {
    throw new SharePayloadError('Share payload is not valid JSON.');
  }
  if (serialized.length > MAX_PAYLOAD_BYTES) throw new SharePayloadError('That list is too large to share.', 413);
  const raw = input as Partial<SharePayload>;
  if (typeof raw.title !== 'string' || !raw.title.trim()) throw new SharePayloadError('A list title is required.');
  if (typeof raw.total !== 'number' || !Number.isFinite(raw.total) || raw.total < 0) {
    throw new SharePayloadError('A valid total is required.');
  }
  if (!Array.isArray(raw.stores) || raw.stores.length > 40) throw new SharePayloadError('Share stores must be an array.');
  const stores: ShareStore[] = raw.stores.map((store) => {
    if (!store || typeof store !== 'object') throw new SharePayloadError('Invalid store entry.');
    if (typeof store.storeId !== 'string' || typeof store.name !== 'string') {
      throw new SharePayloadError('Invalid store entry.');
    }
    if (!Array.isArray(store.sections) || store.sections.length > 20) {
      throw new SharePayloadError('Invalid store sections.');
    }
    return {
      storeId: store.storeId.slice(0, 60),
      name: store.name.slice(0, 80),
      monogram: String(store.monogram ?? '?').slice(0, 4),
      color: String(store.color ?? '#1e3529').slice(0, 20),
      total: typeof store.total === 'number' && Number.isFinite(store.total) ? store.total : 0,
      sections: store.sections.slice(0, 20).map((section) => {
        if (!section || typeof section !== 'object' || !Array.isArray(section.items)) {
          throw new SharePayloadError('Invalid section entry.');
        }
        const items: ShareItem[] = section.items.slice(0, 150).map((item) => ({
          name: String(item?.name ?? 'Item').slice(0, 120),
          packageText: String(item?.packageText ?? '').slice(0, 160),
          needText: String(item?.needText ?? '').slice(0, 120),
          total: typeof item?.total === 'number' && Number.isFinite(item.total) ? item.total : 0,
          regularTotal: typeof item?.regularTotal === 'number' && Number.isFinite(item.regularTotal) ? item.regularTotal : 0,
          dealText: item?.dealText ? String(item.dealText).slice(0, 160) : undefined,
          checked: Boolean(item?.checked),
        }));
        return { name: String(section.name ?? 'Items').slice(0, 60), items };
      }),
    };
  });
  const totalItems = stores.reduce(
    (sum, store) => sum + store.sections.reduce((sectionSum, section) => sectionSum + section.items.length, 0),
    0,
  );
  if (totalItems > 400 || totalItems === 0) {
    throw new SharePayloadError('A shared list must have between 1 and 400 items.');
  }
  return {
    title: raw.title.trim().slice(0, 120),
    subtitle: String(raw.subtitle ?? '').slice(0, 200),
    total: raw.total,
    saved: typeof raw.saved === 'number' && Number.isFinite(raw.saved) ? raw.saved : 0,
    budgetText: String(raw.budgetText ?? '').slice(0, 200),
    dataMode: cleanDataMode(raw.dataMode),
    checkedCount: Math.max(0, Math.min(999, Number(raw.checkedCount) || 0)),
    itemCount: totalItems,
    stores,
    safetyNote: String(raw.safetyNote ?? '').slice(0, 300),
    sharedAt: new Date().toISOString(),
  };
}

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
  if (typeof CompressionStream === 'undefined' || typeof DecompressionStream === 'undefined') return null;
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

/** Encode a validated payload as URL-hash data (`z` = deflate-raw, `j` = plain UTF-8 JSON). */
export async function encodeSharePayload(payload: SharePayload): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(payload));
  const packed = await runStream(json, 'compress');
  if (packed && packed.length + 1 < json.length) return 'z' + bytesToBase64Url(packed);
  return 'j' + bytesToBase64Url(json);
}

/** Decode and validate hash data produced by encodeSharePayload (or an equivalent encoder). */
export async function decodeSharePayload(encoded: string): Promise<SharePayload> {
  const damaged = () => new SharePayloadError('This shared link is damaged. Ask for a new link.');
  if (!/^[zj][A-Za-z0-9_-]+$/.test(encoded) || encoded.length > MAX_ENCODED_LENGTH) throw damaged();
  let bytes: Uint8Array;
  try {
    bytes = base64UrlToBytes(encoded.slice(1));
  } catch {
    throw damaged();
  }
  const jsonBytes = encoded[0] === 'z' ? await runStream(bytes, 'decompress') : bytes;
  if (!jsonBytes) throw damaged();
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(jsonBytes));
  } catch {
    throw damaged();
  }
  try {
    return validateSharePayload(raw);
  } catch {
    throw damaged();
  }
}

/** Build the self-contained share URL for the current page: <page>#share=<encoded>. */
export async function buildShareLink(payload: SharePayload, pageUrl: string): Promise<ShareLinkParts> {
  const encoded = await encodeSharePayload(payload);
  return { encoded, url: `${pageUrl.split('#')[0]}${HASH_PREFIX}${encoded}` };
}
