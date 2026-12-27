import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ExternalLink,
  Info,
  RefreshCw,
  Store as StoreIcon,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { Deal, NearbyResponse, PriceTrend, SourcesStatus } from '../../shared/types';
import { getStore } from '../../shared/stores';
import { getDeals } from '../lib/api';
import { formatCheckedAt, money } from '../lib/format';
import { KrogerLivePanel } from '../components/KrogerLivePanel';
import { DealCard } from '../components/DealCard';
import { Badge, EmptyState, Spinner, StoreTile, cx } from '../components/Ui';

function formatMonth(value: string): string {
  if (!/^\d{4}-\d{2}/.test(value)) return value;
  const date = new Date(`${value.slice(0, 7)}-01T12:00:00Z`);
  if (!Number.isFinite(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function formatDay(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function TrendRow({ trend }: { trend: PriceTrend }) {
  const change = trend.change12mPct;
  const down = change !== null && change < -0.05;
  const up = change !== null && change > 0.05;
  return (
    <li className="trend-row">
      <div className="trend-main">
        <strong>{trend.name}</strong>
        <span>
          {money(trend.latestPrice)} {trend.unit} · {formatMonth(trend.latestMonth)}
        </span>
      </div>
      {change === null ? (
        <Badge tone="neutral">No 12-month figure</Badge>
      ) : (
        <span className={cx('trend-change', down && 'is-down', up && 'is-up')}>
          {down ? (
            <TrendingDown size={15} aria-hidden="true" />
          ) : up ? (
            <TrendingUp size={15} aria-hidden="true" />
          ) : (
            <ArrowUpRight size={15} aria-hidden="true" className="trend-flat-icon" />
          )}
          {change > 0 ? '+' : ''}
          {change.toFixed(1)}% · 12 mo
        </span>
      )}
    </li>
  );
}

export function DealsTab({
  selectedStores,
  zipInfo,
  now,
  status,
  onOpenStores,
  onOpenSources,
}: {
  selectedStores: string[];
  zipInfo: NearbyResponse;
  now: Date;
  status: SourcesStatus | null;
  onOpenStores: () => void;
  onOpenSources: () => void;
}) {
  const [view, setView] = useState<'watch' | 'kroger'>('watch');
  const [deals, setDeals] = useState<Deal[]>([]);
  const [trends, setTrends] = useState<PriceTrend[]>([]);
  const [localDetail, setLocalDetail] = useState('');
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [sort, setSort] = useState<'newest' | 'biggest'>('newest');
  const [reloadTick, setReloadTick] = useState(0);

  const krogerOn = Boolean(status?.krogerConfigured);
  const zip = zipInfo.zip;
  const storesKey = selectedStores.join(',');

  useEffect(() => {
    if (!krogerOn && view === 'kroger') setView('watch');
  }, [krogerOn, view]);

  useEffect(() => {
    if (storeFilter !== 'all' && !selectedStores.includes(storeFilter)) setStoreFilter('all');
  }, [selectedStores, storeFilter]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getDeals(selectedStores, zip, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setDeals(data.deals);
        setTrends(data.trends);
        setLocalDetail(data.local?.detail ?? '');
        setLastCheckedAt(data.lastCheckedAt);
        setLoading(false);
      })
      .catch((fetchError: unknown) => {
        if ((fetchError as Error).name === 'AbortError') return;
        setError(fetchError instanceof Error ? fetchError.message : 'Could not load price data.');
        setLoading(false);
      });
    return () => controller.abort();
  }, [storesKey, zip, reloadTick]);

  const storeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const deal of deals) counts[deal.storeId] = (counts[deal.storeId] ?? 0) + 1;
    return counts;
  }, [deals]);

  const displayed = useMemo(() => {
    const filtered = storeFilter === 'all' ? deals : deals.filter((deal) => deal.storeId === storeFilter);
    const sorted = [...filtered];
    if (sort === 'biggest') {
      sorted.sort(
        (a, b) => b.savingsPct - a.savingsPct || b.savings - a.savings || a.productName.localeCompare(b.productName),
      );
    } else {
      sorted.sort(
        (a, b) =>
          b.lastCheckedAt.localeCompare(a.lastCheckedAt) ||
          b.savingsPct - a.savingsPct ||
          a.productName.localeCompare(b.productName),
      );
    }
    return sorted;
  }, [deals, storeFilter, sort]);

  const dropping = useMemo(() => trends.filter((trend) => (trend.change12mPct ?? 0) < -0.05).length, [trends]);
  const rising = useMemo(() => trends.filter((trend) => (trend.change12mPct ?? 0) > 0.05).length, [trends]);
  const place = zipInfo.place ? `${zipInfo.place}, ${zipInfo.state ?? ''}`.trim() : `ZIP ${zip}`;

  return (
    <div className="tab deals-tab">
      <div className="tab-head deals-head">
        <div>
          <div className="eyebrow">Prices &amp; drops</div>
          <h1>What&apos;s cheaper right now</h1>
          <p className="tab-sub">
            Real price data for {place}: shelf-price drops that shoppers reported near you, and 12-month price changes
            on U.S. grocery staples. No invented deals, and no store account or key needed.
          </p>
        </div>
        {krogerOn ? (
          <div className="view-switch" role="group" aria-label="Price data view">
            <button
              type="button"
              className={cx('view-switch-btn', view === 'watch' && 'is-active')}
              aria-pressed={view === 'watch'}
              onClick={() => setView('watch')}
            >
              Price watch &amp; drops
            </button>
            <button
              type="button"
              className={cx('view-switch-btn', view === 'kroger' && 'is-active')}
              aria-pressed={view === 'kroger'}
              onClick={() => setView('kroger')}
            >
              Kroger live
              <span className="live-dot is-on" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>

      {krogerOn && view === 'kroger' ? (
        <KrogerLivePanel key={`kroger-${zip}`} zip={zip} now={now} status={status} onOpenSources={onOpenSources} />
      ) : (
        <>
          <section className="deals-section" aria-labelledby="observed-drops-title">
            <div className="section-head">
              <div>
                <div className="eyebrow">Observed near you</div>
                <h2 id="observed-drops-title">Shelf-price drops reported at your stores</h2>
              </div>
              <div className="section-head-meta">
                <span>{deals.length} {deals.length === 1 ? 'drop' : 'drops'}</span>
                {lastCheckedAt ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>checked {formatCheckedAt(lastCheckedAt, now).toLowerCase()}</span>
                  </>
                ) : null}
              </div>
            </div>

            {loading ? (
              <div className="deals-loading" role="status">
                <Spinner size={18} />
                <span>Checking Open Prices near {zip}…</span>
              </div>
            ) : error ? (
              <div className="inline-alert inline-alert--warn" role="alert">
                <Info size={17} aria-hidden="true" />
                <div>
                  <strong>Could not load price data.</strong>
                  <p>{error}</p>
                  <button type="button" className="btn btn--small btn--ghost" onClick={() => setReloadTick((tick) => tick + 1)}>
                    <RefreshCw size={14} aria-hidden="true" />
                    Try again
                  </button>
                </div>
              </div>
            ) : deals.length === 0 ? (
              <EmptyState
                icon={<StoreIcon size={24} />}
                title={`No observed price drops near ${zip} for your stores yet`}
                action={
                  <div className="empty-actions">
                    <button type="button" className="btn btn--ghost" onClick={onOpenStores}>
                      Change stores or ZIP
                    </button>
                    <button type="button" className="btn btn--ghost" onClick={() => setReloadTick((tick) => tick + 1)}>
                      <RefreshCw size={14} aria-hidden="true" />
                      Check again
                    </button>
                  </div>
                }
              >
                {localDetail ||
                  'Open Prices is a community receipt database. Coverage depends on shoppers near you.'}{' '}
                Nothing is invented to fill this space — the national price watch below is always real and current.
              </EmptyState>
            ) : (
              <>
                <div className="deals-filter-row">
                  <div className="chip-scroll" role="group" aria-label="Filter price drops by store">
                    <button
                      type="button"
                      className={cx('filter-chip', storeFilter === 'all' && 'is-active')}
                      aria-pressed={storeFilter === 'all'}
                      onClick={() => setStoreFilter('all')}
                    >
                      All stores
                      <span className="chip-count">{deals.length}</span>
                    </button>
                    {selectedStores
                      .filter((storeId) => (storeCounts[storeId] ?? 0) > 0)
                      .map((storeId) => (
                        <button
                          key={storeId}
                          type="button"
                          className={cx('filter-chip', storeFilter === storeId && 'is-active')}
                          aria-pressed={storeFilter === storeId}
                          onClick={() => setStoreFilter(storeId)}
                        >
                          <StoreTile storeId={storeId} size="xs" />
                          {getStore(storeId).shortName}
                          <span className="chip-count">{storeCounts[storeId] ?? 0}</span>
                        </button>
                      ))}
                  </div>
                  <label className="sort-select">
                    <span className="sr-only">Sort price drops</span>
                    <select value={sort} onChange={(event) => setSort(event.target.value as 'newest' | 'biggest')}>
                      <option value="newest">Newest first</option>
                      <option value="biggest">Biggest drop</option>
                    </select>
                  </label>
                </div>

                {localDetail ? <p className="deals-note">{localDetail}</p> : null}

                <div className="deal-grid">
                  {displayed.map((deal) => (
                    <DealCard key={deal.id} deal={deal} now={now} onOpenSources={onOpenSources} />
                  ))}
                </div>
              </>
            )}

            <p className="footnote">
              These cards are real receipt observations from Open Prices contributors (Open Food Facts, ODbL licence).
              Each is one shopper&apos;s shelf-price entry, not a weekly ad, and prices can change at any time.{' '}
              <a className="inline-link" href="https://prices.openfoodfacts.org/" target="_blank" rel="noreferrer">
                Open Prices <ExternalLink size={12} aria-hidden="true" />
              </a>
            </p>
          </section>

          <section className="deals-section" aria-labelledby="price-watch-title">
            <div className="section-head">
              <div>
                <div className="eyebrow">Price watch · 12-month change</div>
                <h2 id="price-watch-title">How staple prices moved this year</h2>
              </div>
              {trends.length > 0 ? (
                <div className="section-head-meta">
                  <span>{dropping} cheaper</span>
                  <span aria-hidden="true">·</span>
                  <span>{rising} pricier</span>
                </div>
              ) : null}
            </div>
            <p className="deals-section-sub">
              U.S. average shelf prices from the Bureau of Labor Statistics, compared with the same month one year
              earlier. Cheap staples that fell can replace pricier ones in your plan — use “Make it cheaper” or change a
              meal from the Plan tab.
            </p>

            {loading && trends.length === 0 ? (
              <div className="deals-loading" role="status">
                <Spinner size={18} />
                <span>Loading price watch…</span>
              </div>
            ) : trends.length === 0 ? (
              <p className="deals-note">Price watch data is not available right now.</p>
            ) : (
              <ul className="trend-list">
                {trends.map((trend) => (
                  <TrendRow key={trend.id} trend={trend} />
                ))}
              </ul>
            )}

            <p className="footnote">
              Source: U.S. Bureau of Labor Statistics average price data, read through the free Grocery Charts API
              (latest month shown per item). National averages; your store can be higher or lower.{' '}
              <a className="inline-link" href="https://grocerycharts.com/" target="_blank" rel="noreferrer">
                Grocery Charts <ExternalLink size={12} aria-hidden="true" />
              </a>
            </p>
          </section>

          {!krogerOn ? (
            <p className="footnote deals-kroger-note">
              <ArrowDownRight size={13} aria-hidden="true" /> No Kroger key or account is needed to use Tallyfork.
              Everything above works without one.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
