import {
  ALLERGENS,
  APPETITES,
  APPLIANCES,
  CUISINES,
  DIETS,
  MEAL_TYPE_ORDER,
  type NearbyResponse,
  type MealPlan,
  type PlanSlot,
  type Settings,
  type SharePayload,
} from '../../shared/types';
import { INGREDIENT_BY_ID } from '../../shared/catalog';
import { RECIPE_BY_ID } from '../../shared/recipes';
import { FALLBACK_NEARBY, STORE_IDS, STORES } from '../../shared/stores';
import {
  DEFAULT_SETTINGS,
  DEFAULT_STORES,
  buildSchedule,
  generatePlan,
  recipeAllowed,
} from '../../shared/planner';

const PREFIX = 'tallyfork.v1.';

// Every signed-in account gets its own set of saved keys, so two people who share a
// browser never see each other's plan, list, or settings.
let namespace = '';

export function setStorageNamespace(accountId: string | null): void {
  namespace = accountId ? `u.${accountId}.` : '';
}

function keys() {
  const prefix = `${PREFIX}${namespace}`;
  return {
    settings: `${prefix}settings`,
    stores: `${prefix}stores`,
    zipInfo: `${prefix}zipInfo`,
    plan: `${prefix}plan`,
    favorites: `${prefix}favorites`,
    checked: `${prefix}checked`,
  };
}

const BASE_SEED = 20_261_227;

interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function browserStorage(): KeyValueStorage | null {
  try {
    const scope = globalThis as typeof globalThis & { window?: { localStorage?: KeyValueStorage } };
    return scope.window?.localStorage ?? null;
  } catch {
    return null;
  }
}

