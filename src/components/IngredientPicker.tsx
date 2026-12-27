import { useMemo, useState, type KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';
import type { Ingredient } from '../../shared/types';
import { INGREDIENTS, INGREDIENT_BY_ID } from '../../shared/catalog';

/** Search-and-pick control for catalog ingredients (dislikes, pantry items at home). */
export function IngredientPicker({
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
