import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Info,
  LogOut,
  MapPin,
  Settings2,
  Share2,
  ShieldCheck,
  ShoppingBasket,
  Tag,
  X,
  type LucideIcon,
} from 'lucide-react';
import type {
  ListStrategy,
  MealPlan,
  NearbyResponse,
  PriceBookData,
  Settings,
  SourcesStatus,
} from '../shared/types';
import { RECIPE_BY_ID } from '../shared/recipes';
import { STORE_IDS } from '../shared/stores';
import {
  DEFAULT_STORES,
  autoCheaperAfterIncrease,
  createPlanContext,
  evaluatePlanWithContext,
  generatePlan,
  getSwapCandidates,
  makePlanCheaper,
  makePlanFaster,
  normalizePlan,
  plannedRecipeServings,
  reconcilePlanChange,
  swapSlot,
  type ReconcileResult,
} from '../shared/planner';
import { getPriceBook, getStatus } from './lib/api';
import { isOnboarded, loadSession, setOnboardedFlag, signOut, type AccountRecord } from './lib/account';
import { formatMinutes, money, pluralize } from './lib/format';
import { buildSharePayload } from './lib/share';
import {
  clearAllStorage,
  cloneDefaultSettings,
  fallbackNearby,
  loadChecked,
  loadFavorites,
  loadPlan,
  loadSettings,
  loadStoreIds,
  loadZipInfo,
  sanitizeSettings,
  saveChecked,
  saveFavorites,
  savePlan,
  saveSettings,
  saveStoreIds,
  saveZipInfo,
  setStorageNamespace,
} from './lib/storage';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { SetupWizard, type WizardResult } from './components/SetupWizard';
import { cx, DataBadge, Logo } from './components/Ui';
import { SatinOrbLoader } from './components/Effects';
import { StorePicker } from './components/StorePicker';
import { SwapSheet } from './components/SwapSheet';
import { RecipeSheet } from './components/RecipeSheet';
import { ShareSheet } from './components/ShareSheet';
import { PlanTab } from './tabs/PlanTab';
import { RecipesTab } from './tabs/RecipesTab';
import { GroceryTab } from './tabs/GroceryTab';
import { DealsTab } from './tabs/DealsTab';
import { SettingsTab } from './tabs/SettingsTab';
import { SourcesTab } from './tabs/SourcesTab';

type TabId = 'plan' | 'recipes' | 'grocery' | 'deals' | 'settings' | 'sources';
type ToastTone = 'ok' | 'info' | 'warn';

interface ToastState {
  id: number;
  tone: ToastTone;
  text: string;
}

const NAV_ITEMS: Array<{ id: TabId; label: string; short: string; icon: LucideIcon }> = [
  { id: 'plan', label: 'Meal Plan', short: 'Plan', icon: CalendarDays },
  { id: 'recipes', label: 'Recipes', short: 'Recipes', icon: BookOpen },
  { id: 'grocery', label: 'Grocery List', short: 'List', icon: ShoppingBasket },
  { id: 'deals', label: 'Deals', short: 'Deals', icon: Tag },
  { id: 'settings', label: 'Settings', short: 'Settings', icon: Settings2 },
];

function loadStateFor(accountId: string) {
  // Every account reads and writes its own keys, so two accounts in one browser stay apart.
  setStorageNamespace(accountId);
  const settings = loadSettings();
  const storeIds = loadStoreIds();
  return {
    settings,
    storeIds,
    zipInfo: loadZipInfo(),
    plan: loadPlan(settings, storeIds),
    favorites: loadFavorites(),
    checked: loadChecked(),
  };
}

function initialTabFromPath(): TabId {
  return window.location.pathname.replace(/\/+$/, '') === '/sources' ? 'sources' : 'plan';
}

function makeSettingsKey(settings: Settings): string {
  return JSON.stringify({ ...settings, listStrategy: undefined });
}

/** Settings that change which recipes are planned. Budget, portion size, and list strategy are not part of it. */
function makeRecipeKey(settings: Settings): string {
  const {
    budget: _budget,
    budgetPeriod: _budgetPeriod,
    listStrategy: _listStrategy,
    appetite: _appetite,
    ...recipeInputs
  } = settings;
  return JSON.stringify(recipeInputs);
}

let seedCounter = 0;
function makeSeed(): number {
  seedCounter += 1;
  return (Math.floor(Date.now() / 1000) + seedCounter * 7919 + Math.floor(Math.random() * 997)) % 1_000_000_000;
}

function placeLabel(info: NearbyResponse): string {
  if (info.place) {
    return info.state ? `${info.place}, ${info.state} ${info.zip}` : `${info.place} ${info.zip}`;
  }
  return `ZIP ${info.zip}`;
}

/** Full-screen Satin Orb loader shown while a new plan is written. */
function PlanBuilder() {
  return (
    <div className="plan-builder" role="status" aria-live="polite">
      <SatinOrbLoader className="plan-builder-orb" />
      <span className="sr-only">Building your plan…</span>
      <p className="plan-builder-copy">Writing your recipes and pricing your list.</p>
    </div>
  );
}

