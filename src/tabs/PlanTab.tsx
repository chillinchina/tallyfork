import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  ChefHat,
  Clock,
  PiggyBank,
  RefreshCw,
  Repeat2,
  Share2,
  Sparkles,
  Tag,
  Zap,
} from 'lucide-react';
import type { NearbyResponse, PlanEvaluation, Settings, SlotView, SourcesStatus } from '../../shared/types';
import { APPETITE_LABELS, MEAL_TYPE_LABELS } from '../../shared/types';
import { buildLocalChefNote } from '../../shared/planner';
import { getAiNote } from '../lib/api';
import { buildAiSummary } from '../lib/share';
import { clamp, formatMinutes, money, pluralize } from '../lib/format';
import { Badge, DataBadge, RecipeGlyph, Spinner, cx } from '../components/Ui';

type AiState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; text: string }
  | { status: 'error'; message: string };

function dayTitle(dayIndex: number, now: Date): { lead: string; full: string } {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayIndex);
  const weekday = date.toLocaleDateString('en-US', { weekday: 'long' });
  const shortDate = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const lead = dayIndex === 0 ? 'Today' : dayIndex === 1 ? 'Tomorrow' : weekday;
  return {
    lead,
    full: lead === weekday ? `${weekday} · ${shortDate}` : `${lead} · ${weekday}, ${shortDate}`,
  };
}

