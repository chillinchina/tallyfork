/**
 * Local Tallyfork accounts.
 *
 * Tallyfork runs as a static site with no hosted account server, so an account lives in
 * this browser only: the profile record, a salted PBKDF2 hash of the password (never the
 * password itself), and the data files under this account's own storage namespace.
 * Nothing is sent anywhere. The sign-up and sign-in screens say this plainly.
 */

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AccountRecord {
  id: string;
  name: string;
  email: string;
  salt: string;
  hash: string;
  iterations: number;
  createdAt: string;
}

export interface AccountSession {
  account: AccountRecord;
  /** False until the first setup survey has been finished for this account. */
  onboarded: boolean;
}

export const PASSWORD_MIN_LENGTH = 8;
const PREFIX = 'tallyfork.v1.';
const ACCOUNTS_KEY = `${PREFIX}accounts`;
const SESSION_KEY = `${PREFIX}session`;
const ONBOARDING_KEY = `${PREFIX}onboarding`;
const ITERATIONS = 120_000;

function defaultStorage(): StorageLike | null {
  try {
    return (globalThis as { localStorage?: StorageLike }).localStorage ?? null;
  } catch {
    return null;
  }
}

function readJson(storage: StorageLike, key: string): unknown {
  const raw = storage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function writeJson(storage: StorageLike, key: string, value: unknown): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked; the caller keeps the session in memory.
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string): string | null {
  const value = normalizeEmail(email);
  if (!value) return 'Enter your email address.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) return 'Enter a valid email address, for example you@example.com.';
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Enter a password.';
  if (password.length < PASSWORD_MIN_LENGTH) return `Use at least ${PASSWORD_MIN_LENGTH} characters for your password.`;
  return null;
}

export function validateName(name: string): string | null {
  if (!name.trim()) return 'Enter your name.';
  if (name.trim().length > 60) return 'Keep your name under 60 characters.';
  return null;
}

function toAccountRecord(raw: unknown): AccountRecord | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || typeof raw.email !== 'string') return null;
  if (typeof raw.salt !== 'string' || typeof raw.hash !== 'string') return null;
  return {
    id: raw.id,
    name: typeof raw.name === 'string' ? raw.name : '',
    email: raw.email,
    salt: raw.salt,
    hash: raw.hash,
    iterations: typeof raw.iterations === 'number' && raw.iterations > 0 ? raw.iterations : ITERATIONS,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
  };
}

