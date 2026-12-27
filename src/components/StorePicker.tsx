import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Info, MapPin, Search, Store as StoreIcon } from 'lucide-react';
import type { NearbyResponse, SourceTier } from '../../shared/types';
import { getStore } from '../../shared/stores';
import { getNearby } from '../lib/api';
import { formatCheckedAt } from '../lib/format';
import { Badge, EmptyState, Sheet, Spinner, StoreTile, cx } from './Ui';

function formatDistance(miles: number): string {
  if (!Number.isFinite(miles) || miles <= 0) return 'Nearby';
  return `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} mi`;
}

function tierInfo(tier: SourceTier, live: boolean | undefined): { tone: 'green' | 'amber' | 'neutral'; label: string } {
  if (live) return { tone: 'green', label: 'Live API · official' };
  if (tier === 'official-api') return { tone: 'green', label: 'Official API' };
  if (tier === 'approval') return { tone: 'amber', label: 'Approval-only feed' };
  return { tone: 'neutral', label: 'No public feed found' };
}

export function StorePicker({
  open,
  onClose,
  zipInfo,
  selected,
  onChange,
  onNearbyUpdate,
}: {
  open: boolean;
  onClose: () => void;
  zipInfo: NearbyResponse;
  selected: string[];
  onChange: (next: string[]) => void;
  onNearbyUpdate: (info: NearbyResponse) => void;
}) {
  const [zipInput, setZipInput] = useState(zipInfo.zip);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<NearbyResponse | null>(null);

  useEffect(() => {
    if (open) {
      setZipInput(zipInfo.zip);
      setFresh(null);
      setError(null);
      setLoading(false);
    }
  }, [open, zipInfo.zip]);

  const view = fresh ?? zipInfo;
  const viewIds = useMemo(() => view.stores.map((entry) => entry.storeId), [view]);
  const selectedNearby = selected.filter((id) => viewIds.includes(id));
  const allSelected = viewIds.length > 0 && selectedNearby.length === viewIds.length;

  const toggle = (storeId: string) => {
    if (selected.includes(storeId)) {
      if (selected.length <= 1) return;
      onChange(selected.filter((id) => id !== storeId));
    } else {
      onChange([...selected, storeId]);
    }
  };

  const selectMany = (ids: string[]) => {
    if (!ids.length) return;
    onChange(ids);
  };

  const handleLookup = async (event: FormEvent) => {
    event.preventDefault();
    const zip = zipInput.trim();
    if (!/^\d{5}$/.test(zip)) {
      setError('Enter a 5-digit ZIP code, for example 78701.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const info = await getNearby(zip);
      setFresh(info);
      if (info.stores.length > 0) onNearbyUpdate(info);
      const nearbyIds = new Set(info.stores.map((store) => store.storeId));
      const kept = selected.filter((id) => nearbyIds.has(id));
      const next = kept.length ? kept : info.stores.slice(0, 5).map((store) => store.storeId);
      if (next.length) onChange(next);
      if (!info.stores.length) {
        setError('No stores from our list were found near this ZIP. Try another ZIP code.');
      }
    } catch (lookupError) {
      setError(
        lookupError instanceof Error
          ? lookupError.message
          : 'Could not look up this ZIP code. Check it and try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Stores near you"
      eyebrow="ZIP lookup + fixed store list"
      size="lg"
      footer={
        <div className="store-picker-foot">
          <span className="store-picker-count">
            <strong>{selected.length}</strong> {selected.length === 1 ? 'store' : 'stores'} selected
          </span>
          <button type="button" className="btn btn--primary" onClick={onClose} disabled={selected.length === 0}>
            {selected.length === 0 ? 'Select a store' : 'Use these stores'}
          </button>
        </div>
      }
    >
      <form className="zip-form" onSubmit={handleLookup}>
        <label htmlFor="zip-lookup" className="field-label">
          ZIP code
        </label>
        <div className="zip-row">
          <div className="zip-input-wrap">
            <MapPin size={18} aria-hidden="true" />
            <input
              id="zip-lookup"
              value={zipInput}
              onChange={(event) => {
                setZipInput(event.target.value.replace(/[^\d]/g, '').slice(0, 5));
                if (error) setError(null);
              }}
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder="78701"
              maxLength={5}
              aria-describedby="zip-help"
            />
          </div>
          <button type="submit" className="btn btn--ink" disabled={loading}>
            {loading ? <Spinner /> : <Search size={16} />}
            {loading ? 'Searching…' : 'Find stores'}
          </button>
        </div>
        <p id="zip-help" className="field-help">
          We check nearby branches of the fixed store list with OpenStreetMap. You never type a store name.
        </p>
      </form>

      {error ? (
        <div className="inline-alert inline-alert--error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="nearby-summary">
        <div>
          {view.place ? (
            <strong>
              {view.place}
              {view.state ? `, ${view.state}` : ''} {view.zip}
            </strong>
          ) : (
            <strong>ZIP {view.zip}</strong>
          )}
          <span>
            {view.stores.length ? `${view.stores.length} ${view.stores.length === 1 ? 'store' : 'stores'} nearby` : 'No nearby stores found'}
            {' · '}checked {formatCheckedAt(view.fetchedAt).toLowerCase()}
          </span>
        </div>
        <div className="nearby-actions">
          <button
            type="button"
            className="mini-btn"
            onClick={() => selectMany(view.stores.slice(0, 5).map((store) => store.storeId))}
            disabled={!view.stores.length || (selectedNearby.length === Math.min(5, viewIds.length) && selected.every((id) => viewIds.includes(id)))}
          >
            5 closest
          </button>
          <button
            type="button"
            className="mini-btn"
            onClick={() => selectMany(viewIds)}
            disabled={!viewIds.length || allSelected}
          >
            All nearby
          </button>
        </div>
      </div>

      {view.message || view.source === 'fallback' ? (
        <p className="nearby-note">
          <Info size={14} aria-hidden="true" />
          <span>
            {view.message ?? 'Saved nearby list. Distances are approximate.'}
            {view.source !== 'fallback' ? ' Nearby branches come from OpenStreetMap; distances are straight-line estimates.' : ''}
          </span>
        </p>
      ) : (
        <p className="nearby-note">
          <Info size={14} aria-hidden="true" />
          <span>Nearby branches come from OpenStreetMap; distances are straight-line estimates.</span>
        </p>
      )}

      {view.stores.length === 0 ? (
        <EmptyState
          icon={<StoreIcon size={24} />}
          title="No listed stores near this ZIP"
          action={
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setFresh(null);
                setZipInput(zipInfo.zip);
              }}
            >
              Back to {zipInfo.zip}
            </button>
          }
        >
          We only show branches from the 31-store list. Try another ZIP code, or keep your previous nearby list.
        </EmptyState>
      ) : (
        <div className="store-list" role="group" aria-label="Nearby stores">
          {view.stores.map((entry) => {
            const store = getStore(entry.storeId);
            const isSelected = selected.includes(entry.storeId);
            const live = Boolean(store.liveConnector);
            const tier = tierInfo(store.sourceTier, live);
            const isLastSelected = isSelected && selected.length === 1;
            return (
              <label
                key={entry.storeId}
                className={cx('store-row', isSelected && 'is-selected')}
                title={isLastSelected ? 'Keep at least one store selected.' : undefined}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={isSelected}
                  disabled={isLastSelected}
                  onChange={() => toggle(entry.storeId)}
                />
                <span className="checkbox-box" aria-hidden="true">
                  {isSelected ? <Check size={13} strokeWidth={3} /> : null}
                </span>
                <StoreTile storeId={entry.storeId} size="sm" />
                <span className="store-info">
                  <span className="store-name-line">
                    <strong>{store.name}</strong>
                    <span className="store-distance">{formatDistance(entry.distanceMiles)}</span>
                  </span>
                  <span className="store-meta-line">
                    <Badge tone={tier.tone}>{tier.label}</Badge>
                    {store.membership ? <span className="store-membership">{store.membership}</span> : null}
                  </span>
                  {entry.placeName ? <span className="store-address">{entry.placeName}</span> : null}
                </span>
              </label>
            );
          })}
        </div>
      )}

      <p className="footnote">
        Prices come from public data: BLS averages and Whole Foods/Wegmans shelf medians. Stores without chain data
        share the US baseline, so their totals tie unless a local price is observed. Estimates are marked. No Kroger key
        is needed. Store lists are limited to the fixed 31-store list.
      </p>
    </Sheet>
  );
}
