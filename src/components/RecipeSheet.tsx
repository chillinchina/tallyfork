import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Heart,
  Lightbulb,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Timer,
  Users,
} from 'lucide-react';
import type { Recipe } from '../../shared/types';
import { ALLERGEN_LABELS, APPLIANCE_LABELS, MEAL_TYPE_LABELS } from '../../shared/types';
import { getRecipeAllergens, getRecipeIngredientDetails } from '../../shared/recipes';
import { formatMinutes, formatQty, formatTimer, money, skillLabel, trimNum } from '../lib/format';
import { Badge, RecipePhoto, SafetyNote, Sheet, cx } from './Ui';

const MIN_SERVINGS = 0.5;
const MAX_SERVINGS = 12;
const SERVING_STEP = 0.5;

/** Step on a half-serving grid, snapping fractional planned amounts to the nearest grid line. */
function stepServings(value: number, direction: 1 | -1): number {
  const raw =
    direction > 0
      ? Math.ceil((value + 0.001) / SERVING_STEP) * SERVING_STEP
      : Math.floor((value - 0.001) / SERVING_STEP) * SERVING_STEP;
  return Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, Math.round(raw * 100) / 100));
}

interface TimerState {
  stepIndex: number;
  label: string;
  total: number;
  remaining: number;
  running: boolean;
  done: boolean;
  endsAt: number | null;
}

