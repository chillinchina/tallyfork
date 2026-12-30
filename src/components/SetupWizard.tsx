import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChefHat,
  CookingPot,
  CupSoda,
  Flame,
  Gauge,
  Heart,
  Heater,
  MapPin,
  Microwave,
  Refrigerator,
  Sandwich,
  Search,
  Soup,
  Sparkles,
  Store as StoreIcon,
  User,
  Users,
  Wallet,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import type {
  Appliance,
  FridgeSpace,
  NearbyResponse,
  Settings,
} from '../../shared/types';
import {
  ALLERGEN_LABELS,
  ALLERGENS,
  APPETITES,
  APPETITE_FACTORS,
  APPETITE_LABELS,
  APPLIANCE_LABELS,
  APPLIANCES,
  CUISINES,
  DIETS,
  DIET_LABELS,
  MEAL_TYPE_LABELS,
} from '../../shared/types';
import { getStore } from '../../shared/stores';
import { getMealPattern, leftoverLimit } from '../../shared/planner';
import { getNearby } from '../lib/api';
import { money, pluralize, skillLabel, trimNum } from '../lib/format';
import { Logo, Spinner, Stepper, StoreTile, Toggle, cx } from './Ui';
import { IngredientPicker } from './IngredientPicker';

const APPLIANCE_ICONS: Record<Appliance, LucideIcon> = {
  stove: Flame,
  oven: Heater,
  microwave: Microwave,
  air_fryer: Wind,
  rice_cooker: CookingPot,
  slow_cooker: Soup,
  pressure_cooker: Gauge,
  blender: CupSoda,
  toaster_oven: Sandwich,
};

const FRIDGE_OPTIONS: Array<{ value: FridgeSpace; label: string; description: string }> = [
  { value: 'small', label: 'Small', description: 'Tiny fridge or freezer. Up to 1 leftover lunch.' },
  { value: 'medium', label: 'Medium', description: 'Standard fridge and freezer. Up to 3 leftover lunches.' },
  { value: 'large', label: 'Large', description: 'Full-size or extra freezer. Up to 4 leftover lunches.' },
];

const BUDGET_PRESETS = [75, 100, 150, 200, 250];
const MAX_TIME_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'No limit' },
  { value: 20, label: '20 min' },
  { value: 30, label: '30 min' },
  { value: 45, label: '45 min' },
  { value: 60, label: '60 min' },
];
const SKILL_OPTIONS: Array<{ value: 1 | 2 | 3; title: string; description: string }> = [
  { value: 1, title: 'Beginner', description: 'Simple recipes with few steps.' },
  { value: 2, title: 'Home cook', description: 'Comfortable with basic cooking.' },
  { value: 3, title: 'Confident', description: 'Ready for longer recipes.' },
];
const APPETITE_OPTIONS = APPETITES.map((value) => ({
  value,
  label: APPETITE_LABELS[value],
  hint: `${APPETITE_FACTORS[value]}× portion`,
}));

const DISLIKE_SUGGESTIONS = ['peanut_butter', 'mushrooms', 'onions', 'tomatoes', 'eggs', 'salmon', 'tofu', 'chickpeas'];
const AT_HOME_SUGGESTIONS = ['olive_oil', 'butter', 'eggs', 'garlic', 'honey', 'cinnamon', 'rice', 'oats'];

const STEPS = [
  { key: 'household', label: 'Household', icon: Users },
  { key: 'budget', label: 'Budget', icon: Wallet },
  { key: 'stores', label: 'Stores', icon: MapPin },
  { key: 'kitchen', label: 'Kitchen', icon: ChefHat },
  { key: 'food', label: 'Food rules', icon: Heart },
  { key: 'pantry', label: 'Pantry', icon: Refrigerator },
] as const;

function toggleValue<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export interface WizardResult {
  settings: Settings;
  storeIds: string[];
  zipInfo: NearbyResponse;
}

