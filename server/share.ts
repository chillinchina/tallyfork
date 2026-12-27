import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SharePayload } from '../shared/types';
import { SharePayloadError, validateSharePayload } from '../shared/shareCodec';

const DATA_DIR = path.join(process.cwd(), '.data');
const SHARES_FILE = path.join(DATA_DIR, 'shares.json');
const MAX_SHARES = 500;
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
  try {
    return validateSharePayload(input);
  } catch (error) {
    if (error instanceof SharePayloadError) throw new ShareError(error.message, error.status);
    throw error;
  }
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