function storageGet(key: string): string | null {
  try {
    return browserStorage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string): void {
  try {
    browserStorage()?.setItem(key, value);
  } catch {
    // Storage can be full or blocked; the app still works in memory.
  }
}

function readJson(key: string): unknown {
  const raw = storageGet(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function unique<T>(items: T[]): T[] {
  return Array.from(new Set(items));
}

function pickEnum<T extends string>(list: readonly T[], raw: unknown[]): T[] {
  return unique(raw.filter((item): item is T => typeof item === 'string' && list.includes(item as T)));
}

function pickNumbers(raw: unknown, fallback: number, min: number, max: number): number {
  const n = typeof raw === 'number' ? raw : Number.NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function cloneDefaultSettings(): Settings {
  return {
    ...DEFAULT_SETTINGS,
    appliances: [...DEFAULT_SETTINGS.appliances],
    diets: [...DEFAULT_SETTINGS.diets],
    allergies: [...DEFAULT_SETTINGS.allergies],
    dislikes: [...DEFAULT_SETTINGS.dislikes],
    cuisines: [...DEFAULT_SETTINGS.cuisines],
    atHome: [...DEFAULT_SETTINGS.atHome],
    listStrategy: { ...DEFAULT_SETTINGS.listStrategy },
  };
}

export function sanitizeSettings(raw: unknown): Settings {
  const base = cloneDefaultSettings();
  if (!isRecord(raw)) return base;

  const budget = typeof raw.budget === 'number' && Number.isFinite(raw.budget) ? Math.min(5000, Math.max(0, raw.budget)) : base.budget;
  const budgetPeriod = raw.budgetPeriod === 'trip' ? 'trip' : 'week';
  const fridgeSpace =
    raw.fridgeSpace === 'small' || raw.fridgeSpace === 'medium' || raw.fridgeSpace === 'large'
      ? raw.fridgeSpace
      : base.fridgeSpace;
  const skill = raw.skill === 1 || raw.skill === 2 || raw.skill === 3 ? raw.skill : base.skill;
  const maxTime = [0, 20, 30, 45, 60].includes(Number(raw.maxTime)) ? Number(raw.maxTime) : base.maxTime;
  const appetite = pickEnum(APPETITES, [raw.appetite])[0] ?? base.appetite;

  const appliances = Array.isArray(raw.appliances) ? pickEnum(APPLIANCES, raw.appliances) : base.appliances;
  const diets = Array.isArray(raw.diets) ? pickEnum(DIETS, raw.diets) : base.diets;
  const allergies = Array.isArray(raw.allergies) ? pickEnum(ALLERGENS, raw.allergies) : base.allergies;
  const cuisines = Array.isArray(raw.cuisines) ? pickEnum(CUISINES, raw.cuisines) : base.cuisines;
  const dislikes = Array.isArray(raw.dislikes)
    ? unique(raw.dislikes.filter((id): id is string => typeof id === 'string' && Boolean(INGREDIENT_BY_ID[id])))
    : base.dislikes;
  const atHome = Array.isArray(raw.atHome)
    ? unique(raw.atHome.filter((id): id is string => typeof id === 'string' && Boolean(INGREDIENT_BY_ID[id])))
    : base.atHome;

  let listStrategy = base.listStrategy;
  if (isRecord(raw.listStrategy)) {
    const mode =
      raw.listStrategy.mode === 'single' || raw.listStrategy.mode === 'split' || raw.listStrategy.mode === 'auto'
        ? raw.listStrategy.mode
        : 'auto';
    const singleStoreId =
      typeof raw.listStrategy.singleStoreId === 'string' && STORE_IDS.includes(raw.listStrategy.singleStoreId)
        ? raw.listStrategy.singleStoreId
        : undefined;
    listStrategy = { mode, ...(singleStoreId ? { singleStoreId } : {}) };
  }

  return {
    budget,
    budgetPeriod,
    people: pickNumbers(raw.people, base.people, 1, 8),
    days: pickNumbers(raw.days, base.days, 1, 7),
    mealsPerDay: pickNumbers(raw.mealsPerDay, base.mealsPerDay, 1, 5),
    appetite,
    appliances,
    fridgeSpace,
    diets,
    allergies,
    dislikes,
    skill,
    maxTime,
    cuisines,
    atHome,
    reuseLeftovers: typeof raw.reuseLeftovers === 'boolean' ? raw.reuseLeftovers : base.reuseLeftovers,
    listStrategy,
  };
}

export function loadSettings(): Settings {
  return sanitizeSettings(readJson(keys().settings));
}

export function saveSettings(settings: Settings): void {
  storageSet(keys().settings, JSON.stringify(settings));
}

export function loadStoreIds(): string[] {
  const raw = readJson(keys().stores);
  if (Array.isArray(raw)) {
    const valid = unique(raw.filter((id): id is string => typeof id === 'string' && STORE_IDS.includes(id)));
    if (valid.length) return valid;
  }
  return [...DEFAULT_STORES];
}

export function saveStoreIds(storeIds: string[]): void {
  storageSet(keys().stores, JSON.stringify(storeIds));
}

export function fallbackNearby(zip: string): NearbyResponse | null {
  const fallback = FALLBACK_NEARBY[zip];
  if (!fallback) return null;
  return {
    zip,
    place: fallback.place,
    state: fallback.state,
    stores: fallback.stores
      .filter(([storeId]) => STORES.some((store) => store.id === storeId))
      .map(([storeId, distanceMiles]) => ({
        storeId,
        distanceMiles,
        placeName: STORES.find((store) => store.id === storeId)?.name,
      }))
      .sort((a, b) => a.distanceMiles - b.distanceMiles),
    source: 'fallback',
    fetchedAt: new Date().toISOString(),
    message: `Saved nearby list for ${fallback.place}, ${fallback.state}. Distances are approximate.`,
  };
}

export function loadZipInfo(): NearbyResponse {
  const raw = readJson(keys().zipInfo);
  if (isRecord(raw) && typeof raw.zip === 'string' && /^\d{5}$/.test(raw.zip) && Array.isArray(raw.stores)) {
    const stores = raw.stores
      .filter(isRecord)
      .map((store) => ({
        storeId: String(store.storeId ?? ''),
        distanceMiles: typeof store.distanceMiles === 'number' && Number.isFinite(store.distanceMiles) ? store.distanceMiles : 0,
      }))
      .filter((store) => STORE_IDS.includes(store.storeId))
      .sort((a, b) => a.distanceMiles - b.distanceMiles);
    if (stores.length) {
      return {
        zip: raw.zip,
        place: typeof raw.place === 'string' ? raw.place : undefined,
        state: typeof raw.state === 'string' ? raw.state : undefined,
        stores,
        source:
          raw.source === 'osm' || raw.source === 'kroger-api' || raw.source === 'fallback' ? raw.source : 'fallback',
        fetchedAt: typeof raw.fetchedAt === 'string' ? raw.fetchedAt : new Date().toISOString(),
        message: typeof raw.message === 'string' ? raw.message : undefined,
      };
    }
  }
  return fallbackNearby('78701') as NearbyResponse;
}

export function saveZipInfo(info: NearbyResponse): void {
  storageSet(keys().zipInfo, JSON.stringify(info));
}

function isValidSavedPlan(raw: unknown, settings: Settings): raw is MealPlan {
  if (!isRecord(raw) || !Array.isArray(raw.slots)) return false;
  if (typeof raw.seed !== 'number' || typeof raw.generatedAt !== 'string') return false;
  const schedule = buildSchedule(settings);
  if (raw.slots.length !== schedule.length) return false;
  for (let i = 0; i < schedule.length; i += 1) {
    const item = schedule[i];
    const slot = raw.slots[i];
    if (!isRecord(slot)) return false;
    if (slot.id !== item.slotId || slot.day !== item.day || slot.mealType !== item.mealType) return false;
    if (slot.kind !== 'cook' && slot.kind !== 'leftover') return false;
    if (slot.recipeId !== null) {
      if (typeof slot.recipeId !== 'string') return false;
      const recipe = RECIPE_BY_ID[slot.recipeId];
      if (!recipe || recipe.mealType !== slot.mealType) return false;
      if (!recipeAllowed(recipe, settings)) return false;
    }
  }
  return true;
}

export function loadPlan(settings: Settings, storeIds: string[]): MealPlan {
  const raw = readJson(keys().plan);
  if (isValidSavedPlan(raw, settings)) {
    return raw;
  }
  return generatePlan(settings, storeIds, BASE_SEED, new Date());
}

export function savePlan(plan: MealPlan): void {
  storageSet(keys().plan, JSON.stringify(plan));
}

export function loadFavorites(): string[] {
  const raw = readJson(keys().favorites);
  if (!Array.isArray(raw)) return [];
  return unique(raw.filter((id): id is string => typeof id === 'string' && Boolean(RECIPE_BY_ID[id])));
}

export function saveFavorites(favorites: string[]): void {
  storageSet(keys().favorites, JSON.stringify(favorites));
}

export function loadChecked(): Record<string, boolean> {
  const raw = readJson(keys().checked);
  if (!isRecord(raw)) return {};
  const out: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value === true) out[key] = true;
  }
  return out;
}

export function saveChecked(checked: Record<string, boolean>): void {
  storageSet(keys().checked, JSON.stringify(checked));
}

export function clearAllStorage(): void {
  // Also drop keys saved before accounts existed (no account namespace).
  const legacy = ['settings', 'stores', 'zipInfo', 'plan', 'favorites', 'checked'].map((name) => `${PREFIX}${name}`);
  for (const key of [...Object.values(keys()), ...legacy]) {
    try {
      browserStorage()?.removeItem(key);
    } catch {
      // Ignore unavailable storage.
    }
  }
}

export type { PlanSlot };

// Keep TypeScript aware that SharePayload is intentionally re-exported for share helpers.
export type { SharePayload };
