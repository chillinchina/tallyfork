import { useEffect, useMemo, useState } from 'react';
import { Clock, Heart, Search, Tag, X } from 'lucide-react';
import type { MealType, PlanEvaluation, Recipe, Settings } from '../../shared/types';
import { MEAL_TYPE_LABELS, MEAL_TYPE_ORDER, RECIPE_PICTURES } from '../../shared/types';
import { CLASSIC_RECIPES_COUNT, GENERATED_RECIPES_COUNT, RECIPES, RECIPE_BY_ID } from '../../shared/recipes';
import { recipeAllowed } from '../../shared/planner';
import { formatMinutes, money, pluralize, skillLabel, trimNum } from '../lib/format';
import { Badge, EmptyState, RecipePhoto, SafetyNote, cx } from '../components/Ui';

type ViewMode = 'plan' | 'all' | 'favorites';

/** Cards drawn per page. The full box holds more than 20,000 recipes, so the grid pages in batches. */
const PAGE_SIZE = 24;

// Search text is built once per recipe and reused while the user types.
const searchIndex = new Map<string, string>();
function searchText(recipe: Recipe): string {
  let text = searchIndex.get(recipe.id);
  if (text === undefined) {
    text = `${recipe.name} ${recipe.description} ${recipe.cuisines.join(' ')} ${recipe.ingredients
      .map((item) => item.ingredientId.replace(/_/g, ' '))
      .join(' ')}`.toLowerCase();
    searchIndex.set(recipe.id, text);
  }
  return text;
}