export function RecipeSheet({
  recipe,
  onClose,
  isFavorite,
  onToggleFavorite,
  costPerServing,
  defaultServings,
  atHome = [],
}: {
  recipe: Recipe | null;
  onClose: () => void;
  isFavorite: boolean;
  onToggleFavorite: (recipeId: string) => void;
  costPerServing?: number;
  defaultServings?: number;
  atHome?: string[];
}) {
  const [servings, setServings] = useState(defaultServings ?? recipe?.baseServings ?? 2);
  const [timer, setTimer] = useState<TimerState | null>(null);
  const [checkedIngredients, setCheckedIngredients] = useState<Set<number>>(new Set());
  const recipeId = recipe?.id;

  useEffect(() => {
    if (recipe) {
      setServings(defaultServings ?? recipe.baseServings);
      setTimer(null);
      setCheckedIngredients(new Set());
    }
  }, [recipeId, defaultServings]);

  useEffect(() => {
    if (!timer?.running || timer.endsAt === null) return;
    // Count down from a fixed deadline so timers stay accurate in a background tab.
    const tick = () => {
      setTimer((previous) => {
        if (!previous || !previous.running || previous.endsAt === null) return previous;
        const remaining = Math.max(0, Math.ceil((previous.endsAt - Date.now()) / 1000));
        if (remaining <= 0) {
          return { ...previous, remaining: 0, running: false, done: true, endsAt: null };
        }
        return remaining === previous.remaining ? previous : { ...previous, remaining };
      });
    };
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [timer?.running, timer?.endsAt]);

  const details = useMemo(() => (recipe ? getRecipeIngredientDetails(recipe) : []), [recipe]);

  if (!recipe) return null;

  const scale = servings / recipe.baseServings;
  const servingsLabel = `${trimNum(servings, 2)} ${servings === 1 ? 'serving' : 'servings'}`;
  const allergens = getRecipeAllergens(recipe);
  const timerDoneLabel = timer?.label;

  const startTimer = (stepIndex: number, seconds: number, label: string) => {
    setTimer({
      stepIndex,
      label,
      total: seconds,
      remaining: seconds,
      running: true,
      done: false,
      endsAt: Date.now() + seconds * 1000,
    });
  };

  const toggleIngredient = (index: number) => {
    setCheckedIngredients((previous) => {
      const next = new Set(previous);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const toggleFavorite = () => onToggleFavorite(recipe.id);

  return (
    <Sheet
      open
      onClose={onClose}
      eyebrow={`${MEAL_TYPE_LABELS[recipe.mealType]} recipe`}
      title={recipe.name}
      size="lg"
      footer={
        <div className="sheet-foot-row">
          <button
            type="button"
            className={cx('btn', isFavorite ? 'btn--favorite-on' : 'btn--ghost')}
            onClick={toggleFavorite}
            aria-pressed={isFavorite}
          >
            <Heart size={17} fill={isFavorite ? 'currentColor' : 'none'} />
            {isFavorite ? 'Saved to favorites' : 'Save to favorites'}
          </button>
          <button type="button" className="btn btn--primary" onClick={onClose}>
            Done
          </button>
        </div>
      }
    >
      <RecipePhoto recipe={recipe} size="hero" className="recipe-hero-photo" />
      <div className="recipe-hero">
        <div className="recipe-hero-copy">
          <p>{recipe.description}</p>
          <div className="recipe-chip-row">
            <Badge tone="neutral">
              <Clock size={12} aria-hidden="true" />
              {formatMinutes(recipe.totalMin)} total
            </Badge>
            <Badge tone="neutral">{recipe.activeMin} min active</Badge>
            <Badge tone="neutral">{skillLabel(recipe.skill)}</Badge>
            {recipe.cuisines.map((cuisine) => (
              <Badge key={cuisine} tone="blue">
                {cuisine}
              </Badge>
            ))}
            {recipe.leftoverFriendly ? <Badge tone="violet">Leftover-friendly</Badge> : null}
            {recipe.appliances.length > 0 ? (
              recipe.appliances.map((appliance) => (
                <Badge key={appliance} tone="butter">
                  {APPLIANCE_LABELS[appliance]}
                </Badge>
              ))
            ) : (
              <Badge tone="green">No appliances</Badge>
            )}
          </div>
        </div>
      </div>

      <div className="recipe-facts">
        <div className="recipe-fact">
          <span className="fact-label">Servings</span>
          <div className="servings-stepper">
            <button
              type="button"
              onClick={() => setServings((value) => stepServings(value, -1))}
              disabled={servings <= MIN_SERVINGS + 0.001}
              aria-label="Decrease servings"
            >
              <Minus size={15} />
            </button>
            <span aria-live="polite">
              <Users size={15} aria-hidden="true" />
              {trimNum(servings, 2)}
            </span>
            <button
              type="button"
              onClick={() => setServings((value) => stepServings(value, 1))}
              disabled={servings >= MAX_SERVINGS - 0.001}
              aria-label="Increase servings"
            >
              <Plus size={15} />
            </button>
          </div>
        </div>
        {costPerServing !== undefined ? (
          <>
            <div className="recipe-fact">
              <span className="fact-label">Est. cost per serving</span>
              <strong className="fact-value">{money(costPerServing)}</strong>
            </div>
            <div className="recipe-fact">
              <span className="fact-label">Est. for {servingsLabel}</span>
              <strong className="fact-value">{money(costPerServing * servings)}</strong>
            </div>
          </>
        ) : (
          <div className="recipe-fact recipe-fact--wide">
            <span className="fact-label">Cost estimate</span>
            <span className="fact-note">Not in this plan yet. Add it or see the Grocery tab for full-package costs.</span>
          </div>
        )}
      </div>

      <div className="allergen-line">
        {allergens.length > 0 ? (
          <>
            <ShieldAlert size={16} aria-hidden="true" />
            <span>
              Contains allergens:{' '}
              <strong>{allergens.map((allergen) => ALLERGEN_LABELS[allergen]).join(', ')}</strong>. None of your
              listed allergens are in this recipe.
            </span>
          </>
        ) : (
          <>
            <Check size={16} aria-hidden="true" />
            <span>No top-9 allergens in the recipe ingredients. Check labels anyway.</span>
          </>
        )}
      </div>

      {timer?.done ? (
        <div className="timer-alert" role="alert">
          <Timer size={18} aria-hidden="true" />
          <strong>Time&apos;s up: {timerDoneLabel}.</strong>
          <button type="button" className="mini-btn" onClick={() => setTimer(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="recipe-columns">
        <section aria-labelledby="recipe-ingredients-title">
          <h3 id="recipe-ingredients-title" className="subhead">
            Ingredients
            <span>{servingsLabel}</span>
          </h3>
          <ul className="ingredient-list">
            {details.map((entry, index) => {
              const checked = checkedIngredients.has(index);
              const atHomeItem = atHome.includes(entry.ingredient.id);
              return (
                <li key={`${entry.ingredient.id}-${index}`}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    className={cx('ingredient-row', checked && 'is-checked')}
                    onClick={() => toggleIngredient(index)}
                  >
                    <span className="ingredient-check" aria-hidden="true">
                      {checked ? <Check size={13} strokeWidth={3} /> : null}
                    </span>
                    <span className="ingredient-qty">{formatQty(entry.qty * scale, entry.ingredient.unit)}</span>
                    <span className="ingredient-name">
                      {entry.ingredient.name}
                      {entry.note ? <small>{entry.note}</small> : null}
                    </span>
                    {atHomeItem ? <Badge tone="green">At home</Badge> : null}
                  </button>
                </li>
              );
            })}
          </ul>
          {recipe.tip ? (
            <div className="recipe-tip">
              <Lightbulb size={17} aria-hidden="true" />
              <p>
                <strong>Tip:</strong> {recipe.tip}
              </p>
            </div>
          ) : null}
        </section>

        <section aria-labelledby="recipe-steps-title">
          <h3 id="recipe-steps-title" className="subhead">
            Steps
            <span>
              {recipe.steps.length} steps · {formatMinutes(recipe.totalMin)}
            </span>
          </h3>
          <ol className="recipe-steps">
            {recipe.steps.map((step, index) => {
              const isActiveTimer = timer?.stepIndex === index;
              return (
                <li key={index} className={cx(isActiveTimer && 'is-timed')}>
                  <span className="step-num" aria-hidden="true">
                    {index + 1}
                  </span>
                  <div className="step-body">
                    <p>{step.text}</p>
                    {step.timerSeconds ? (
                      <>
                        {isActiveTimer && timer ? (
                          <div className={cx('timer-panel', timer.done && 'is-done')}>
                            <div className="timer-display" aria-live="off">
                              <Timer size={18} aria-hidden="true" />
                              <span className="timer-clock">{formatTimer(timer.remaining)}</span>
                              <small>{timer.label}</small>
                            </div>
                            <div className="timer-actions">
                              {!timer.done ? (
                                <button
                                  type="button"
                                  className="btn btn--small btn--ink"
                                  onClick={() =>
                                    setTimer((previous) => {
                                      if (!previous) return previous;
                                      if (previous.running) {
                                        const remaining = previous.endsAt
                                          ? Math.max(0, Math.ceil((previous.endsAt - Date.now()) / 1000))
                                          : previous.remaining;
                                        return {
                                          ...previous,
                                          running: false,
                                          endsAt: null,
                                          remaining,
                                          done: remaining <= 0,
                                        };
                                      }
                                      const remaining = Math.max(1, previous.remaining);
                                      return {
                                        ...previous,
                                        running: true,
                                        done: false,
                                        remaining,
                                        endsAt: Date.now() + remaining * 1000,
                                      };
                                    })
                                  }
                                >
                                  {timer.running ? <Pause size={14} /> : <Play size={14} />}
                                  {timer.running ? 'Pause' : 'Resume'}
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className="btn btn--small btn--ghost"
                                onClick={() => {
                                  if (timer.done) setTimer(null);
                                  else
                                    setTimer((previous) =>
                                      previous
                                        ? {
                                            ...previous,
                                            remaining: previous.total,
                                            running: true,
                                            done: false,
                                            endsAt: Date.now() + previous.total * 1000,
                                          }
                                        : previous,
                                    );
                                }}
                              >
                                <RotateCcw size={14} />
                                {timer.done ? 'Clear' : 'Restart'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="timer-chip"
                            onClick={() => startTimer(index, step.timerSeconds ?? 0, step.timerLabel ?? 'Step timer')}
                          >
                            <Timer size={15} aria-hidden="true" />
                            Start timer · {step.timerLabel ?? formatTimer(step.timerSeconds)}
                          </button>
                        )}
                      </>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <SafetyNote className="safety-note--in-sheet">
        Always check labels before cooking, even when a recipe passes your filters. Brands, substitutes, and shared
        facilities can change. {allergens.length > 0 ? 'This recipe contains the allergens listed above.' : ''}
      </SafetyNote>
    </Sheet>
  );
}