export function SetupWizard({
  accountName,
  initialSettings,
  initialStores,
  initialZipInfo,
  mode,
  onComplete,
  onCancel,
}: {
  accountName?: string;
  initialSettings: Settings;
  initialStores: string[];
  initialZipInfo: NearbyResponse;
  mode: 'signup' | 'new-plan';
  onComplete: (result: WizardResult) => void;
  onCancel?: () => void;
}) {
  const [step, setStep] = useState(0);
  const [settings, setSettings] = useState<Settings>(() => ({
    ...initialSettings,
    appliances: [...initialSettings.appliances],
    diets: [...initialSettings.diets],
    allergies: [...initialSettings.allergies],
    dislikes: [...initialSettings.dislikes],
    cuisines: [...initialSettings.cuisines],
    atHome: [...initialSettings.atHome],
    listStrategy: { ...initialSettings.listStrategy },
  }));
  const [storeIds, setStoreIds] = useState<string[]>(initialStores);
  const [zipInfo, setZipInfo] = useState<NearbyResponse>(initialZipInfo);
  const [zipInput, setZipInput] = useState(initialZipInfo.zip);
  const [zipBusy, setZipBusy] = useState(false);
  const [zipMessage, setZipMessage] = useState<string | null>(null);

  const patch = (next: Partial<Settings>) => setSettings((previous) => ({ ...previous, ...next }));
  const pattern = getMealPattern(settings.mealsPerDay);
  const mealServings = settings.people * APPETITE_FACTORS[settings.appetite];
  const nearbyStores = zipInfo.stores;
  const selectedNearby = storeIds.filter((id) => nearbyStores.some((entry) => entry.storeId === id));
  const stepDef = STEPS[step];
  const isLast = step === STEPS.length - 1;
  const budgetTooLow = settings.budget <= 0;

  const toggleStore = (storeId: string) => {
    if (storeIds.includes(storeId)) {
      if (storeIds.length <= 1) return;
      setStoreIds(storeIds.filter((id) => id !== storeId));
    } else {
      setStoreIds([...storeIds, storeId]);
    }
  };

  const lookupZip = async (event?: FormEvent) => {
    event?.preventDefault();
    const zip = zipInput.trim();
    if (!/^\d{5}$/.test(zip)) {
      setZipMessage('Enter a 5-digit ZIP code, for example 78701.');
      return;
    }
    setZipBusy(true);
    setZipMessage(null);
    try {
      const info = await getNearby(zip);
      if (info.stores.length === 0) {
        setZipMessage('No stores from our list were found near this ZIP. Try another ZIP code.');
        return;
      }
      setZipInfo(info);
      const nearbyIds = new Set(info.stores.map((entry) => entry.storeId));
      const kept = storeIds.filter((id) => nearbyIds.has(id));
      const next = kept.length ? kept : info.stores.slice(0, 5).map((entry) => entry.storeId);
      setStoreIds(next);
      const place = info.place ? `${info.place}${info.state ? `, ${info.state}` : ''} ` : '';
      setZipMessage(`Found ${info.stores.length} ${pluralize(info.stores.length, 'store')} near ${place}${info.zip}.`);
    } catch (error) {
      const raw = error instanceof Error ? error.message : '';
      const technical = !raw || /reach|failed|network|fetch|502|503|504/i.test(raw);
      setZipMessage(
        technical
          ? `Store lookup is not reachable right now. You can keep the listed stores for ZIP ${zipInfo.zip}, or try again.`
          : raw,
      );
    } finally {
      setZipBusy(false);
    }
  };

  // A typed ZIP that has not been looked up yet is not the ZIP the plan will use.
  const zipDirty = zipInput.trim() !== zipInfo.zip;

  const canContinue = useMemo(() => {
    if (stepDef.key === 'stores') {
      return !zipDirty && /^\d{5}$/.test(zipInfo.zip) && storeIds.length > 0 && selectedNearby.length > 0;
    }
    if (stepDef.key === 'budget') return !budgetTooLow;
    return true;
  }, [stepDef.key, zipDirty, zipInfo.zip, storeIds.length, selectedNearby.length, budgetTooLow]);

  const goNext = () => {
    if (!canContinue) return;
    if (isLast) {
      onComplete({ settings, storeIds, zipInfo });
      return;
    }
    setStep((value) => Math.min(STEPS.length - 1, value + 1));
  };

  const goBack = () => {
    if (step === 0) {
      onCancel?.();
      return;
    }
    setStep((value) => Math.max(0, value - 1));
  };

  const stepTitle =
    stepDef.key === 'household'
      ? 'Who are you cooking for?'
      : stepDef.key === 'budget'
        ? 'What can you spend?'
        : stepDef.key === 'stores'
          ? 'Where do you shop?'
          : stepDef.key === 'kitchen'
            ? 'What is in your kitchen?'
            : stepDef.key === 'food'
              ? 'What do you eat?'
              : 'What is already at home?';

  const stepIntro =
    stepDef.key === 'household'
      ? 'Tallyfork sizes every recipe and the grocery list to your household and how much you eat.'
      : stepDef.key === 'budget'
        ? 'Set the amount for the whole plan. A weekly budget covers the days in your plan.'
        : stepDef.key === 'stores'
          ? 'Enter your ZIP code and pick from the nearby branches of our fixed 31-store list. You never type a store name.'
          : stepDef.key === 'kitchen'
            ? 'Recipes only use the appliances you pick, and stay inside your skill and time limits.'
            : stepDef.key === 'food'
              ? 'Any recipe that breaks these rules is left out of your plan, your swaps, and your recipe box.'
              : 'Pantry items you already own are not charged to your list. Leftover lunches save money and cooking time.';

  return (
    <div className={cx('wizard-overlay', mode === 'signup' && 'wizard-overlay--signup')} role="dialog" aria-modal="true" aria-labelledby="wizard-title">
      <div className="wizard-shell">
        <aside className="wizard-rail">
          <div className="wizard-rail-brand">
            <Logo onDark compact />
          </div>
          <div className="eyebrow eyebrow--light">{mode === 'signup' ? 'Step 2 of 2 · Setup survey' : 'Make a new plan'}</div>
          <h2 className="wizard-rail-title">
            {mode === 'signup' ? `Welcome${accountName ? `, ${accountName}` : ''}! Let's set up your kitchen.` : 'Answer a few questions for a new plan.'}
          </h2>
          <ol className="wizard-steps">
            {STEPS.map((item, index) => {
              const Icon = item.icon;
              const done = index < step;
              const active = index === step;
              return (
                <li key={item.key}>
                  <button
                    type="button"
                    className={cx('wizard-step', active && 'is-active', done && 'is-done')}
                    onClick={() => setStep(index)}
                    aria-current={active ? 'step' : undefined}
                    disabled={index > step}
                  >
                    <span className="wizard-step-dot" aria-hidden="true">
                      {done ? <Check size={13} strokeWidth={3} /> : <Icon size={15} />}
                    </span>
                    <span className="wizard-step-copy">
                      <small>Step {index + 1}</small>
                      {item.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="wizard-summary">
            <strong>Your plan so far</strong>
            <span>
              {settings.people} {pluralize(settings.people, 'person', 'people')} · {settings.days} {pluralize(settings.days, 'day')} ·{' '}
              {settings.mealsPerDay} {pluralize(settings.mealsPerDay, 'meal')}/day · {APPETITE_LABELS[settings.appetite]} portions
            </span>
            <span>
              {money(settings.budget)} {settings.budgetPeriod === 'week' ? 'weekly' : 'per-trip'} budget · ZIP {zipInfo.zip} · {storeIds.length}{' '}
              {pluralize(storeIds.length, 'store')}
            </span>
          </div>
        </aside>

        <section className="wizard-card">
          <header className="wizard-head">
            <div>
              <div className="eyebrow">
                {stepDef.label} · Question {step + 1} of {STEPS.length}
              </div>
              <h1 id="wizard-title">{stepTitle}</h1>
              <p>{stepIntro}</p>
            </div>
            {onCancel ? (
              <button type="button" className="btn btn--ghost btn--small" onClick={onCancel}>
                Cancel
              </button>
            ) : null}
          </header>

          <div className="wizard-body">
            {stepDef.key === 'household' ? (
              <div className="wizard-fields">
                <div className="wizard-row">
                  <div>
                    <span className="field-label">How many people eat each meal?</span>
                    <p className="field-help">1 to 8 people. Recipes and packs scale to this number.</p>
                  </div>
                  <Stepper value={settings.people} min={1} max={8} onChange={(people) => patch({ people })} ariaLabel="People" />
                </div>
                <div className="wizard-row">
                  <div>
                    <span className="field-label">How many days should the plan cover?</span>
                    <p className="field-help">1 to 7 days at a time.</p>
                  </div>
                  <Stepper value={settings.days} min={1} max={7} onChange={(days) => patch({ days })} ariaLabel="Days" unit="days" />
                </div>
                <div className="wizard-block">
                  <span className="field-label">How many meals each day?</span>
                  <div className="wizard-choice-grid wizard-choice-grid--5" role="group" aria-label="Meals per day">
                    {[1, 2, 3, 4, 5].map((count) => (
                      <button
                        key={count}
                        type="button"
                        className={cx('wizard-choice', settings.mealsPerDay === count && 'is-active')}
                        aria-pressed={settings.mealsPerDay === count}
                        onClick={() => patch({ mealsPerDay: count })}
                      >
                        <strong>{count}</strong>
                        <span>{pluralize(count, 'meal')}</span>
                      </button>
                    ))}
                  </div>
                  <p className="wizard-note">
                    Daily rhythm: {getMealPattern(settings.mealsPerDay).map((type) => MEAL_TYPE_LABELS[type]).join(' → ')}
                  </p>
                </div>
                <div className="wizard-block">
                  <span className="field-label">How much do you want to eat?</span>
                  <p className="field-help">Portion size for each person at each meal. Recipes and grocery amounts scale to it.</p>
                  <div className="wizard-choice-grid" role="group" aria-label="How much do you want to eat">
                    {APPETITE_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className={cx('wizard-choice', settings.appetite === option.value && 'is-active')}
                        aria-pressed={settings.appetite === option.value}
                        onClick={() => patch({ appetite: option.value })}
                      >
                        <strong>{option.label}</strong>
                        <span>{option.hint}</span>
                      </button>
                    ))}
                  </div>
                  <p className="wizard-note">
                    Your plan cooks {trimNum(mealServings, 2)} {mealServings === 1 ? 'serving' : 'servings'} at each meal.
                  </p>
                </div>
              </div>
            ) : null}

            {stepDef.key === 'budget' ? (
              <div className="wizard-fields">
                <div className="wizard-block">
                  <label htmlFor="wizard-budget" className="field-label">
                    Budget amount
                  </label>
                  <div className="budget-input-row">
                    <div className="money-input">
                      <span aria-hidden="true">$</span>
                      <input
                        id="wizard-budget"
                        type="text"
                        inputMode="decimal"
                        value={settings.budget}
                        onChange={(event) => {
                          const cleaned = event.target.value.replace(/[^\d.]/g, '');
                          const parsed = Number.parseFloat(cleaned);
                          if (cleaned === '') patch({ budget: 0 });
                          else if (Number.isFinite(parsed)) patch({ budget: Math.min(5000, Math.max(0, Math.round(parsed * 100) / 100)) });
                        }}
                        aria-describedby="wizard-budget-help"
                      />
                    </div>
                    <div className="segmented" role="group" aria-label="Budget period">
                      <button
                        type="button"
                        className={cx('segmented-btn', settings.budgetPeriod === 'week' && 'is-active')}
                        aria-pressed={settings.budgetPeriod === 'week'}
                        onClick={() => patch({ budgetPeriod: 'week' })}
                      >
                        Per week
                      </button>
                      <button
                        type="button"
                        className={cx('segmented-btn', settings.budgetPeriod === 'trip' && 'is-active')}
                        aria-pressed={settings.budgetPeriod === 'trip'}
                        onClick={() => patch({ budgetPeriod: 'trip' })}
                      >
                        For the trip
                      </button>
                    </div>
                  </div>
                  <div className="wizard-presets" role="group" aria-label="Budget presets">
                    {BUDGET_PRESETS.map((amount) => (
                      <button
                        key={amount}
                        type="button"
                        className={cx('filter-chip filter-chip--plain', settings.budget === amount && 'is-active')}
                        aria-pressed={settings.budget === amount}
                        onClick={() => patch({ budget: amount })}
                      >
                        ${amount}
                      </button>
                    ))}
                  </div>
                  {budgetTooLow ? (
                    <p className="wizard-error" role="alert">
                      Enter a budget above $0 to continue.
                    </p>
                  ) : (
                    <p id="wizard-budget-help" className="wizard-note">
                      That is about {money(settings.budget / Math.max(1, settings.days * pattern.length))} per meal for your
                      household. Tallyfork swaps in cheaper recipes when the total runs over.
                    </p>
                  )}
                </div>
                <div className="wizard-tip">
                  <Sparkles size={17} aria-hidden="true" />
                  <p>
                    A tight budget is fine. Tallyfork prices full grocery packs at your stores, says plainly when a budget is
                    out of reach, and shows the closest option it found.
                  </p>
                </div>
              </div>
            ) : null}

            {stepDef.key === 'stores' ? (
              <div className="wizard-fields">
                <form className="zip-form" onSubmit={lookupZip}>
                  <label htmlFor="wizard-zip" className="field-label">
                    ZIP code
                  </label>
                  <div className="zip-row">
                    <div className="zip-input-wrap">
                      <MapPin size={18} aria-hidden="true" />
                      <input
                        id="wizard-zip"
                        value={zipInput}
                        onChange={(event) => {
                          setZipInput(event.target.value.replace(/[^\d]/g, '').slice(0, 5));
                          if (zipMessage) setZipMessage(null);
                        }}
                        inputMode="numeric"
                        autoComplete="postal-code"
                        placeholder="78701"
                        maxLength={5}
                      />
                    </div>
                    <button type="submit" className="btn btn--ink" disabled={zipBusy}>
                      {zipBusy ? <Spinner /> : <Search size={16} aria-hidden="true" />}
                      {zipBusy ? 'Searching…' : 'Find stores'}
                    </button>
                  </div>
                  <p className="field-help">We check nearby branches of the fixed 31-store list with OpenStreetMap. You never type a store name.</p>
                </form>
                {zipDirty ? (
                  <p className="wizard-note" role="status">
                    Press “Find stores” to load the stores near ZIP {zipInput.trim() || '—'} before you continue. The plan will use
                    ZIP {zipInfo.zip} until you do.
                  </p>
                ) : null}
                {zipMessage ? (
                  <p className="wizard-note" role="status">
                    {zipMessage}
                  </p>
                ) : null}
                <div className="wizard-block">
                  <div className="wizard-stores-head">
                    <div>
                      <span className="field-label">
                        Stores near {zipInfo.place ? `${zipInfo.place}${zipInfo.state ? `, ${zipInfo.state}` : ''} ` : ''}
                        {zipInfo.zip}
                      </span>
                      <p className="field-help">{selectedNearby.length} of {nearbyStores.length} nearby stores picked.</p>
                    </div>
                    <div className="nearby-actions">
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => setStoreIds(nearbyStores.slice(0, 5).map((entry) => entry.storeId))}
                        disabled={nearbyStores.length === 0}
                      >
                        5 closest
                      </button>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => setStoreIds(nearbyStores.map((entry) => entry.storeId))}
                        disabled={nearbyStores.length === 0}
                      >
                        All nearby
                      </button>
                    </div>
                  </div>
                  <div className="store-list wizard-store-list" role="group" aria-label="Nearby stores">
                    {nearbyStores.map((entry) => {
                      const store = getStore(entry.storeId);
                      const isSelected = storeIds.includes(entry.storeId);
                      const isLast = isSelected && storeIds.length === 1;
                      return (
                        <label key={entry.storeId} className={cx('store-row', isSelected && 'is-selected')}>
                          <input
                            type="checkbox"
                            className="sr-only"
                            checked={isSelected}
                            disabled={isLast}
                            onChange={() => toggleStore(entry.storeId)}
                          />
                          <span className="checkbox-box" aria-hidden="true">
                            {isSelected ? <Check size={13} strokeWidth={3} /> : null}
                          </span>
                          <StoreTile storeId={entry.storeId} size="sm" />
                          <span className="store-info">
                            <span className="store-name-line">
                              <strong>{store.name}</strong>
                              <span className="store-distance">
                                {Number.isFinite(entry.distanceMiles) && entry.distanceMiles > 0
                                  ? `${entry.distanceMiles < 10 ? entry.distanceMiles.toFixed(1) : Math.round(entry.distanceMiles)} mi`
                                  : 'Nearby'}
                              </span>
                            </span>
                            {entry.placeName ? <span className="store-address">{entry.placeName}</span> : null}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  {nearbyStores.length === 0 ? (
                    <p className="wizard-note">
                      <StoreIcon size={14} aria-hidden="true" /> Use “Find stores” to load branches near your ZIP.
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {stepDef.key === 'kitchen' ? (
              <div className="wizard-fields">
                <div className="wizard-block">
                  <span className="field-label">Which appliances can you use?</span>
                  <p className="field-help">Pick everything you have. Recipes are limited to this list.</p>
                  <div className="wizard-toggle-grid" role="group" aria-label="Appliances">
                    {APPLIANCES.map((appliance) => {
                      const Icon = APPLIANCE_ICONS[appliance];
                      const active = settings.appliances.includes(appliance);
                      return (
                        <button
                          key={appliance}
                          type="button"
                          className={cx('wizard-toggle', active && 'is-active')}
                          aria-pressed={active}
                          onClick={() => patch({ appliances: toggleValue(settings.appliances, appliance) })}
                        >
                          <Icon size={17} aria-hidden="true" />
                          <span>{APPLIANCE_LABELS[appliance]}</span>
                          {active ? <Check size={15} className="wizard-toggle-check" aria-hidden="true" /> : null}
                        </button>
                      );
                    })}
                  </div>
                  {settings.appliances.length === 0 ? (
                    <p className="wizard-note">No appliances means no-cook recipes only: salads, sandwiches, wraps, snack plates, and no-cook dinner boards.</p>
                  ) : null}
                </div>
                <div className="wizard-block">
                  <span className="field-label">Fridge and freezer space</span>
                  <div className="wizard-choice-grid wizard-choice-grid--3" role="group" aria-label="Fridge space">
                    {FRIDGE_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className={cx('wizard-choice wizard-choice--stack', settings.fridgeSpace === option.value && 'is-active')}
                        aria-pressed={settings.fridgeSpace === option.value}
                        onClick={() => patch({ fridgeSpace: option.value })}
                      >
                        <strong>{option.label}</strong>
                        <span>{option.description}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="wizard-two-col">
                  <div className="wizard-block">
                    <span className="field-label">Cooking skill</span>
                    <div className="wizard-choice-grid" role="group" aria-label="Cooking skill">
                      {SKILL_OPTIONS.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className={cx('wizard-choice wizard-choice--stack', settings.skill === option.value && 'is-active')}
                          aria-pressed={settings.skill === option.value}
                          onClick={() => patch({ skill: option.value })}
                        >
                          <strong>{option.title}</strong>
                          <span>{option.description}</span>
                        </button>
                      ))}
                    </div>
                    <p className="wizard-note">Current level: {skillLabel(settings.skill)}</p>
                  </div>
                  <div className="wizard-block">
                    <span className="field-label">Most time you want to spend on one recipe</span>
                    <div className="wizard-presets" role="group" aria-label="Max time">
                      {MAX_TIME_OPTIONS.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className={cx('filter-chip filter-chip--plain', settings.maxTime === option.value && 'is-active')}
                          aria-pressed={settings.maxTime === option.value}
                          onClick={() => patch({ maxTime: option.value })}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                    <p className="wizard-note">Total time from start to plate, including oven and resting time.</p>
                  </div>
                </div>
              </div>
            ) : null}

            {stepDef.key === 'food' ? (
              <div className="wizard-fields">
                <div className="wizard-block">
                  <span className="field-label">Diet</span>
                  <p className="field-help">Pick any that apply. Leave empty to eat everything.</p>
                  <div className="wizard-presets" role="group" aria-label="Diet">
                    {DIETS.map((diet) => {
                      const active = settings.diets.includes(diet);
                      return (
                        <button
                          key={diet}
                          type="button"
                          className={cx('filter-chip filter-chip--plain', active && 'is-active')}
                          aria-pressed={active}
                          onClick={() => patch({ diets: toggleValue(settings.diets, diet) })}
                        >
                          {DIET_LABELS[diet]}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="wizard-block">
                  <span className="field-label">Allergies</span>
                  <p className="field-help">Recipes with any of these are never planned or suggested.</p>
                  <div className="wizard-presets" role="group" aria-label="Allergies">
                    {ALLERGENS.map((allergen) => {
                      const active = settings.allergies.includes(allergen);
                      return (
                        <button
                          key={allergen}
                          type="button"
                          className={cx('filter-chip filter-chip--plain filter-chip--warn', active && 'is-active')}
                          aria-pressed={active}
                          onClick={() => patch({ allergies: toggleValue(settings.allergies, allergen) })}
                        >
                          {ALLERGEN_LABELS[allergen]}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="wizard-block">
                  <span className="field-label">Favorite cuisines</span>
                  <p className="field-help">Recipes from these cuisines get a boost in your plan.</p>
                  <div className="wizard-presets" role="group" aria-label="Favorite cuisines">
                    {CUISINES.map((cuisine) => {
                      const active = settings.cuisines.includes(cuisine);
                      return (
                        <button
                          key={cuisine}
                          type="button"
                          className={cx('filter-chip filter-chip--plain', active && 'is-active')}
                          aria-pressed={active}
                          onClick={() => patch({ cuisines: toggleValue(settings.cuisines, cuisine) })}
                        >
                          {cuisine}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="wizard-block">
                  <IngredientPicker
                    inputId="wizard-dislikes"
                    label="Foods you dislike"
                    hint="Any ingredient here is kept out of every recipe you see."
                    placeholder="Search an ingredient, e.g. mushrooms"
                    selected={settings.dislikes}
                    suggestions={DISLIKE_SUGGESTIONS}
                    onChange={(dislikes) => patch({ dislikes })}
                  />
                </div>
              </div>
            ) : null}

            {stepDef.key === 'pantry' ? (
              <div className="wizard-fields">
                <div className="wizard-block">
                  <IngredientPicker
                    inputId="wizard-athome"
                    label="Ingredients you already have at home"
                    hint="These are not added to your grocery list or charged to your budget."
                    placeholder="Search an ingredient, e.g. olive oil"
                    selected={settings.atHome}
                    suggestions={AT_HOME_SUGGESTIONS}
                    onChange={(atHome) => patch({ atHome })}
                  />
                </div>
                <div className="wizard-row">
                  <div>
                    <span className="field-label">Reuse leftovers for next-day lunches</span>
                    <p className="field-help">
                      Dinners that make good leftovers cover the next day's lunch. With your fridge space, up to{' '}
                      {leftoverLimit(settings)} {pluralize(leftoverLimit(settings), 'lunch')} can be leftovers.
                    </p>
                  </div>
                  <Toggle
                    checked={settings.reuseLeftovers}
                    onChange={(reuseLeftovers) => patch({ reuseLeftovers })}
                    label="Reuse leftovers"
                  />
                </div>
                <div className="wizard-review">
                  <strong>Ready to build your plan</strong>
                  <ul>
                    <li>
                      <User size={14} aria-hidden="true" /> {settings.people} {pluralize(settings.people, 'person', 'people')}, {settings.days}{' '}
                      {pluralize(settings.days, 'day')}, {settings.mealsPerDay} {pluralize(settings.mealsPerDay, 'meal')} a day,{' '}
                      {APPETITE_LABELS[settings.appetite].toLowerCase()} portions
                    </li>
                    <li>
                      <Wallet size={14} aria-hidden="true" /> {money(settings.budget)} {settings.budgetPeriod === 'week' ? 'weekly' : 'per-trip'} budget
                    </li>
                    <li>
                      <MapPin size={14} aria-hidden="true" /> ZIP {zipInfo.zip} · {storeIds.length} {pluralize(storeIds.length, 'store')}
                    </li>
                    <li>
                      <ChefHat size={14} aria-hidden="true" /> {settings.appliances.length} {pluralize(settings.appliances.length, 'appliance')} ·{' '}
                      {settings.maxTime === 0 ? 'no time limit' : `${settings.maxTime} min max`} · {skillLabel(settings.skill)}
                    </li>
                    <li>
                      <Heart size={14} aria-hidden="true" />{' '}
                      {[settings.diets.length ? settings.diets.map((diet) => DIET_LABELS[diet]).join(', ') : 'no diet', settings.allergies.length ? `${settings.allergies.length} ${pluralize(settings.allergies.length, 'allergy', 'allergies')}` : 'no allergies', settings.dislikes.length ? `${settings.dislikes.length} disliked` : 'no dislikes'].join(' · ')}
                    </li>
                  </ul>
                </div>
              </div>
            ) : null}
          </div>

          <footer className="wizard-foot">
            <button type="button" className="btn btn--ghost" onClick={goBack}>
              <ArrowLeft size={16} aria-hidden="true" />
              {step === 0 ? (mode === 'signup' ? 'Back to sign in' : 'Close') : 'Back'}
            </button>
            <span className="wizard-foot-progress">
              {step + 1} / {STEPS.length}
            </span>
            <button type="button" className="btn btn--primary" onClick={goNext} disabled={!canContinue}>
              {isLast ? <Sparkles size={17} aria-hidden="true" /> : null}
              {isLast ? 'Build my plan' : 'Continue'}
              {!isLast ? <ArrowRight size={16} aria-hidden="true" /> : null}
            </button>
          </footer>
        </section>
      </div>
    </div>
  );
}