export function RecipesTab({
  evaluation,
  settings,
  favorites,
  onOpenRecipe,
  onToggleFavorite,
  costForRecipe,
  dealIdsForRecipe,
}: {
  evaluation: PlanEvaluation;
  settings: Settings;
  favorites: string[];
  onOpenRecipe: (recipeId: string) => void;
  onToggleFavorite: (recipeId: string) => void;
  costForRecipe: (recipeId: string) => number;
  dealIdsForRecipe: (recipeId: string) => string[];
}) {
  const [view, setView] = useState<ViewMode>('plan');
  const [mealFilter, setMealFilter] = useState<'all' | MealType>('all');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const plannedIds = useMemo(
    () => new Set(evaluation.batches.map((batch) => batch.recipeId)),
    [evaluation.batches],
  );
  const batchByRecipe = useMemo(
    () => Object.fromEntries(evaluation.batches.map((batch) => [batch.recipeId, batch])),
    [evaluation.batches],
  );

  const allowedRecipes = useMemo(() => RECIPES.filter((recipe) => recipeAllowed(recipe, settings)), [settings]);
  const allowedIds = useMemo(() => new Set(allowedRecipes.map((recipe) => recipe.id)), [allowedRecipes]);
  const allowedFavorites = useMemo(
    () => favorites.filter((id) => allowedIds.has(id)),
    [favorites, allowedIds],
  );

  useEffect(() => {
    if (view === 'plan' && evaluation.batches.length === 0) setView('all');
  }, [view, evaluation.batches.length]);

  // New page for every new list, filter, or search.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [view, mealFilter, query, settings]);

  const tokens = useMemo(() => query.trim().toLowerCase().split(/\s+/).filter(Boolean), [query]);

  const pool = useMemo(() => {
    if (view === 'plan') {
      return evaluation.batches
        .map((batch) => RECIPE_BY_ID[batch.recipeId])
        .filter((recipe): recipe is Recipe => Boolean(recipe));
    }
    if (view === 'favorites') {
      return allowedRecipes.filter((recipe) => allowedFavorites.includes(recipe.id));
    }
    // Sort once per settings change and favorites change, not on every keystroke.
    const favoriteSet = new Set(allowedFavorites);
    return [...allowedRecipes].sort((a, b) => {
      const aFav = favoriteSet.has(a.id) ? 0 : 1;
      const bFav = favoriteSet.has(b.id) ? 0 : 1;
      if (aFav !== bFav) return aFav - bFav;
      return a.name.localeCompare(b.name);
    });
  }, [view, evaluation.batches, allowedRecipes, allowedFavorites]);

  const mealCounts = useMemo(() => {
    const counts: Record<MealType, number> = { breakfast: 0, lunch: 0, dinner: 0, snack: 0 };
    for (const recipe of pool) counts[recipe.mealType] += 1;
    return counts;
  }, [pool]);

  const filtered = useMemo(() => {
    return pool.filter((recipe) => {
      if (mealFilter !== 'all' && recipe.mealType !== mealFilter) return false;
      if (!tokens.length) return true;
      const haystack = searchText(recipe);
      return tokens.every((token) => haystack.includes(token));
    });
  }, [pool, mealFilter, tokens]);

  const visible = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  const hiddenFavorites = favorites.length - allowedFavorites.length;
  const hasFilters = mealFilter !== 'all' || Boolean(query.trim());

  const clearFilters = () => {
    setMealFilter('all');
    setQuery('');
  };

  const emptyTitle =
    view === 'favorites'
      ? 'No favorite recipes fit here'
      : view === 'plan'
        ? 'No recipes in this plan yet'
        : hasFilters
          ? 'No recipes match'
          : 'No recipes fit these filters';

  return (
    <div className="tab recipes-tab">
      <div className="tab-head">
        <div>
          <div className="eyebrow">Recipe box</div>
          <h1>Recipes that fit your kitchen</h1>
          <p className="tab-sub">
            {allowedRecipes.length} of {RECIPES.length} recipes use only your selected appliances, fit your time, and
            avoid your listed allergens. The box holds {CLASSIC_RECIPES_COUNT} classics and {GENERATED_RECIPES_COUNT}{' '}
            original recipes written for Tallyfork, each with a photo and full step-by-step instructions.
          </p>
        </div>
      </div>

      <div className="library-controls">
        <div className="search-box">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search recipes or ingredients…"
            aria-label="Search recipes"
            autoComplete="off"
            maxLength={60}
          />
          {query ? (
            <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear recipe search">
              <X size={16} />
            </button>
          ) : null}
        </div>

        <div className="view-tabs" role="group" aria-label="Recipe list">
          <button
            type="button"
            className={cx('view-tab', view === 'plan' && 'is-active')}
            aria-pressed={view === 'plan'}
            onClick={() => setView('plan')}
          >
            In this plan
            <span>{evaluation.batches.length}</span>
          </button>
          <button
            type="button"
            className={cx('view-tab', view === 'all' && 'is-active')}
            aria-pressed={view === 'all'}
            onClick={() => setView('all')}
          >
            All that fit
            <span>{allowedRecipes.length}</span>
          </button>
          <button
            type="button"
            className={cx('view-tab', view === 'favorites' && 'is-active')}
            aria-pressed={view === 'favorites'}
            onClick={() => setView('favorites')}
          >
            <Heart size={14} fill={view === 'favorites' ? 'currentColor' : 'none'} aria-hidden="true" />
            Favorites
            <span>{allowedFavorites.length}</span>
          </button>
        </div>

        <div className="chip-scroll" role="group" aria-label="Filter recipes by meal">
          <button
            type="button"
            className={cx('filter-chip filter-chip--plain', mealFilter === 'all' && 'is-active')}
            aria-pressed={mealFilter === 'all'}
            onClick={() => setMealFilter('all')}
          >
            All meals
            <span className="chip-count">{pool.length}</span>
          </button>
          {MEAL_TYPE_ORDER.map((mealType) => (
            <button
              key={mealType}
              type="button"
              className={cx('filter-chip filter-chip--plain', mealFilter === mealType && 'is-active')}
              aria-pressed={mealFilter === mealType}
              onClick={() => setMealFilter(mealType)}
              disabled={mealCounts[mealType] === 0}
            >
              {MEAL_TYPE_LABELS[mealType]}
              <span className="chip-count">{mealCounts[mealType]}</span>
            </button>
          ))}
        </div>
      </div>

      <SafetyNote className="safety-note--slim">
        These recipes pass your filters: no listed allergens, only your appliances, and within your limits. Always check
        labels before you cook.
      </SafetyNote>

      {view === 'favorites' && hiddenFavorites > 0 ? (
        <p className="deals-note">
          {hiddenFavorites} saved {hiddenFavorites === 1 ? 'recipe is' : 'recipes are'} hidden because they no longer fit
          your current filters.
        </p>
      ) : null}

      {filtered.length > 0 ? (
        <p className="library-count" role="status">
          Showing {visible.length} of {filtered.length} {pluralize(filtered.length, 'recipe')}
          {view === 'all' && filtered.length < RECIPES.length ? ` from all ${RECIPES.length} in the box` : ''}
        </p>
      ) : null}

      {filtered.length === 0 ? (
        <EmptyState
          icon={view === 'favorites' ? <Heart size={24} /> : <Search size={24} />}
          title={emptyTitle}
          action={
            hasFilters ? (
              <button type="button" className="btn btn--ghost" onClick={clearFilters}>
                Clear filters
              </button>
            ) : view === 'favorites' ? (
              <button type="button" className="btn btn--ghost" onClick={() => setView('all')}>
                Browse all that fit
              </button>
            ) : undefined
          }
        >
          {view === 'favorites'
            ? allowedFavorites.length === 0
              ? 'Tap the heart on any recipe to save it here. Saved recipes that break your filters stay hidden.'
              : 'Try another meal type or clear the search.'
            : view === 'plan'
              ? 'No meals are planned yet. Open Settings to loosen a filter, then regenerate the plan.'
              : 'Try another meal type, clear the search, or loosen a filter in Settings.'}
        </EmptyState>
      ) : (
        <>
        <div className="recipe-grid">
          {visible.map((recipe) => {
            const batch = batchByRecipe[recipe.id];
            const isFavorite = favorites.includes(recipe.id);
            const inPlan = plannedIds.has(recipe.id);
            const dealCount = dealIdsForRecipe(recipe.id).length;
            const cost = batch ? batch.costPerServing : costForRecipe(recipe.id);
            return (
              <article key={recipe.id} className={cx('recipe-card', inPlan && 'is-in-plan')}>
                <button
                  type="button"
                  className="fav-btn"
                  onClick={() => onToggleFavorite(recipe.id)}
                  aria-label={isFavorite ? `Remove ${recipe.name} from favorites` : `Save ${recipe.name} to favorites`}
                  aria-pressed={isFavorite}
                >
                  <Heart size={17} fill={isFavorite ? 'currentColor' : 'none'} />
                </button>
                <button type="button" className="recipe-card-main" onClick={() => onOpenRecipe(recipe.id)}>
                  <RecipePhoto recipe={recipe} size="card" />
                  <div className="recipe-card-top">
                    <div className="recipe-card-badges">
                      {inPlan ? <Badge tone="ink">In plan{batch && batch.batches > 1 ? ` · ${batch.batches}×` : ''}</Badge> : null}
                    </div>
                  </div>
                  <div className="recipe-card-copy">
                    <div className="recipe-card-kicker">
                      <span>{MEAL_TYPE_LABELS[recipe.mealType]}</span>
                      {recipe.cuisines.length ? <span>· {recipe.cuisines[0]}</span> : null}
                    </div>
                    <h3>{recipe.name}</h3>
                    <p>{recipe.description}</p>
                  </div>
                  <div className="recipe-card-tags">
                    {dealCount > 0 ? (
                      <Badge tone="green">
                        <Tag size={11} aria-hidden="true" />
                        {dealCount} on sale
                      </Badge>
                    ) : null}
                    {recipe.leftoverFriendly ? <Badge tone="violet">Leftover-friendly</Badge> : null}
                    <Badge tone="neutral">{skillLabel(recipe.skill)}</Badge>
                  </div>
                  <div className="recipe-card-foot">
                    <span className="recipe-card-meta">
                      <Clock size={13} aria-hidden="true" />
                      {formatMinutes(recipe.totalMin)}
                      <span aria-hidden="true">·</span>
                      {money(cost)}/serving
                    </span>
                    {batch && Math.abs(batch.totalServings - recipe.baseServings) > 0.001 ? (
                      <span className="recipe-card-batch">
                        {trimNum(batch.totalServings)} {pluralize(batch.totalServings, 'serving')} planned
                      </span>
                    ) : (
                      <span className="recipe-card-open">View recipe</span>
                    )}
                  </div>
                </button>
              </article>
            );
          })}
        </div>
        {filtered.length > visible.length ? (
          <div className="show-more">
            <button
              type="button"
              className="btn btn--ink"
              onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            >
              Show {Math.min(PAGE_SIZE, filtered.length - visible.length)} more recipes
            </button>
            <span>
              {filtered.length - visible.length} more {pluralize(filtered.length - visible.length, 'recipe')} match your filters
            </span>
          </div>
        ) : null}
        </>
      )}

      <p className="footnote">
        Cost per serving uses the current public prices and labelled estimates from your plan. The grocery
        list prices full packages separately. Recipes that are not in the plan show a stand-alone estimate.
        Every dish style has its own dedicated original photo, and {RECIPE_PICTURES.length} photos cover the
        recipe box, so each recipe shows a photo that matches its dish.
      </p>
    </div>
  );
}