export function listAccounts(storage: StorageLike | null = defaultStorage()): AccountRecord[] {
  if (!storage) return [];
  const raw = readJson(storage, ACCOUNTS_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.map(toAccountRecord).filter((account): account is AccountRecord => Boolean(account));
}

function saveAccounts(storage: StorageLike, accounts: AccountRecord[]): void {
  writeJson(storage, ACCOUNTS_KEY, accounts);
}

async function deriveHash(password: string, salt: Uint8Array, iterations: number, subtle: SubtleCrypto): Promise<string> {
  const key = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const params = { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' } as unknown as Parameters<SubtleCrypto['deriveBits']>[0];
  const bits = await subtle.deriveBits(params, key, 256);
  return toBase64(new Uint8Array(bits));
}

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function makeId(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export interface AccountDeps {
  storage?: StorageLike | null;
  subtle?: SubtleCrypto;
}

function resolveDeps(deps: AccountDeps = {}): { storage: StorageLike | null; subtle: SubtleCrypto } {
  const storage = deps.storage === undefined ? defaultStorage() : deps.storage;
  const subtle = deps.subtle ?? (typeof crypto !== 'undefined' ? crypto.subtle : undefined);
  if (!subtle) throw new Error('This browser cannot hash passwords. Use a current browser to make an account.');
  return { storage, subtle };
}

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
}

export async function signUp(input: SignUpInput, deps: AccountDeps = {}): Promise<AccountRecord> {
  const nameError = validateName(input.name);
  if (nameError) throw new Error(nameError);
  const emailError = validateEmail(input.email);
  if (emailError) throw new Error(emailError);
  const passwordError = validatePassword(input.password);
  if (passwordError) throw new Error(passwordError);
  const { storage, subtle } = resolveDeps(deps);
  if (!storage) throw new Error('This browser blocks local storage, so an account cannot be saved here.');

  const email = normalizeEmail(input.email);
  const accounts = listAccounts(storage);
  if (accounts.some((account) => account.email === email)) {
    throw new Error('An account with this email already exists in this browser. Sign in instead.');
  }

  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const hash = await deriveHash(input.password, salt, ITERATIONS, subtle);
  const account: AccountRecord = {
    id: makeId(),
    name: input.name.trim(),
    email,
    salt: toBase64(salt),
    hash,
    iterations: ITERATIONS,
    createdAt: new Date().toISOString(),
  };
  saveAccounts(storage, [...accounts, account]);
  setSession(storage, account.id);
  setOnboarded(storage, account.id, false);
  return account;
}

export async function signIn(emailInput: string, password: string, deps: AccountDeps = {}): Promise<AccountRecord> {
  const emailError = validateEmail(emailInput);
  if (emailError) throw new Error(emailError);
  if (!password) throw new Error('Enter your password.');
  const { storage, subtle } = resolveDeps(deps);
  if (!storage) throw new Error('This browser blocks local storage, so an account cannot be opened here.');

  const email = normalizeEmail(emailInput);
  const account = listAccounts(storage).find((candidate) => candidate.email === email);
  const wrong = 'That email and password do not match an account in this browser.';
  if (!account) throw new Error(wrong);
  const hash = await deriveHash(password, fromBase64(account.salt), account.iterations, subtle);
  if (!sameString(hash, account.hash)) throw new Error(wrong);
  setSession(storage, account.id);
  return account;
}

export function signOut(deps: AccountDeps = {}): void {
  const storage = deps.storage === undefined ? defaultStorage() : deps.storage;
  try {
    storage?.removeItem(SESSION_KEY);
  } catch {
    // Ignore unavailable storage.
  }
}

function setSession(storage: StorageLike, accountId: string): void {
  try {
    storage.setItem(SESSION_KEY, accountId);
  } catch {
    // Session stays in memory when storage is blocked.
  }
}

function accountFlag(storage: StorageLike, key: string): Record<string, boolean> {
  const raw = readJson(storage, key);
  if (!isRecord(raw)) return {};
  const out: Record<string, boolean> = {};
  for (const [flagKey, value] of Object.entries(raw)) {
    if (value === true) out[flagKey] = true;
  }
  return out;
}

function setOnboarded(storage: StorageLike, accountId: string, done: boolean): void {
  const flags = accountFlag(storage, ONBOARDING_KEY);
  if (done) flags[accountId] = true;
  else delete flags[accountId];
  writeJson(storage, ONBOARDING_KEY, flags);
}

/** Remember that this account finished its setup survey (or started over). */
export function setOnboardedFlag(accountId: string, done: boolean, storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  setOnboarded(storage, accountId, done);
}

export function isOnboarded(accountId: string, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  return Boolean(accountFlag(storage, ONBOARDING_KEY)[accountId]);
}

export function loadSession(deps: AccountDeps = {}): AccountSession | null {
  const storage = deps.storage === undefined ? defaultStorage() : deps.storage;
  if (!storage) return null;
  let accountId: string | null = null;
  try {
    accountId = storage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
  if (!accountId) return null;
  const account = listAccounts(storage).find((candidate) => candidate.id === accountId);
  if (!account) return null;
  return { account, onboarded: isOnboarded(account.id, storage) };
}

/** Storage key prefix for one account's data. Every saved plan, list, and setting lives under it. */
export function accountStoragePrefix(accountId: string): string {
  return `${PREFIX}u.${accountId}.`;
}