export function PlanTab({
  evaluation,
  settings,
  zipInfo,
  now,
  status,
  busyAction,
  onOpenSwap,
  onOpenRecipe,
  onMakeCheaper,
  onMakeFaster,
  onRegenerate,
  onMakeNewPlan,
  onOpenShare,
  onGoToGrocery,
  onGoToRecipes,
  onOpenSources,
}: {
  evaluation: PlanEvaluation;
  settings: Settings;
  zipInfo: NearbyResponse;
  now: Date;
  status: SourcesStatus | null;
  busyAction: 'cheaper' | 'faster' | null;
  onOpenSwap: (slotId: string) => void;
  onOpenRecipe: (recipeId: string) => void;
  onMakeCheaper: () => void;
  onMakeFaster: () => void;
  onRegenerate: () => void;
  onMakeNewPlan: () => void;
  onOpenShare: () => void;
  onGoToGrocery: () => void;
  onGoToRecipes: () => void;
  onOpenSources: () => void;
}) {
  const [ai, setAi] = useState<AiState>({ status: 'idle' });
  const aiRequestRef = useRef<AbortController | null>(null);
  const planKey = useMemo(
    () =>
      `${evaluation.total.toFixed(2)}|${evaluation.slots
        .map((view) => `${view.slot.id}:${view.slot.kind}:${view.slot.recipeId ?? ''}`)
        .join(',')}|${settings.people}:${settings.days}:${settings.mealsPerDay}:${settings.appetite}`,
    [evaluation, settings.people, settings.days, settings.mealsPerDay, settings.appetite],
  );

  useEffect(() => {
    setAi({ status: 'idle' });
    aiRequestRef.current?.abort();
  }, [planKey]);

  useEffect(() => {
    return () => aiRequestRef.current?.abort();
  }, []);

  const requestAi = async () => {
    aiRequestRef.current?.abort();
    const controller = new AbortController();
    aiRequestRef.current = controller;
    setAi({ status: 'loading' });
    try {
      const response = await getAiNote(buildAiSummary(evaluation, settings), controller.signal);
      if (controller.signal.aborted) return;
      if (response.note) setAi({ status: 'done', text: response.note });
      else setAi({ status: 'error', message: response.message ?? 'The AI note is not available right now.' });
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      setAi({
        status: 'error',
        message: error instanceof Error ? error.message : 'Could not write the AI note. Try again.',
      });
    }
  };

  const { budget } = evaluation;
  const budgetPct = budget.budget > 0 ? clamp((evaluation.total / budget.budget) * 100, 0, 100) : evaluation.total > 0 ? 100 : 0;
  const over = budget.over;
  const unpriced = !budget.priced;
  const blockingIssues = evaluation.issues.filter((issue) => issue.code !== 'over_budget');
  const uniqueIssueMessages = Array.from(new Set(blockingIssues.map((issue) => issue.message)));
  const storeNames = evaluation.grocery.map((group) => group.storeId);
  const aiAvailable = Boolean(status?.aiConfigured);
  const localNote = useMemo(() => buildLocalChefNote(evaluation), [evaluation]);

  const renderMeal = (view: SlotView) => {
    const recipe = view.recipe;
    if (!recipe) {
      return (
        <li key={view.slot.id} className="meal-row meal-row--empty">
          <span className="meal-empty-icon" aria-hidden="true">
            <AlertCircle size={19} />
          </span>
          <div className="meal-main meal-main--static">
            <span className="meal-meta">
              <span className={`meal-type meal-type--${view.slot.mealType}`}>{MEAL_TYPE_LABELS[view.slot.mealType]}</span>
            </span>
            <span className="meal-name">No recipe fits this meal</span>
            <span className="meal-sub">Loosen a filter in Settings, or pick a meal here.</span>
          </div>
          <button
            type="button"
            className="btn btn--small btn--ghost meal-swap"
            onClick={() => onOpenSwap(view.slot.id)}
            aria-label={`Choose a meal for ${MEAL_TYPE_LABELS[view.slot.mealType]} on day ${view.slot.day + 1}`}
          >
            <ArrowLeftRight size={15} aria-hidden="true" />
            <span>Pick</span>
          </button>
        </li>
      );
    }
    return (
      <li
        key={view.slot.id}
        className={cx('meal-row', view.isLeftover && 'is-leftover', !view.isLeftover && view.dealIngredientIds.length > 0 && 'has-deals')}
      >
        <RecipeGlyph recipe={recipe} size="sm" />
        <button
          type="button"
          className="meal-main"
          onClick={() => onOpenRecipe(recipe.id)}
          aria-label={`Open recipe for ${recipe.name}`}
        >
          <span className="meal-meta">
            <span className={`meal-type meal-type--${view.slot.mealType}`}>{MEAL_TYPE_LABELS[view.slot.mealType]}</span>
            {view.isLeftover ? (
              <Badge tone="violet">
                <Repeat2 size={11} aria-hidden="true" />
                Leftovers{view.leftoverSourceName ? ` of ${view.leftoverSourceName}` : ''}
              </Badge>
            ) : null}
            {!view.isLeftover && view.leftoverTargetName ? (
              <Badge tone="violet">
                <Repeat2 size={11} aria-hidden="true" />
                Makes leftovers
              </Badge>
            ) : null}
            {!view.isLeftover && view.dealIngredientIds.length > 0 ? (
              <Badge tone="green">
                <Tag size={11} aria-hidden="true" />
                {view.dealIngredientIds.length} on sale
              </Badge>
            ) : null}
          </span>
          <span className="meal-name">{recipe.name}</span>
          <span className="meal-sub">
            <Clock size={12} aria-hidden="true" />
            {formatMinutes(view.timeMin)}
            <span aria-hidden="true">·</span>
            <span>
              {view.isLeftover
                ? 'no extra cost'
                : `${money(view.estCost)} est. cost`}
            </span>
          </span>
        </button>
        <button
          type="button"
          className="btn btn--small btn--ghost meal-swap"
          onClick={() => onOpenSwap(view.slot.id)}
          aria-label={`Swap ${recipe.name} on day ${view.slot.day + 1}`}
        >
          <ArrowLeftRight size={15} aria-hidden="true" />
          <span>Swap</span>
        </button>
      </li>
    );
  };

  return (
    <div className="tab plan-tab">
      <section className="plan-hero">
        <div className="plan-hero-head">
          <div>
            <div className="eyebrow eyebrow--light">
              Your {settings.days}-day plan · ZIP {zipInfo.zip}
            </div>
            <h1>
              {settings.people} {pluralize(settings.people, 'person', 'people')}, {settings.days}{' '}
              {pluralize(settings.days, 'day')} of meals.
            </h1>
            <p className="plan-hero-sub">
              {settings.mealsPerDay} {pluralize(settings.mealsPerDay, 'meal')} a day · {APPETITE_LABELS[settings.appetite]} portions ·{' '}
              {storeNames.length} {pluralize(storeNames.length, 'store')} ·{' '}
              {settings.reuseLeftovers ? 'leftovers reused' : 'no leftover reuse'}
            </p>
          </div>
          <DataBadge mode={evaluation.dataMode} />
        </div>

        <div className={cx('budget-callout', (over || unpriced) && 'budget-callout--over')}>
          {unpriced ? (
            <>
              <span className="budget-pill budget-pill--over">
                <AlertTriangle size={14} aria-hidden="true" />
                Could not price list
              </span>
              <strong>No store option carries every item</strong>
              <p>
                Add a nearby store or change your store picks in Settings. This list is not counted as within budget
                until a store can price every item.
              </p>
            </>
          ) : over ? (
            <>
              <span className="budget-pill budget-pill--over">
                <AlertTriangle size={14} aria-hidden="true" />
                Over budget
              </span>
              <strong>
                {money(budget.shortfall)} over your {money(budget.budget)} {settings.budgetPeriod === 'week' ? 'weekly' : 'trip'} budget
              </strong>
              <p>
                These settings cannot reach your budget at your stores. This is the closest option we found. Raise the
                budget, add a nearby store, or try “Make it cheaper”.
              </p>
            </>
          ) : (
            <>
              <span className="budget-pill">
                <CheckCircle2 size={14} aria-hidden="true" />
                Within budget
              </span>
              <strong>
                {money(Math.max(0, budget.difference))} left from your {money(budget.budget)}{' '}
                {settings.budgetPeriod === 'week' ? 'weekly' : 'per-trip'} budget
              </strong>
            </>
          )}
        </div>

        <div
          className="budget-bar"
          role="progressbar"
          aria-label="Budget used by the priced grocery total"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={unpriced ? 0 : Math.round(budgetPct)}
        >
          <span className={cx((over || unpriced) && 'is-over')} style={{ width: `${unpriced ? 0 : budgetPct}%` }} />
        </div>
        <div className="budget-bar-labels">
          <span>Priced list {unpriced ? 'not priced' : money(evaluation.total)}</span>
          <span>Budget {money(budget.budget)}</span>
        </div>

        <div className="hero-stats">
          <div>
            <span>Grocery total</span>
            <strong>{unpriced ? '—' : money(evaluation.total)}</strong>
            <small>{unpriced ? 'not priced' : 'full packages'}</small>
          </div>
          <div>
            <span>Real-price items</span>
            <strong>{unpriced ? '—' : `${evaluation.priceBasis.realItems} of ${evaluation.priceBasis.totalItems}`}</strong>
            <small>
              {unpriced
                ? 'no store option'
                : evaluation.priceBasis.estimateItems === 0
                  ? 'no estimates needed'
                  : `${evaluation.priceBasis.estimateItems} estimated (${money(evaluation.priceBasis.estimateCost)})`}
            </small>
          </div>
          <div>
            <span>Leftovers reused</span>
            <strong>{evaluation.leftoverCount}</strong>
            <small>{evaluation.cookedMeals} cooked meals</small>
          </div>
          <div>
            <span>Cook time</span>
            <strong>{formatMinutes(evaluation.totalTimeMin)}</strong>
            <small>{formatMinutes(evaluation.activeTimeMin)} hands-on</small>
          </div>
        </div>
      </section>

      <div className="plan-actions" role="group" aria-label="Plan actions">
        <button type="button" className="btn btn--butter" onClick={onMakeCheaper} disabled={Boolean(busyAction)}>
          {busyAction === 'cheaper' ? <Spinner /> : <PiggyBank size={17} aria-hidden="true" />}
          {busyAction === 'cheaper' ? 'Finding lower prices…' : 'Make it cheaper'}
        </button>
        <button type="button" className="btn btn--butter" onClick={onMakeFaster} disabled={Boolean(busyAction)}>
          {busyAction === 'faster' ? <Spinner /> : <Zap size={17} aria-hidden="true" />}
          {busyAction === 'faster' ? 'Shortening cook times…' : 'Make it faster'}
        </button>
        <button type="button" className="btn btn--primary" onClick={onMakeNewPlan} disabled={Boolean(busyAction)}>
          <Sparkles size={17} aria-hidden="true" />
          Make new plan
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={onRegenerate}
          disabled={Boolean(busyAction)}
          title="Instant shuffle with your current settings"
        >
          <RefreshCw size={16} aria-hidden="true" />
          Shuffle meals
        </button>
        <button type="button" className="btn btn--ghost" onClick={onOpenShare}>
          <Share2 size={16} aria-hidden="true" />
          Share list
        </button>
      </div>

      {uniqueIssueMessages.length > 0 ? (
        <div className="inline-alert inline-alert--warn" role="status">
          <AlertTriangle size={17} aria-hidden="true" />
          <div>
            <strong>Some meals need a change</strong>
            <ul>
              {uniqueIssueMessages.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      <section className="chef-card" aria-labelledby="chef-note-title">
        <div className="chef-head">
          <span className="chef-icon" aria-hidden="true">
            <ChefHat size={20} />
          </span>
          <div>
            <div className="eyebrow">Chef&apos;s note</div>
            <h2 id="chef-note-title">How this plan comes together</h2>
          </div>
        </div>
        <p className="chef-note">{localNote}</p>
        {ai.status === 'done' ? (
          <div className="chef-ai">
            <div className="eyebrow">
              <Sparkles size={12} aria-hidden="true" /> AI-written note · {status?.aiChefName ?? 'Baseten'}
            </div>
            <p>{ai.text}</p>
            <span className="chef-ai-meta">AI rewording of the plan facts. The price sources and estimates stay the same.</span>
          </div>
        ) : null}
        {ai.status === 'error' ? (
          <p className="chef-ai-error" role="alert">
            {ai.message}{' '}
            <button type="button" className="inline-link link-btn" onClick={requestAi}>
              Try again
            </button>
          </p>
        ) : null}
        {aiAvailable ? (
          ai.status !== 'done' ? (
            <button
              type="button"
              className="btn btn--small btn--ghost chef-ai-btn"
              onClick={requestAi}
              disabled={ai.status === 'loading'}
            >
              {ai.status === 'loading' ? <Spinner /> : <Sparkles size={15} aria-hidden="true" />}
              {ai.status === 'loading' ? 'Writing a note…' : 'Add an AI chef’s note'}
            </button>
          ) : null
        ) : (
          <p className="chef-ai-meta">
            Built-in planner note. An optional AI-written note turns on when the server has a Baseten key.{' '}
            <button type="button" className="inline-link link-btn" onClick={onOpenSources}>
              Data &amp; sources
            </button>
          </p>
        )}
      </section>

      <div className="section-head">
        <div>
          <div className="eyebrow">Day by day</div>
          <h2>Your meal plan</h2>
        </div>
        <div className="section-head-meta">
          <span>{evaluation.mealCount} {pluralize(evaluation.mealCount, 'meal')}</span>
          <span aria-hidden="true">·</span>
          <span>{evaluation.cookedMeals} cooked</span>
          <span aria-hidden="true">·</span>
          <span>{evaluation.leftoverCount} leftovers</span>
        </div>
      </div>

      {evaluation.days.length === 0 ? (
        <div className="inline-alert inline-alert--warn" role="status">
          <AlertCircle size={17} aria-hidden="true" />
          <span>No days are in this plan. Set at least one day in Settings.</span>
        </div>
      ) : (
        <div className="day-list">
          {evaluation.days.map((day) => {
            const title = dayTitle(day.day, now);
            return (
              <article key={day.day} className="day-card">
                <header className="day-head">
                  <div className="day-badge" aria-hidden="true">
                    <span>Day</span>
                    <strong>{day.day + 1}</strong>
                  </div>
                  <div className="day-head-copy">
                    <h3>{title.full}</h3>
                    <p>
                      {day.slots.length} {pluralize(day.slots.length, 'meal')} · {money(day.cost)} estimated
                    </p>
                  </div>
                  <span className="day-time">
                    <Clock size={13} aria-hidden="true" />
                    {formatMinutes(day.timeMin)}
                  </span>
                </header>
                <ul className="meal-list">{day.slots.map(renderMeal)}</ul>
              </article>
            );
          })}
        </div>
      )}

      <div className="plan-foot-card">
        <div>
          <strong>Next step</strong>
          <p>Check the recipes, then take the priced list to the store.</p>
        </div>
        <div className="plan-foot-actions">
          <button type="button" className="btn btn--ghost" onClick={onGoToRecipes}>
            Review recipes
          </button>
          <button type="button" className="btn btn--ink" onClick={onGoToGrocery}>
            Open grocery list
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