function Workspace({
  account,
  onboarded,
  onSignOut,
}: {
  account: AccountRecord;
  onboarded: boolean;
  onSignOut: () => void;
}) {
  const [initial] = useState(() => loadStateFor(account.id));
  const [settings, setSettings] = useState<Settings>(initial.settings);
  const [storeIds, setStoreIds] = useState<string[]>(initial.storeIds);
  const [zipInfo, setZipInfo] = useState<NearbyResponse>(initial.zipInfo);
  const [plan, setPlan] = useState<MealPlan>(initial.plan);
  const [favorites, setFavorites] = useState<string[]>(initial.favorites);
  const [checked, setChecked] = useState<Record<string, boolean>>(initial.checked);
  const [needsSetup, setNeedsSetup] = useState(!onboarded);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [buildingPlan, setBuildingPlan] = useState(false);
  const [tab, setTab] = useState<TabId>(initialTabFromPath);
  const [status, setStatus] = useState<SourcesStatus | null>(null);
  const [priceBook, setPriceBook] = useState<PriceBookData | null>(null);
  const [priceVersion, setPriceVersion] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [busyAction, setBusyAction] = useState<'cheaper' | 'faster' | null>(null);
  const [storesOpen, setStoresOpen] = useState(false);
  const [swapSlotId, setSwapSlotId] = useState<string | null>(null);
  const [recipeId, setRecipeId] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const toastIdRef = useRef(0);
  const notify = useCallback((text: string, tone: ToastTone = 'ok') => {
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, tone, text });
  }, []);

  // Drop a pending plan-build handoff if this workspace goes away first.
  const buildTimerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (buildTimerRef.current !== null) window.clearTimeout(buildTimerRef.current);
    },
    [],
  );

  // -------------------------------------------------------------------------
  // Planner evaluation
  // -------------------------------------------------------------------------

  const planCtx = useMemo(
    () => createPlanContext(settings, storeIds, now, plan.seed, priceBook ?? undefined),
    [settings, storeIds, now, plan.seed, priceBook],
  );
  // Normalizing first means a just-changed filter never shows a blocked recipe.
  const effectivePlan = useMemo(() => normalizePlan(plan, planCtx), [plan, planCtx]);
  const evaluation = useMemo(
    () => evaluatePlanWithContext(effectivePlan, planCtx),
    [effectivePlan, planCtx],
  );

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const storeIdsRef = useRef(storeIds);
  storeIdsRef.current = storeIds;
  const priceBookRef = useRef<PriceBookData | null>(priceBook);
  priceBookRef.current = priceBook;
  const priceVersionRef = useRef(priceVersion);
  priceVersionRef.current = priceVersion;
  const effectivePlanRef = useRef(effectivePlan);
  effectivePlanRef.current = effectivePlan;

  // Auto-regenerate after a recipe-related settings change or a store change. Budget-only
  // changes re-price the same plan instead of rolling a new one.
  const settingsKey = useMemo(() => makeSettingsKey(settings), [settings]);
  const recipeKey = useMemo(() => makeRecipeKey(settings), [settings]);
  const storesKey = storeIds.join(',');
  const regenRef = useRef({ settingsKey, storesKey, recipeKey });
  const settingsKeyRef = useRef(settingsKey);
  settingsKeyRef.current = settingsKey;
  const storesKeyRef = useRef(storesKey);
  storesKeyRef.current = storesKey;

  // Last "settled" total for the current settings/stores/price book. Every automatic
  // cheaper-recipe guard compares against this number.
  const stableRef = useRef<{ settingsKey: string | null; storesKey: string; priceVersion: number; total: number }>({
    settingsKey: null,
    storesKey: '',
    priceVersion: -1,
    total: 0,
  });
  const evaluationTotalRef = useRef(0);
  evaluationTotalRef.current = evaluation.budget.priced ? evaluation.total : 0;

  useEffect(() => {
    const stable = stableRef.current;
    if (stable.settingsKey === null) {
      stableRef.current = { settingsKey, storesKey, priceVersion, total: evaluationTotalRef.current };
    } else if (
      stable.settingsKey === settingsKey &&
      stable.storesKey === storesKey &&
      stable.priceVersion === priceVersion
    ) {
      stable.total = evaluationTotalRef.current;
    }
  }, [settingsKey, storesKey, priceVersion, evaluation.total, evaluation.budget.priced]);

  /**
   * Cheaper-recipe reconciliation: start from the cheaper of the incoming plan and the
   * previous plan (normalized to the new settings), then swap in cheaper recipes whenever the
   * total rose or the plan is over budget. Always installs the reconciled plan.
   */
  const runReconcile = useCallback(
    (nextPlan: MealPlan, previousPlan: MealPlan, previousTotal: number): ReconcileResult => {
      const current = new Date();
      const result = reconcilePlanChange({
        previousPlan,
        nextPlan,
        previousTotal,
        settings: settingsRef.current,
        storeIds: storeIdsRef.current,
        now: current,
        bookData: priceBookRef.current ?? undefined,
        maxIterations: 8,
      });
      setPlan(result.plan);
      setNow(current);
      return result;
    },
    [],
  );

  /** Tell the user what the automatic cheaper-recipe guard did. Returns true when it showed a toast. */
  const notifyPlanChange = useCallback(
    (result: ReconcileResult, previousTotal: number, cause: 'prices' | 'settings' | 'stores' | 'newplan'): boolean => {
      const after = result.evaluation.budget.priced ? result.evaluation.total : result.newTotalBefore;
      const rose = previousTotal > 0 ? result.newTotalBefore - previousTotal : 0;
      const count = result.swaps.length;
      if (result.saved > 0.004) {
        const lead =
          rose > 0.5
            ? cause === 'prices'
              ? `Prices rose by ${money(rose)}, so`
              : cause === 'stores'
                ? `With the new store picks the total was ${money(rose)} higher, so`
                : `The new total was ${money(rose)} higher, so`
            : result.reason === 'over_budget'
              ? 'To get closer to your budget,'
              : 'For a lower total,';
        const action =
          count > 0
            ? `${count} ${pluralize(count, 'meal')} ${count === 1 ? 'was' : 'were'} swapped for cheaper recipes`
            : result.keptPrevious
              ? 'your cheaper recipe mix from before was kept'
              : 'a lower-cost recipe mix was used';
        notify(`${lead} ${action}. Now ${money(after)} (−${money(result.saved)}).`, 'ok');
        return true;
      }
      if (rose > 0.5) {
        notify(
          `The total went up to ${money(after)}, but no cheaper recipe fits your filters. Try another store or relax a filter.`,
          'warn',
        );
        return true;
      }
      return false;
    },
    [notify],
  );

  useEffect(() => {
    const previous = regenRef.current;
    if (previous.settingsKey === settingsKey && previous.storesKey === storesKey) return;
    const settingsChanged = previous.settingsKey !== settingsKey;
    const storesChanged = previous.storesKey !== storesKey;
    const recipeChanged = previous.recipeKey !== recipeKey;
    regenRef.current = { settingsKey, storesKey, recipeKey };
    // Only the budget or portion size changed: keep the recipes and re-price the plan.
    const repriceOnly = settingsChanged && !storesChanged && !recipeChanged;
    const timer = window.setTimeout(() => {
      const previousTotal = stableRef.current.total;
      let result: ReconcileResult;
      if (repriceOnly) {
        result = runReconcile(effectivePlanRef.current, effectivePlanRef.current, previousTotal);
        notifyPlanChange(result, previousTotal, 'settings');
      } else {
        const next = generatePlan(
          settingsRef.current,
          storeIdsRef.current,
          makeSeed(),
          new Date(),
          priceBookRef.current ?? undefined,
        );
        result = runReconcile(next, effectivePlanRef.current, previousTotal);
        const shown = notifyPlanChange(result, previousTotal, storesChanged && !settingsChanged ? 'stores' : 'settings');
        if (!shown && storesChanged && !settingsChanged && previousTotal > 0) {
          notify('Plan rebuilt for your new store picks.', 'info');
        }
      }
      stableRef.current = {
        settingsKey: settingsKeyRef.current,
        storesKey: storeIdsRef.current.join(','),
        priceVersion: priceVersionRef.current,
        total: result.evaluation.budget.priced ? result.evaluation.total : 0,
      };
    }, repriceOnly ? 60 : settingsChanged ? 420 : 140);
    return () => window.clearTimeout(timer);
  }, [settingsKey, storesKey, recipeKey, notify, runReconcile, notifyPlanChange]);

  // Real price book for the selected stores, refreshed from the server (BLS, chain
  // medians, and local observed price drops). Snapshot prices show instantly meanwhile.
  useEffect(() => {
    const zip = /^\d{5}$/.test(zipInfo.zip) ? zipInfo.zip : '';
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      getPriceBook(storeIdsRef.current, zip, controller.signal)
        .then((book) => {
          if (controller.signal.aborted) return;
          priceBookRef.current = book;
          setPriceBook(book);
          setPriceVersion((value) => value + 1);
        })
        .catch(() => {
          // Offline or server unavailable: the built-in public snapshot stays in use.
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [storesKey, zipInfo.zip]);

  // If the fresh price book made the same plan cost more, bring the total back down.
  useEffect(() => {
    if (priceVersion === 0) return;
    const stable = stableRef.current;
    if (stable.settingsKey === null || stable.priceVersion === priceVersion) return;
    if (stable.settingsKey !== settingsKeyRef.current || stable.storesKey !== storesKeyRef.current) return;
    const result = runReconcile(effectivePlanRef.current, effectivePlanRef.current, stable.total);
    notifyPlanChange(result, stable.total, 'prices');
    stableRef.current = {
      settingsKey: settingsKeyRef.current,
      storesKey: storesKeyRef.current,
      priceVersion,
      total: result.evaluation.budget.priced ? result.evaluation.total : 0,
    };
  }, [priceVersion, runReconcile, notifyPlanChange]);

  // -------------------------------------------------------------------------
  // Persistence, clock, and server status
  // -------------------------------------------------------------------------

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);
  useEffect(() => {
    saveStoreIds(storeIds);
  }, [storeIds]);
  useEffect(() => {
    saveZipInfo(zipInfo);
  }, [zipInfo]);
  useEffect(() => {
    savePlan(plan);
  }, [plan]);
  useEffect(() => {
    saveFavorites(favorites);
  }, [favorites]);
  useEffect(() => {
    saveChecked(checked);
  }, [checked]);

  // Check-offs belong to one exact list. When the list rebuilds (settings, stores, swap,
  // optimizer), clear them so an old tick never marks a new quantity or item as done.
  const grocerySignature = useMemo(
    () =>
      evaluation.grocery
        .flatMap((group) =>
          group.sections.flatMap((section) =>
            section.items.map((item) => `${item.key}|${item.needQty.toFixed(3)}`),
          ),
        )
        .join(','),
    [evaluation.grocery],
  );
  const grocerySignatureRef = useRef(grocerySignature);
  useEffect(() => {
    if (grocerySignatureRef.current === grocerySignature) return;
    grocerySignatureRef.current = grocerySignature;
    setChecked((previous) => (Object.keys(previous).length ? {} : previous));
  }, [grocerySignature]);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const interval = window.setInterval(tick, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getStatus(controller.signal)
      .then((next) => setStatus(next))
      .catch(() => {
        // The app still works without the optional server status.
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((previous) => sanitizeSettings({ ...previous, ...patch }));
  }, []);

  const handleStrategyChange = useCallback((strategy: ListStrategy) => {
    setSettings((previous) => sanitizeSettings({ ...previous, listStrategy: strategy }));
  }, []);

  const handleStoreIdsChange = useCallback((next: string[]) => {
    const valid = next.filter((id) => STORE_IDS.includes(id));
    if (valid.length > 0) setStoreIds(valid);
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    setFavorites((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
    );
  }, []);

  const toggleChecked = useCallback((key: string) => {
    setChecked((previous) => {
      const next = { ...previous };
      if (next[key]) delete next[key];
      else next[key] = true;
      return next;
    });
  }, []);

  const handleRegenerate = () => {
    const previous = effectivePlanRef.current;
    const previousTotal = stableRef.current.total || evaluationTotalRef.current;
    const next = generatePlan(settingsRef.current, storeIdsRef.current, makeSeed(), new Date(), priceBookRef.current ?? undefined);
    const result = runReconcile(next, previous, previousTotal);
    stableRef.current = {
      settingsKey: settingsKeyRef.current,
      storesKey: storeIdsRef.current.join(','),
      priceVersion: priceVersionRef.current,
      total: result.evaluation.budget.priced ? result.evaluation.total : 0,
    };
    const signature = (candidate: MealPlan) => candidate.slots.map((slot) => `${slot.kind}:${slot.recipeId ?? ''}`).join('|');
    const changed = signature(result.plan) !== signature(previous);
    if (changed) setChecked({});
    const shown = notifyPlanChange(result, previousTotal, 'newplan');
    if (!shown) {
      if (changed) {
        notify('New plan ready. Check-offs cleared for the new list.', 'info');
      } else if (previousTotal > 0) {
        notify(`Kept your current plan to hold the total at ${money(previousTotal)}.`, 'info');
      }
    }
  };

  const runOptimize = (kind: 'cheaper' | 'faster') => {
    if (busyAction) return;
    setBusyAction(kind);
    // Let the busy state paint before the synchronous planner work starts.
    window.setTimeout(() => {
      try {
        const current = new Date();
        if (kind === 'cheaper') {
          const result = makePlanCheaper(effectivePlan, settingsRef.current, storeIdsRef.current, current, 8, priceBookRef.current ?? undefined);
          if (result.saved > 0.004 && result.swaps.length > 0) {
            setPlan(result.plan);
            setNow(current);
            notify(
              `Cheaper plan ready: ${money(result.saved)} less, now ${money(result.evaluation.total)} total. ${result.swaps.length} ${pluralize(result.swaps.length, 'meal')} swapped.`,
              'ok',
            );
          } else if (!result.evaluation.budget.priced) {
            notify('No store option can price this list. Add a nearby store to price it.', 'warn');
          } else if (result.evaluation.budget.over) {
            notify(
              `No cheaper option fits your filters. This is the closest option: ${money(result.evaluation.budget.shortfall)} over budget.`,
              'warn',
            );
          } else {
            notify(
              `This is already the cheapest plan for your filters and stores, at ${money(result.evaluation.total)}.`,
              'info',
            );
          }
        } else {
          const result = makePlanFaster(effectivePlan, settingsRef.current, storeIdsRef.current, current, 6, priceBookRef.current ?? undefined);
          if (result.savedMinutes > 0 && result.swaps.length > 0) {
            setPlan(result.plan);
            setNow(current);
            notify(
              `Faster plan ready: ${formatMinutes(result.savedMinutes)} less cooking, now ${formatMinutes(result.evaluation.totalTimeMin)} total. ${result.swaps.length} ${pluralize(result.swaps.length, 'meal')} swapped.`,
              'ok',
            );
          } else {
            notify(
              `This is already the fastest plan for your filters and stores, at ${formatMinutes(result.evaluation.totalTimeMin)} total cooking.`,
              'info',
            );
          }
        }
      } catch {
        notify('Could not optimize the plan. Try again.', 'warn');
      } finally {
        setBusyAction(null);
      }
    }, 90);
  };

  const swapSlotView = swapSlotId ? evaluation.slots.find((view) => view.slot.id === swapSlotId) ?? null : null;

  const swapCandidates = useMemo(() => {
    if (!swapSlotId || !swapSlotView) return [];
    return getSwapCandidates(effectivePlan, swapSlotId, settings, storeIds, now, 8, priceBook ?? undefined);
  }, [swapSlotId, swapSlotView, effectivePlan, settings, storeIds, now, priceBook]);

  const handleSwapPick = (nextRecipeId: string) => {
    if (!swapSlotId) return;
    const next = swapSlot(
      effectivePlan,
      swapSlotId,
      nextRecipeId,
      settingsRef.current,
      storeIdsRef.current,
      new Date(),
      priceBookRef.current ?? undefined,
    );
    setPlan(next);
    setSwapSlotId(null);
    setNow(new Date());
    notify(`Swapped in ${RECIPE_BY_ID[nextRecipeId]?.name ?? 'a new meal'}.`, 'ok');
  };

  const sheetRecipe = recipeId ? RECIPE_BY_ID[recipeId] ?? null : null;
  const sheetBatch = recipeId ? evaluation.batches.find((batch) => batch.recipeId === recipeId) : undefined;
  const sheetCost = sheetRecipe
    ? sheetBatch?.costPerServing ?? planCtx.recipeCostPerServing(sheetRecipe.id)
    : undefined;
  const sheetDefaultServings = useMemo(
    () => plannedRecipeServings(sheetRecipe?.id, evaluation.batches, settings),
    [sheetRecipe, settings, evaluation.batches],
  );

  const sharePayload = useMemo(
    () => buildSharePayload(evaluation, settings, zipInfo, checked),
    [evaluation, settings, zipInfo, checked],
  );

  /** Both the first setup survey and the "Make new plan" survey finish here. */
  const finishWizard = useCallback(
    (result: WizardResult) => {
      const nextSettings = sanitizeSettings(result.settings);
      const validStores = result.storeIds.filter((id) => STORE_IDS.includes(id));
      const nextStores = validStores.length ? validStores : [...DEFAULT_STORES];
      const current = new Date();
      // Mark the new keys before the state updates so the auto-regenerate effect does not roll a second plan.
      regenRef.current = {
        settingsKey: makeSettingsKey(nextSettings),
        storesKey: nextStores.join(','),
        recipeKey: makeRecipeKey(nextSettings),
      };
      const nextPlan = generatePlan(nextSettings, nextStores, makeSeed(), current, priceBookRef.current ?? undefined);
      const nextEval = evaluatePlanWithContext(
        nextPlan,
        createPlanContext(nextSettings, nextStores, current, nextPlan.seed, priceBookRef.current ?? undefined),
      );
      setSettings(nextSettings);
      setStoreIds(nextStores);
      setZipInfo(result.zipInfo);
      setPlan(nextPlan);
      setChecked({});
      setNow(current);
      setWizardOpen(false);
      const finishedSetup = needsSetup;
      setNeedsSetup(false);
      setOnboardedFlag(account.id, true);
      stableRef.current = {
        settingsKey: makeSettingsKey(nextSettings),
        storesKey: nextStores.join(','),
        priceVersion: priceVersionRef.current,
        total: nextEval.budget.priced ? nextEval.total : 0,
      };
      notify(
        finishedSetup
          ? `Setup complete, ${account.name.split(' ')[0]}! Your ${nextSettings.days}-day plan is ready.`
          : `New plan built from your answers: ${nextSettings.days} days, ${nextStores.length} stores, ${money(nextEval.total)} estimated.`,
        'ok',
      );
    },
    [account.id, account.name, needsSetup, notify],
  );

  /**
   * The survey hands off to the Satin Orb loader for a moment while the plan is written,
   * so the step from questions to kitchen reads as one motion.
   */
  const handleWizardComplete = useCallback(
    (result: WizardResult) => {
      setWizardOpen(false);
      setBuildingPlan(true);
      if (buildTimerRef.current !== null) window.clearTimeout(buildTimerRef.current);
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      buildTimerRef.current = window.setTimeout(() => {
        buildTimerRef.current = null;
        finishWizard(result);
        setBuildingPlan(false);
      }, reduceMotion ? 450 : 950);
    },
    [finishWizard],
  );

  const handleSignOut = () => {
    signOut();
    setStorageNamespace(null);
    onSignOut();
  };

  const handleReset = () => {
    clearAllStorage();
    const defaults = cloneDefaultSettings();
    const zip = fallbackNearby('78701') as NearbyResponse;
    const stores = [...DEFAULT_STORES];
    regenRef.current = { settingsKey: makeSettingsKey(defaults), storesKey: stores.join(','), recipeKey: makeRecipeKey(defaults) };
    stableRef.current = { settingsKey: null, storesKey: '', priceVersion: -1, total: 0 };
    setSettings(defaults);
    setStoreIds(stores);
    setZipInfo(zip);
    setFavorites([]);
    setChecked({});
    setPlan(generatePlan(defaults, stores, makeSeed(), new Date(), priceBookRef.current ?? undefined));
    setNow(new Date());
    setSwapSlotId(null);
    setRecipeId(null);
    notify('Settings reset to defaults.', 'info');
  };

  // -------------------------------------------------------------------------
  // Render helpers
  // -------------------------------------------------------------------------

  const currentNav = NAV_ITEMS.find((item) => item.id === tab);
  const currentLabel = currentNav?.label ?? 'Data & sources';
  const groceryItemCount = evaluation.grocery.reduce(
    (sum, group) => sum + group.sections.reduce((sectionSum, section) => sectionSum + section.items.length, 0),
    0,
  );

  const headerActions = (
    <>
      {tab !== 'sources' ? <DataBadge mode={evaluation.dataMode} /> : null}
      <button type="button" className="store-chip" onClick={() => setStoresOpen(true)}>
        <MapPin size={15} aria-hidden="true" />
        <span className="store-chip-copy">
          <strong>{placeLabel(zipInfo)}</strong>
          <small>
            {storeIds.length} of {zipInfo.stores.length} nearby stores
          </small>
        </span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {tab !== 'sources' ? (
        <button type="button" className="btn btn--small btn--primary" onClick={() => setShareOpen(true)}>
          <Share2 size={15} aria-hidden="true" />
          Share list
        </button>
      ) : null}
    </>
  );

  let tabContent = null;
  if (tab === 'plan') {
    tabContent = (
      <PlanTab
        evaluation={evaluation}
        settings={settings}
        zipInfo={zipInfo}
        now={now}
        status={status}
        busyAction={busyAction}
        onOpenSwap={(slotId) => setSwapSlotId(slotId)}
        onOpenRecipe={(id) => setRecipeId(id)}
        onMakeCheaper={() => runOptimize('cheaper')}
        onMakeFaster={() => runOptimize('faster')}
        onRegenerate={handleRegenerate}
        onMakeNewPlan={() => setWizardOpen(true)}
        onOpenShare={() => setShareOpen(true)}
        onGoToGrocery={() => setTab('grocery')}
        onGoToRecipes={() => setTab('recipes')}
        onOpenSources={() => setTab('sources')}
      />
    );
  } else if (tab === 'recipes') {
    tabContent = (
      <RecipesTab
        evaluation={evaluation}
        settings={settings}
        favorites={favorites}
        onOpenRecipe={(id) => setRecipeId(id)}
        onToggleFavorite={toggleFavorite}
        costForRecipe={planCtx.recipeCostPerServing}
        dealIdsForRecipe={planCtx.recipeDealIds}
      />
    );
  } else if (tab === 'grocery') {
    tabContent = (
      <GroceryTab
        evaluation={evaluation}
        settings={settings}
        zipInfo={zipInfo}
        now={now}
        checked={checked}
        onToggleChecked={toggleChecked}
        onClearChecked={() => setChecked({})}
        onOpenShare={() => setShareOpen(true)}
        onOpenStores={() => setStoresOpen(true)}
        onGoToSettings={() => setTab('settings')}
        onStrategyChange={handleStrategyChange}
      />
    );
  } else if (tab === 'deals') {
    tabContent = (
      <DealsTab
        selectedStores={storeIds}
        zipInfo={zipInfo}
        now={now}
        status={status}
        onOpenStores={() => setStoresOpen(true)}
        onOpenSources={() => setTab('sources')}
      />
    );
  } else if (tab === 'settings') {
    tabContent = (
      <SettingsTab
        settings={settings}
        onChange={updateSettings}
        zipInfo={zipInfo}
        selectedStores={storeIds}
        onOpenStores={() => setStoresOpen(true)}
        onOpenSources={() => setTab('sources')}
        onResetSettings={handleReset}
      />
    );
  } else {
    tabContent = <SourcesTab status={status} onOpenStores={() => setStoresOpen(true)} />;
  }

  const toastNode = toast ? (
    <div key={toast.id} className={cx('toast', `toast--${toast.tone}`)} role="status" aria-live="polite">
      {toast.tone === 'ok' ? (
        <CheckCircle2 size={18} aria-hidden="true" />
      ) : toast.tone === 'warn' ? (
        <AlertTriangle size={18} aria-hidden="true" />
      ) : (
        <Info size={18} aria-hidden="true" />
      )}
      <span>{toast.text}</span>
      <button type="button" className="toast-close" onClick={() => setToast(null)} aria-label="Dismiss message">
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  ) : null;

  // A new account must finish the setup survey before the kitchen opens.
  if (needsSetup) {
    return (
      <>
        {buildingPlan ? (
          <PlanBuilder />
        ) : (
          <SetupWizard
            mode="signup"
            accountName={account.name.split(' ')[0]}
            initialSettings={settings}
            initialStores={storeIds}
            initialZipInfo={zipInfo}
            onComplete={handleWizardComplete}
            onCancel={handleSignOut}
          />
        )}
        {toastNode}
      </>
    );
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <aside className="sidebar">
        <div className="sidebar-brand">
          <button
            type="button"
            className="logo-btn"
            onClick={() => setTab('plan')}
            aria-label="Tallyfork — open meal plan"
          >
            <Logo onDark />
          </button>
          <p className="sidebar-tagline">Meal plans that add up.</p>
        </div>

        <nav className="side-nav" aria-label="Main">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={cx('side-link', active && 'is-active')}
                onClick={() => setTab(item.id)}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={19} aria-hidden="true" />
                <span>{item.label}</span>
                {item.id === 'plan' ? (
                  <span
                    className={cx('side-status-dot', evaluation.budget.over || !evaluation.budget.priced ? 'is-over' : 'is-ok')}
                    title={
                      !evaluation.budget.priced
                        ? 'Plan could not be priced'
                        : evaluation.budget.over
                          ? 'Plan is over budget'
                          : 'Plan is within budget'
                    }
                  />
                ) : null}
              </button>
            );
          })}
          <div className="side-divider" />
          <button
            type="button"
            className={cx('side-link side-link--sources', tab === 'sources' && 'is-active')}
            onClick={() => setTab('sources')}
            aria-current={tab === 'sources' ? 'page' : undefined}
          >
            <ShieldCheck size={19} aria-hidden="true" />
            <span>Data &amp; sources</span>
          </button>
        </nav>

        <div className="sidebar-card">
          <div className="sidebar-card-head">
            <DataBadge mode={evaluation.dataMode} />
          </div>
          <p>
            Prices use public data: BLS averages, Whole Foods and Wegmans shelf medians, and local price drops. Items
            without a public price are marked as estimates. No Kroger key or account is needed.
          </p>
          <button type="button" className="sidebar-card-link" onClick={() => setTab('sources')}>
            How data works <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>

        <div className="sidebar-account">
          <span className="sidebar-account-avatar" aria-hidden="true">
            {(account.name.trim()[0] ?? 'T').toUpperCase()}
          </span>
          <span className="sidebar-account-copy">
            <strong>{account.name}</strong>
            <small>{account.email}</small>
          </span>
          <button type="button" className="sidebar-account-out" onClick={handleSignOut} aria-label="Sign out" title="Sign out">
            <LogOut size={16} aria-hidden="true" />
          </button>
        </div>

        <p className="sidebar-foot">Plan · Swap · Shop · Save</p>
      </aside>

      <div className="app-main">
        <header className="mobile-top">
          <button
            type="button"
            className="logo-btn"
            onClick={() => setTab('plan')}
            aria-label="Tallyfork — open meal plan"
          >
            <Logo compact />
          </button>
          <div className="mobile-top-actions">
            <button
              type="button"
              className="mobile-zip-btn"
              onClick={() => setStoresOpen(true)}
              aria-label={`Change nearby stores. ${placeLabel(zipInfo)}`}
            >
              <MapPin size={14} aria-hidden="true" />
              {zipInfo.zip}
              <ChevronDown size={13} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShareOpen(true)}
              aria-label="Share grocery list"
            >
              <Share2 size={18} aria-hidden="true" />
            </button>
            <button type="button" className="icon-btn" onClick={handleSignOut} aria-label="Sign out">
              <LogOut size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        <header className="topbar">
          <div className="topbar-title">
            <span className="eyebrow">{currentLabel}</span>
            <span className="topbar-house">
              {settings.people} {pluralize(settings.people, 'person', 'people')} · {settings.days}{' '}
              {pluralize(settings.days, 'day')} · {money(settings.budget)}{' '}
              {settings.budgetPeriod === 'week' ? 'weekly' : 'per-trip'} budget
            </span>
          </div>
          <div className="topbar-actions">{headerActions}</div>
        </header>

        <main className="main-content" id="main-content">
          {tab !== 'sources' ? (
            <div className="data-banner" role="note">
              <Info size={16} aria-hidden="true" />
              <p>
                <strong>Real prices, estimates marked.</strong> Prices come from U.S. BLS averages, Whole Foods and
                Wegmans shelf medians, and Open Prices shelf observations. Ingredients with no public price show an{' '}
                <em>Estimate</em> tag. No Kroger account or key is needed.
              </p>
              <button type="button" className="data-banner-link" onClick={() => setTab('sources')}>
                How data works <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <div className="tab-stage" key={tab}>
            {tabContent}
          </div>
        </main>

        <nav className="bottom-nav" aria-label="Main">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={cx('bottom-link', active && 'is-active')}
                onClick={() => setTab(item.id)}
                aria-current={active ? 'page' : undefined}
              >
                <span className="bottom-icon">
                  <Icon size={21} aria-hidden="true" />
                  {item.id === 'grocery' && groceryItemCount > 0 ? (
                    <span className="bottom-badge" aria-hidden="true">
                      {groceryItemCount}
                    </span>
                  ) : null}
                </span>
                <span>{item.short}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <StorePicker
        open={storesOpen}
        onClose={() => setStoresOpen(false)}
        zipInfo={zipInfo}
        selected={storeIds}
        onChange={handleStoreIdsChange}
        onNearbyUpdate={(info) => setZipInfo(info)}
      />

      <SwapSheet
        open={Boolean(swapSlotId) && Boolean(swapSlotView)}
        onClose={() => setSwapSlotId(null)}
        slot={swapSlotView}
        candidates={swapCandidates}
        currentTotal={evaluation.total}
        onPick={handleSwapPick}
      />

      <RecipeSheet
        recipe={sheetRecipe}
        onClose={() => setRecipeId(null)}
        isFavorite={sheetRecipe ? favorites.includes(sheetRecipe.id) : false}
        onToggleFavorite={toggleFavorite}
        costPerServing={sheetCost}
        defaultServings={sheetDefaultServings}
        atHome={settings.atHome}
      />

      <ShareSheet open={shareOpen} onClose={() => setShareOpen(false)} payload={sharePayload} />

      {wizardOpen ? (
        <SetupWizard
          mode="new-plan"
          initialSettings={settings}
          initialStores={storeIds}
          initialZipInfo={zipInfo}
          onComplete={handleWizardComplete}
          onCancel={() => setWizardOpen(false)}
        />
      ) : null}

      {toastNode}
      {buildingPlan ? <PlanBuilder /> : null}
    </div>
  );
}

