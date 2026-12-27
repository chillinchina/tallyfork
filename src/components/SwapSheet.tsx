import { ArrowRight, Clock, Repeat2, Tag } from 'lucide-react';
import type { SlotView, SwapCandidate } from '../../shared/types';
import { MEAL_TYPE_LABELS } from '../../shared/types';
import { formatMinutes, money } from '../lib/format';
import { Badge, EmptyState, RecipeGlyph, Sheet, cx } from './Ui';

function totalDelta(currentTotal: number, projectedTotal?: number): string | null {
  if (projectedTotal === undefined) return null;
  const delta = Math.round((projectedTotal - currentTotal) * 100) / 100;
  if (Math.abs(delta) < 0.01) return 'List total unchanged';
  return `List total ${delta > 0 ? '+' : '−'}${money(Math.abs(delta))}`;
}

export function SwapSheet({
  open,
  onClose,
  slot,
  candidates,
  currentTotal,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  slot: SlotView | null;
  candidates: SwapCandidate[];
  currentTotal: number;
  onPick: (recipeId: string) => void;
}) {
  if (!slot) return null;
  const coversLeftover = Boolean(slot.slot.coversLeftoverSlotId && slot.slot.kind === 'cook');
  const isLeftover = slot.slot.kind === 'leftover';

  return (
    <Sheet
      open={open}
      onClose={onClose}
      eyebrow={`${MEAL_TYPE_LABELS[slot.slot.mealType]} · Day ${slot.slot.day + 1}`}
      title="Swap this meal"
      size="md"
      footer={
        <button type="button" className="btn btn--ghost btn--block" onClick={onClose}>
          Keep current meal
        </button>
      }
    >
      <div className="swap-current">
        {slot.recipe ? <RecipeGlyph recipe={slot.recipe} size="sm" /> : null}
        <div>
          <div className="eyebrow">Now</div>
          <strong>{isLeftover ? `Leftovers · ${slot.recipe?.name ?? 'Planned meal'}` : slot.recipe?.name ?? 'Empty slot'}</strong>
        </div>
      </div>

      {isLeftover ? (
        <p className="swap-note">
          This meal is a planned leftover. Picking a recipe replaces the leftover with a cooked meal.
        </p>
      ) : null}
      {coversLeftover ? (
        <p className="swap-note">
          This meal makes planned leftovers. Picking a recipe that is not leftover-friendly adds a cooked lunch.
        </p>
      ) : null}

      {candidates.length === 0 ? (
        <EmptyState title="No other recipes fit">
          Try more appliances, more cooking time, or fewer filters in Settings. Every option here follows your
          allergens, diet, dislikes, appliances, and time limit.
        </EmptyState>
      ) : (
        <div className="swap-list">
          {candidates.map((candidate) => {
            const delta = totalDelta(currentTotal, candidate.projectedTotal);
            return (
              <button
                key={candidate.recipe.id}
                type="button"
                className="swap-option"
                onClick={() => onPick(candidate.recipe.id)}
              >
                <RecipeGlyph recipe={candidate.recipe} size="md" />
                <span className="swap-info">
                  <span className="swap-name">{candidate.recipe.name}</span>
                  <span className="swap-desc">{candidate.recipe.description}</span>
                  <span className="swap-meta">
                    <span className="meta-item">
                      <Clock size={13} aria-hidden="true" />
                      {formatMinutes(candidate.timeMin)}
                    </span>
                    <span className="meta-item">{money(candidate.costPerServing)}/serving</span>
                    {candidate.dealIngredientIds.length > 0 ? (
                      <Badge tone="green">
                        <Tag size={11} aria-hidden="true" />
                        {candidate.dealIngredientIds.length} on sale
                      </Badge>
                    ) : null}
                    {coversLeftover && candidate.recipe.leftoverFriendly ? (
                      <Badge tone="violet">
                        <Repeat2 size={11} aria-hidden="true" />
                        Keeps leftovers
                      </Badge>
                    ) : null}
                  </span>
                  {candidate.extraMeals > 0 ? (
                    <span className="swap-extra">
                      <Repeat2 size={12} aria-hidden="true" />
                      Adds {candidate.extraMeals} cooked lunch because the leftover link breaks
                    </span>
                  ) : null}
                  {delta ? <span className={cx('swap-total', delta.startsWith('List total +') && 'is-up')}>{delta}</span> : null}
                </span>
                <ArrowRight size={17} className="swap-arrow" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}
