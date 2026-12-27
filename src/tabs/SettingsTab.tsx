import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import {
  BookOpen,
  Check,
  CookingPot,
  CupSoda,
  Flame,
  Gauge,
  Heater,
  MapPin,
  Microwave,
  RotateCcw,
  Sandwich,
  Search,
  Soup,
  Store as StoreIcon,
  Wallet,
  Wind,
  X,
  type LucideIcon,
} from 'lucide-react';
import type {
  Allergen,
  Appliance,
  Cuisine,
  Diet,
  FridgeSpace,
  Ingredient,
  NearbyResponse,
  Settings,
} from '../../shared/types';
import {
  ALLERGEN_LABELS,
  ALLERGENS,
  APPLIANCE_LABELS,
  APPLIANCES,
  CUISINES,
  DIETS,
  DIET_LABELS,
  MEAL_TYPE_LABELS,
} from '../../shared/types';
import { INGREDIENTS, INGREDIENT_BY_ID } from '../../shared/catalog';
import { STORES } from '../../shared/stores';
import { getMealPattern, leftoverLimit } from '../../shared/planner';
import { money, pluralize, skillLabel } from '../lib/format';
import { SafetyNote, Stepper, StoreTile, Toggle, cx } from '../components/Ui';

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
const SKILL_OPTIONS: Array<{ value: 1 | 2 | 3; description: string }> = [
  { value: 1, description: 'Simple recipes with few steps.' },
  { value: 2, description: 'Comfortable with basic cooking.' },
  { value: 3, description: 'Ready for longer recipes.' },
];

const DISLIKE_SUGGESTIONS = ['peanut_butter', 'mushrooms', 'onions', 'tomatoes', 'eggs', 'salmon', 'tofu', 'chickpeas'];
const AT_HOME_SUGGESTIONS = ['olive_oil', 'butter', 'eggs', 'garlic', 'honey', 'cinnamon', 'rice', 'oats'];

function toggleValue<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function IngredientPicker({
  inputId,
  label,
  hint,
  placeholder,
  selected,
  suggestions,
  onChange,
}: {
  inputId: string;
  label: string;
  hint: string;
  placeholder: string;
  selected: string[];
  suggestions: string[];
  onChange: (next: string[]) => void;
}) {
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = INGREDIENTS.filter((ingredient) => !selected.includes(ingredient.id));
    if (!q) {
      return suggestions
        .filter((id) => !selected.includes(id) && INGREDIENT_BY_ID[id])
        .slice(0, 6)
        .map((id) => INGREDIENT_BY_ID[id]);
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    return pool
      .filter((ingredient) => {
        const haystack = `${ingredient.name} ${ingredient.searchTerm ?? ''} ${ingredient.section}`.toLowerCase();
        return tokens.every((token) => haystack.includes(token));
      })
      .slice(0, 8);
  }, [query, selected, suggestions]);

  const add = (id: string) => {
    if (selected.includes(id)) return;
    onChange([...selected, id]);
    setQuery('');
  };

  const remove = (id: string) => onChange(selected.filter((item) => item !== id));

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && results.length > 0) {
      event.preventDefault();
      add(results[0].id);
    }
  };

  return (
    <div className="picker">
      <label htmlFor={inputId} className="field-label">
        {label}
      </label>
      <p className="field-help picker-hint">{hint}</p>
      {selected.length > 0 ? (
        <div className="picked-list" aria-label={`${label} selected`}>
          {selected.map((id) => {
            const ingredient = INGREDIENT_BY_ID[id];
            if (!ingredient) return null;
            return (
              <span key={id} className="picked-chip">
                {ingredient.name}
                <button type="button" onClick={() => remove(id)} aria-label={`Remove ${ingredient.name}`}>
                  <X size={13} strokeWidth={2.5} aria-hidden="true" />
                </button>
              </span>
            );
          })}
        </div>
      ) : (
        <p className="picker-none">Nothing selected yet.</p>
      )}
      <div className="input-with-icon picker-search">
        <Search size={16} aria-hidden="true" />
        <input
          id={inputId}
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          maxLength={50}
        />
        {query ? (
          <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label={`Clear ${label} search`}>
            <X size={15} />
          </button>
        ) : null}
      </div>
      {results.length > 0 ? (
        <div className="picker-results" role="group" aria-label={`${label} suggestions`}>
          <span className="picker-results-label">{query.trim() ? 'Matches' : 'Common picks'}</span>
          <div className="picker-result-list">
            {results.map((ingredient: Ingredient) => (
              <button key={ingredient.id} type="button" className="picker-result" onClick={() => add(ingredient.id)}>
                {ingredient.name}
                <span>{ingredient.section}</span>
              </button>
            ))}
          </div>
        </div>
      ) : query.trim() ? (
        <p className="picker-empty">No more ingredients match “{query.trim()}”.</p>
      ) : null}
    </div>
  );
}

