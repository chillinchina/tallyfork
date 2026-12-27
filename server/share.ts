import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SharePayload } from '../shared/types';

const DATA_DIR = path.join(process.cwd(), '.data');
const SHARES_FILE = path.join(DATA_DIR, 'shares.json');
const MAX_SHARES = 500;
const MAX_PAYLOAD_BYTES = 90_000;
const MAX_AGE_MS = 90 * 86_400_000;
const ID_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';

export interface ShareRecord extends SharePayload {
  id: string;
  createdAt: string;
}

export class ShareError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ShareError';
    this.status = status;
  }
}

let shares: Record<string, ShareRecord> = loadShares();

function loadShares(): Record<string, ShareRecord> {
  try {
    const parsed = JSON.parse(fs.readFileSync(SHARES_FILE, 'utf8')) as Record<string, ShareRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveShares(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SHARES_FILE, JSON.stringify(shares), 'utf8');
  } catch (error) {
    console.warn('[share] Could not write shares:', (error as Error).message);
  }
}

function pruneShares(): void {
  const now = Date.now();
  const entries = Object.entries(shares).sort(
    (a, b) => new Date(b[1].createdAt).getTime() - new Date(a[1].createdAt).getTime(),
  );
  const kept: Record<string, ShareRecord> = {};
  entries.forEach(([id, record], index) => {
    const age = now - new Date(record.createdAt).getTime();
    if (index < MAX_SHARES && age < MAX_AGE_MS) kept[id] = record;
  });
  shares = kept;
}

function makeId(): string {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    let id = '';
    for (let i = 0; i < 8; i += 1) id += ID_ALPHABET[crypto.randomInt(0, ID_ALPHABET.length)];
    if (!shares[id]) return id;
  }
  return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
}

function validatePayload(input: unknown): SharePayload {
  if (!input || typeof input !== 'object') throw new ShareError('Share payload must be an object.');
  let serialized = '';
  try {
    serialized = JSON.stringify(input);
  } catch {
    throw new ShareError('Share payload is not valid JSON.');
  }
  if (serialized.length > MAX_PAYLOAD_BYTES) throw new ShareError('That list is too large to share.', 413);
  const raw = input as Partial<SharePayload>;
  if (typeof raw.title !== 'string' || !raw.title.trim()) throw new ShareError('A list title is required.');
  if (typeof raw.total !== 'number' || !Number.isFinite(raw.total) || raw.total < 0) {
    throw new ShareError('A valid total is required.');
  }
  if (!Array.isArray(raw.stores) || raw.stores.length > 40) throw new ShareError('Share stores must be an array.');
  const stores = raw.stores.map((store, storeIndex) => {
    if (!store || typeof store !== 'object') throw new ShareError('Invalid store entry.');
    if (typeof store.storeId !== 'string' || typeof store.name !== 'string') {
      throw new ShareError('Invalid store entry.');
    }
    if (!Array.isArray(store.sections) || store.sections.length > 20) {
      throw new ShareError('Invalid store sections.');
    }
    return {
      storeId: store.storeId.slice(0, 60),
      name: store.name.slice(0, 80),
      monogram: String(store.monogram ?? '?').slice(0, 4),
      color: String(store.color ?? '#1e3529').slice(0, 20),
      total: typeof store.total === 'number' && Number.isFinite(store.total) ? store.total : 0,
      sections: store.sections.slice(0, 20).map((section, sectionIndex) => {
        if (!section || typeof section !== 'object' || !Array.isArray(section.items)) {
          throw new ShareError('Invalid section entry.');
        }
        return {
          name: String(section.name ?? 'Items').slice(0, 60),
          items: section.items.slice(0, 150).map((item) => ({
            name: String(item?.name ?? 'Item').slice(0, 120),
            packageText: String(item?.packageText ?? '').slice(0, 160),
            needText: String(item?.needText ?? '').slice(0, 120),
            total: typeof item?.total === 'number' && Number.isFinite(item.total) ? item.total : 0,
            regularTotal: typeof item?.regularTotal === 'number' && Number.isFinite(item.regularTotal) ? item.regularTotal : 0,
            dealText: item?.dealText ? String(item.dealText).slice(0, 160) : undefined,
            checked: Boolean(item?.checked),
          })),
        };
      }),
    };
  });
  const totalItems = stores.reduce(
    (sum, store) => sum + store.sections.reduce((sectionSum, section) => sectionSum + section.items.length, 0),
    0,
  );
  if (totalItems > 400 || totalItems === 0) throw new ShareError('A shared list must have between 1 and 400 items.');
  return {
    title: raw.title.trim().slice(0, 120),
    subtitle: String(raw.subtitle ?? '').slice(0, 200),
    total: raw.total,
    saved: typeof raw.saved === 'number' && Number.isFinite(raw.saved) ? raw.saved : 0,
    budgetText: String(raw.budgetText ?? '').slice(0, 200),
    dataMode:
      raw.dataMode === 'real' || raw.dataMode === 'estimate' || raw.dataMode === 'live' ? raw.dataMode : 'mixed',
    checkedCount: Math.max(0, Math.min(999, Number(raw.checkedCount) || 0)),
    itemCount: totalItems,
    stores,
    safetyNote: String(raw.safetyNote ?? '').slice(0, 300),
    sharedAt: new Date().toISOString(),
  };
}

export function createShare(input: unknown): ShareRecord {
  pruneShares();
  const payload = validatePayload(input);
  const id = makeId();
  const record: ShareRecord = { id, ...payload, createdAt: new Date().toISOString() };
  shares[id] = record;
  saveShares();
  return record;
}

export function getShare(id: string): ShareRecord | null {
  if (!/^[A-Za-z0-9]{6,16}$/.test(id)) return null;
  const record = shares[id];
  if (!record) return null;
  if (new Date(record.createdAt).getTime() + MAX_AGE_MS < Date.now()) return null;
  return record;
}