type GateView = 'home' | 'signup' | 'signin';
type Session = { account: AccountRecord; onboarded: boolean };

/** The sign-in / sign-up view lives in history state, so Back and refresh behave as visitors expect. */
function readGate(): GateView {
  const state = window.history.state as { tfGate?: unknown } | null;
  return state?.tfGate === 'signup' || state?.tfGate === 'signin' ? state.tfGate : 'home';
}

/**
 * Entry gate: shared list links never reach this component (see main.tsx).
 * Signed-out visitors land on the public homepage, then choose Sign in or Get started.
 * After sign-up they finish the setup survey, then cook.
 */
export default function App() {
  const [initialSession] = useState<Session | null>(() => loadSession());
  const [session, setSession] = useState<Session | null>(initialSession);
  // Signed-in visitors skip the opening orb and go straight to their kitchen.
  const [bootDone, setBootDone] = useState(initialSession !== null);
  const [gate, setGateState] = useState<GateView>(readGate);

  useEffect(() => {
    if (initialSession !== null) return;
    // The Satin Orb opening screen holds for a beat so the start of the homepage feels deliberate.
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setBootDone(true), reduceMotion ? 300 : 900);
    return () => window.clearTimeout(timer);
  }, [initialSession]);

  useEffect(() => {
    const onPop = () => setGateState(readGate());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (gate === 'home' && session === null) window.scrollTo(0, 0);
  }, [gate, session]);

  const openGate = useCallback((next: Exclude<GateView, 'home'>) => {
    setGateState(next);
    window.history.pushState({ tfGate: next }, '');
  }, []);

  const goHome = useCallback(() => {
    setGateState('home');
    window.history.replaceState(null, '');
  }, []);

  const leaveAuth = useCallback(() => {
    if ((window.history.state as { tfGate?: unknown } | null)?.tfGate) window.history.back();
    else goHome();
  }, [goHome]);

  if (!session && !bootDone) {
    return (
      <div className="boot-screen" role="status" aria-live="polite">
        <SatinOrbLoader label="Opening your kitchen" size={260} className="boot-orb" />
        <span className="sr-only">Opening your kitchen…</span>
      </div>
    );
  }

  if (!session) {
    if (gate === 'home') {
      return <HomePage onSignUp={() => openGate('signup')} onSignIn={() => openGate('signin')} />;
    }
    return (
      <AuthPage
        key={gate}
        initialMode={gate}
        onBack={leaveAuth}
        onAuthenticated={(account) => setSession({ account, onboarded: isOnboarded(account.id) })}
      />
    );
  }

  return (
    <Workspace
      key={session.account.id}
      account={session.account}
      onboarded={session.onboarded}
      onSignOut={() => {
        goHome();
        setSession(null);
      }}
    />
  );
}