export function SettingsTab({
  settings,
  onChange,
  zipInfo,
  selectedStores,
  onOpenStores,
  onOpenSources,
  onResetSettings,
}: {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  zipInfo: NearbyResponse;
  selectedStores: string[];
  onOpenStores: () => void;
  onOpenSources: () => void;
  onResetSettings: () => void;
}) {
  const [budgetText, setBudgetText] = useState(String(settings.budget));
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    const parsed = Number.parseFloat(budgetText);
    if (!Number.isFinite(parsed) || Math.abs(parsed - settings.budget) > 0.001) {
      setBudgetText(String(settings.budget));
    }
    // Only resync when the stored budget changes from outside this field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.budget]);

  const budgetNum = Number.parseFloat(budgetText);
  const mealPattern = getMealPattern(settings.mealsPerDay);
  const leftoverCap = leftoverLimit(settings);
  const selectedNearbyCount = zipInfo.stores.filter((entry) => selectedStores.includes(entry.storeId)).length;

  const handleBudgetText = (raw: string) => {
    const cleaned = raw.replace(/[^\d.]/g, '');
    if (cleaned === '') {
      setBudgetText('');
      return;
    }
    setBudgetText(cleaned);
    const parsed = Number.parseFloat(cleaned);
    if (Number.isFinite(parsed)) {
      onChange({ budget: Math.min(5000, Math.max(0, Math.round(parsed * 100) / 100)) });
    }
  };

  const handleBudgetBlur = () => {
    if (!Number.isFinite(budgetNum)) {
      setBudgetText(String(settings.budget));
      return;
    }
    setBudgetText(String(settings.budget));
  };

  const setBudget = (value: number) => {
    setBudgetText(String(value));
    onChange({ budget: value });
  };

  const handleReset = () => {
    onResetSettings();
    setConfirmReset(false);
  };

  return (
    <div className="tab settings-tab">
      <div className="tab-head">
        <div>
          <div className="eyebrow">Settings</div>
          <h1>Make Tallyfork yours</h1>
          <p className="tab-sub">
            Every change updates the plan, recipes, and grocery list. Your settings stay in this browser.
          </p>
        </div>
        <div className="tab-head-actions">
          {confirmReset ? (
            <div className="reset-confirm" role="group" aria-label="Confirm reset">
              <span>Reset all settings?</span>
              <button type="button" className="btn btn--small btn--danger" onClick={handleReset}>
                Reset
              </button>
              <button type="button" className="btn btn--small btn--ghost" onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn--ghost" onClick={() => setConfirmReset(true)}>
              <RotateCcw size={15} aria-hidden="true" />
              Reset to defaults
            </button>
          )}
        </div>
      </div>

      <div className="settings-grid">
        <section className="settings-card settings-card--wide" aria-labelledby="settings-budget-title">
          <header className="settings-card-head">
            <span className="settings-icon" aria-hidden="true">
              <Wallet size={19} />
            </span>
            <div>
              <h2 id="settings-budget-title">Budget &amp; household</h2>
              <p>What you can spend and how many meals you need.</p>
            </div>
          </header>

          <div className="budget-row">
            <div className="budget-field">
              <label htmlFor="budget-input" className="field-label">
                Budget
              </label>
              <div className="budget-input-row">
                <div className="money-input">
                  <span aria-hidden="true">$</span>
                  <input
                    id="budget-input"
                    type="text"
                    inputMode="decimal"
                    value={budgetText}
                    onChange={(event) => handleBudgetText(event.target.value)}
                    onBlur={handleBudgetBlur}
                    aria-describedby="budget-help"
                  />
                </div>
                <div className="segmented" role="group" aria-label="Budget period">
                  <button
                    type="button"
                    className={cx('segmented-btn', settings.budgetPeriod === 'week' && 'is-active')}
                    aria-pressed={settings.budgetPeriod === 'week'}
                    onClick={() => onChange({ budgetPeriod: 'week' })}
                  >
                    Per week
                  </button>
                  <button
                    type="button"
                    className={cx('segmented-btn', settings.budgetPeriod === 'trip' && 'is-active')}
                    aria-pressed={settings.budgetPeriod === 'trip'}
                    onClick={() => onChange({ budgetPeriod: 'trip' })}
                  >
                    Per trip
                  </button>
                </div>
              </div>
              <div className="budget-presets" role="group" aria-label="Budget presets">
                {BUDGET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={cx('preset-chip', Math.abs(settings.budget - preset) < 0.005 && 'is-active')}
                    aria-pressed={Math.abs(settings.budget - preset) < 0.005}
                    onClick={() => setBudget(preset)}
                  >
                    ${preset}
                  </button>
                ))}
              </div>
              <p id="budget-help" className="field-help">
                {settings.budgetPeriod === 'week'
                  ? 'The full grocery list for this plan should fit one week of spending.'
                  : 'The full grocery list for this plan should fit one shopping trip.'}{' '}
                If it cannot, Tallyfork says so and shows the closest option.
              </p>
            </div>

            <div className="stepper-cards">
              <div className="stepper-card">
                <span className="field-label">People</span>
                <Stepper
                  value={settings.people}
                  min={1}
                  max={8}
                  onChange={(value) => onChange({ people: value })}
                  ariaLabel="people"
                />
              </div>
              <div className="stepper-card">
                <span className="field-label">Days</span>
                <Stepper
                  value={settings.days}
                  min={1}
                  max={7}
                  onChange={(value) => onChange({ days: value })}
                  ariaLabel="days"
                />
              </div>
              <div className="stepper-card">
                <span className="field-label">Meals per day</span>
                <Stepper
                  value={settings.mealsPerDay}
                  min={1}
                  max={5}
                  onChange={(value) => onChange({ mealsPerDay: value })}
                  ariaLabel="meals per day"
                />
              </div>
            </div>
          </div>
          <p className="field-help meal-pattern-line">
            Daily meals: <strong>{mealPattern.map((meal) => MEAL_TYPE_LABELS[meal]).join(', ')}</strong>. Budget is for
            the whole plan list, not per person.
          </p>
        </section>

        <section className="settings-card" aria-labelledby="settings-stores-title">
          <header className="settings-card-head">
            <span className="settings-icon" aria-hidden="true">
              <MapPin size={19} />
            </span>
            <div>
              <h2 id="settings-stores-title">Stores &amp; ZIP</h2>
              <p>Only stores near your ZIP can be picked.</p>
            </div>
          </header>
          <div className="store-summary-row">
            <div className="store-summary-tiles" aria-hidden="true">
              {selectedStores.slice(0, 6).map((id) => (
                <StoreTile key={id} storeId={id} size="sm" />
              ))}
              {selectedStores.length > 6 ? <span className="store-more">+{selectedStores.length - 6}</span> : null}
            </div>
            <div className="store-summary-copy">
              <strong>
                {zipInfo.place ? `${zipInfo.place}${zipInfo.state ? `, ${zipInfo.state}` : ''}` : `ZIP ${zipInfo.zip}`}
              </strong>
              <span>
                {selectedStores.length} {pluralize(selectedStores.length, 'store')} selected from{' '}
                {zipInfo.stores.length} nearby
                {selectedNearbyCount < selectedStores.length
                  ? ` · ${selectedStores.length - selectedNearbyCount} outside this ZIP`
                  : ''}
              </span>
            </div>
          </div>
          <button type="button" className="btn btn--ghost" onClick={onOpenStores}>
            <StoreIcon size={16} aria-hidden="true" />
            Change stores or ZIP
          </button>
          <p className="field-help">
            Store choice comes from a fixed list of 31 chains, matched to nearby branches. No typing store names.
          </p>
        </section>

        <section className="settings-card" aria-labelledby="settings-appliances-title">
          <header className="settings-card-head">
            <span className="settings-icon" aria-hidden="true">
              <CookingPot size={19} />
            </span>
            <div>
              <h2 id="settings-appliances-title">Appliances you can use</h2>
              <p>Recipes only use the appliances you turn on.</p>
            </div>
          </header>
          <div className="toggle-grid" role="group" aria-label="Available appliances">
            {APPLIANCES.map((appliance) => {
              const Icon = APPLIANCE_ICONS[appliance];
              const active = settings.appliances.includes(appliance);
              return (
                <button
                  key={appliance}
                  type="button"
                  className={cx('toggle-chip', active && 'is-active')}
                  aria-pressed={active}
                  onClick={() => onChange({ appliances: toggleValue(settings.appliances, appliance) })}
                >
                  <Icon size={19} aria-hidden="true" />
                  <span>{APPLIANCE_LABELS[appliance]}</span>
                  <span className="toggle-chip-mark" aria-hidden="true">
                    {active ? <Check size={13} strokeWidth={3} /> : null}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="field-help">
            {settings.appliances.length === 0
              ? 'No appliances on: the plan uses no-cook recipes only.'
              : `${settings.appliances.length} of ${APPLIANCES.length} appliances on. Turn all off for no-cook meals only.`}
          </p>
        </section>

        <section className="settings-card settings-card--wide" aria-labelledby="settings-diet-title">
          <header className="settings-card-head">
            <span className="settings-icon" aria-hidden="true">
              <Check size={19} />
            </span>
            <div>
              <h2 id="settings-diet-title">Diet &amp; allergies</h2>
              <p>Hard rules. Recipes that break them never enter your plan.</p>
            </div>
          </header>

          <div className="field-block">
            <span className="field-label" id="diet-label">
              Diet
            </span>
            <div className="option-chip-wrap" role="group" aria-labelledby="diet-label">
              {DIETS.map((diet: Diet) => {
                const active = settings.diets.includes(diet);
                return (
                  <button
                    key={diet}
                    type="button"
                    className={cx('option-chip', active && 'is-active')}
                    aria-pressed={active}
                    onClick={() => onChange({ diets: toggleValue(settings.diets, diet) })}
                  >
                    {DIET_LABELS[diet]}
                    {active ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field-block allergy-block">
            <span className="field-label" id="allergy-label">
              Allergies to avoid
            </span>
            <div className="allergy-grid" role="group" aria-labelledby="allergy-label">
              {ALLERGENS.map((allergen: Allergen) => {
                const active = settings.allergies.includes(allergen);
                return (
                  <button
                    key={allergen}
                    type="button"
                    className={cx('allergy-chip', active && 'is-active')}
                    aria-pressed={active}
                    onClick={() => onChange({ allergies: toggleValue(settings.allergies, allergen) })}
                  >
                    <span className="allergy-check" aria-hidden="true">
                      {active ? <Check size={12} strokeWidth={3} /> : null}
                    </span>
                    {ALLERGEN_LABELS[allergen]}
                  </button>
                );
              })}
            </div>
            <p className="field-help">
              {settings.allergies.length === 0
                ? 'No allergies selected. If you have one, pick it here so no recipe can include it.'
                : `Blocking ${settings.allergies
                    .map((allergen) => ALLERGEN_LABELS[allergen])
                    .join(', ')} in every recipe and ingredient. Always check labels in the store and kitchen.`}
            </p>
            <SafetyNote>
              Recipes and products change. Tallyfork blocks listed allergens by ingredient data, but it cannot
              guarantee a package is allergen-free. Always read the label.
            </SafetyNote>
          </div>
        </section>

        <section className="settings-card" aria-labelledby="settings-dislikes-title">
          <header className="settings-card-head">
            <span className="settings-icon" aria-hidden="true">
              <X size={19} />
            </span>
            <div>
              <h2 id="settings-dislikes-title">Disliked foods</h2>
              <p>Recipes with these ingredients are skipped.</p>
            </div>
          </header>
          <IngredientPicker
            inputId="dislikes-input"
            label="Add a food to avoid"
            hint="Search the catalog. Press Enter to add the first match."
            placeholder="mushrooms, peanut butter, salmon…"
            selected={settings.dislikes}
            suggestions={DISLIKE_SUGGESTIONS}
            onChange={(dislikes) => onChange({ dislikes })}
          />
        </section>

        <section className="settings-card" aria-labelledby="settings-kitchen-title">
          <header className="settings-card-head">
            <span className="settings-icon" aria-hidden="true">
              <Flame size={19} />
            </span>
            <div>
              <h2 id="settings-kitchen-title">Skill, time &amp; cuisines</h2>
              <p>Shape which recipes the planner offers.</p>
            </div>
          </header>

          <div className="field-block">
            <span className="field-label" id="skill-label">
              Cooking skill
            </span>
            <div className="skill-options" role="group" aria-labelledby="skill-label">
              {SKILL_OPTIONS.map((option) => {
                const active = settings.skill === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    className={cx('skill-option', active && 'is-active')}
                    aria-pressed={active}
                    onClick={() => onChange({ skill: option.value })}
                  >
                    <strong>{skillLabel(option.value)}</strong>
                    <span>{option.description}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field-block">
            <span className="field-label" id="maxtime-label">
              Max cooking time per meal
            </span>
            <div className="option-chip-wrap" role="group" aria-labelledby="maxtime-label">
              {MAX_TIME_OPTIONS.map((option) => {
                const active = settings.maxTime === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    className={cx('option-chip option-chip--small', active && 'is-active')}
                    aria-pressed={active}
                    onClick={() => onChange({ maxTime: option.value })}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <p className="field-help">Recipes longer than this are skipped. Active time and total time both matter.</p>
          </div>

          <div className="field-block">
            <span className="field-label" id="cuisine-label">
              Favorite cuisines
            </span>
            <div className="option-chip-wrap" role="group" aria-labelledby="cuisine-label">
              {CUISINES.map((cuisine: Cuisine) => {
                const active = settings.cuisines.includes(cuisine);
                return (
                  <button
                    key={cuisine}
                    type="button"
                    className={cx('option-chip option-chip--small', active && 'is-active')}
                    aria-pressed={active}
                    onClick={() => onChange({ cuisines: toggleValue(settings.cuisines, cuisine) })}
                  >
                    {cuisine}
                    {active ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : null}
                  </button>
                );
              })}
            </div>
            <p className="field-help">
              {settings.cuisines.length === 0
                ? 'No favorites yet. The planner mixes cuisines for variety and price.'
                : 'Favorite cuisines get a scoring boost. They do not block other recipes.'}
            </p>
          </div>
        </section>

        <section className="settings-card" aria-labelledby="settings-fridge-title">
          <header className="settings-card-head">
            <span className="settings-icon" aria-hidden="true">
              <Gauge size={19} />
            </span>
            <div>
              <h2 id="settings-fridge-title">Fridge, freezer &amp; leftovers</h2>
              <p>Space limits how many leftovers the plan reuses.</p>
            </div>
          </header>

          <div className="fridge-options" role="radiogroup" aria-label="Fridge and freezer space">
            {FRIDGE_OPTIONS.map((option) => {
              const active = settings.fridgeSpace === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={cx('fridge-option', active && 'is-active')}
                  onClick={() => onChange({ fridgeSpace: option.value })}
                >
                  <span className="radio-dot" aria-hidden="true" />
                  <span>
                    <strong>{option.label}</strong>
                    <small>{option.description}</small>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="switch-row">
            <div>
              <strong>Reuse leftovers</strong>
              <p>Plan extra dinner servings to cover next-day lunches and cut food waste.</p>
            </div>
            <Toggle
              checked={settings.reuseLeftovers}
              onChange={(reuseLeftovers) => onChange({ reuseLeftovers })}
              label="Reuse leftovers"
            />
          </div>
          <p className="field-help">
            {!settings.reuseLeftovers
              ? 'Leftovers are off. Every meal is cooked fresh.'
              : leftoverCap > 0
                ? `With ${settings.days} days and ${settings.mealsPerDay} meals a day, up to ${leftoverCap} ${pluralize(leftoverCap, 'lunch', 'lunches')} can reuse leftovers.`
                : 'Add at least 2 days and 2 meals a day to reuse leftovers.'}
          </p>
        </section>

        <section className="settings-card settings-card--wide" aria-labelledby="settings-home-title">
          <header className="settings-card-head">
            <span className="settings-icon" aria-hidden="true">
              <CookingPot size={19} />
            </span>
            <div>
              <h2 id="settings-home-title">Ingredients already at home</h2>
              <p>These are not charged on the grocery list, up to the amount the plan uses.</p>
            </div>
          </header>
          <IngredientPicker
            inputId="athome-input"
            label="Add what you have"
            hint="Search the catalog. Tap a suggestion to add it, or press Enter to add the first match."
            placeholder="olive oil, eggs, rice, garlic…"
            selected={settings.atHome}
            suggestions={AT_HOME_SUGGESTIONS}
            onChange={(atHome) => onChange({ atHome })}
          />
        </section>
      </div>

      <div className="settings-foot">
        <SafetyNote />
        <div className="settings-link-row">
          <button type="button" className="btn btn--ghost" onClick={onOpenSources}>
            <BookOpen size={16} aria-hidden="true" />
            Data sources &amp; store coverage
          </button>
          <span className="field-help">
            {STORES.length} stores in the fixed list · {INGREDIENTS.length} ingredients in the catalog ·{' '}
            {money(settings.budget)} {settings.budgetPeriod === 'week' ? 'weekly' : 'per-trip'} budget
          </span>
        </div>
      </div>
    </div>
  );
}
