import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, ExternalLink, Info, KeyRound, Search, ShoppingBag } from 'lucide-react';
import type { KrogerLiveResult, SourcesStatus } from '../../shared/types';
import { searchKrogerLive } from '../lib/api';
import { formatCheckedAt } from '../lib/format';
import { DealCard } from './DealCard';
import { Badge, DataBadge, EmptyState, Spinner } from './Ui';

export function KrogerLivePanel({
  zip,
  now,
  status,
  onOpenSources,
  initialQuery = '',
}: {
  zip: string;
  now: Date;
  status: SourcesStatus | null;
  onOpenSources: () => void;
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [zipInput, setZipInput] = useState(zip);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<KrogerLiveResult | null>(null);
  const [searchedTerm, setSearchedTerm] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setZipInput(zip);
  }, [zip]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const handleSearch = async (event: FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    const lookupZip = zipInput.trim();
    if (!q) {
      setError('Type an item to search, for example milk, eggs, or chicken.');
      return;
    }
    if (!/^\d{5}$/.test(lookupZip)) {
      setError('Enter a 5-digit ZIP code to find a nearby Kroger-family store.');
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    setSearchedTerm(q);
    try {
      const data = await searchKrogerLive(q, lookupZip, controller.signal);
      if (controller.signal.aborted) return;
      setResult(data);
    } catch (searchError) {
      if ((searchError as Error).name === 'AbortError') return;
      setResult(null);
      setError(searchError instanceof Error ? searchError.message : 'Live search failed. Try again.');
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  };

  const notConfigured = status !== null && !status.krogerConfigured;

  return (
    <div className="kroger-live">
      <div className="live-intro">
        <div className="live-intro-top">
          <div>
            <div className="eyebrow">One store at a time</div>
            <h2>Kroger live prices</h2>
          </div>
          <DataBadge mode="live" />
        </div>
        <p>
          Search real products and prices from Kroger&apos;s official Products and Locations APIs. Results cover
          Kroger-family stores near your ZIP. They stay in this tab: they are never mixed into the plan prices or the
          store comparison. This panel is optional — every other feature works without Kroger keys.
        </p>
        <p className="live-terms-note">
          <Info size={14} aria-hidden="true" />
          <span>
            Kroger API rules restrict cross-retailer comparison and price databases. No coupon feed or promo end date
            is available, so coupons and end dates show what the API returns.
          </span>
        </p>
      </div>

      {notConfigured ? (
        <div className="setup-card">
          <div className="setup-head">
            <span className="setup-icon">
              <KeyRound size={20} aria-hidden="true" />
            </span>
            <div>
              <h3>Add free Kroger API keys to turn this on</h3>
              <p>The connector is built. It needs server-side credentials before it can fetch live prices.</p>
            </div>
          </div>
          <ol className="setup-steps">
            <li>
              Create a developer app at{' '}
              <a className="inline-link" href="https://developer.kroger.com/" target="_blank" rel="noreferrer">
                developer.kroger.com <ExternalLink size={12} aria-hidden="true" />
              </a>{' '}
              and request the <code>product.compact</code> scope.
            </li>
            <li>
              Add <code>KROGER_CLIENT_ID</code> and <code>KROGER_CLIENT_SECRET</code> to the server environment (for
              example in <code>.env</code>). Keep keys on the server, never in the browser.
            </li>
            <li>Restart the server, reload this page, then search an item below.</li>
          </ol>
          <div className="setup-actions">
            <a className="btn btn--small btn--ink" href="https://developer.kroger.com/" target="_blank" rel="noreferrer">
              Open Kroger developer portal
              <ArrowUpRight size={15} />
            </a>
            <button type="button" className="btn btn--small btn--ghost" onClick={onOpenSources}>
              Source details
            </button>
          </div>
        </div>
      ) : null}

      <form className="live-search-form" onSubmit={handleSearch}>
        <div className="live-field live-field--grow">
          <label htmlFor="kroger-query" className="field-label">
            Item to search
          </label>
          <div className="input-with-icon">
            <Search size={17} aria-hidden="true" />
            <input
              id="kroger-query"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                if (error) setError(null);
              }}
              placeholder="milk, eggs, chicken, bread…"
              autoComplete="off"
              maxLength={80}
            />
          </div>
        </div>
        <div className="live-field live-field--zip">
          <label htmlFor="kroger-zip" className="field-label">
            ZIP code
          </label>
          <input
            id="kroger-zip"
            value={zipInput}
            onChange={(event) => {
              setZipInput(event.target.value.replace(/[^\d]/g, '').slice(0, 5));
              if (error) setError(null);
            }}
            inputMode="numeric"
            maxLength={5}
            placeholder="78701"
          />
        </div>
        <button type="submit" className="btn btn--primary live-submit" disabled={loading}>
          {loading ? <Spinner /> : <Search size={16} />}
          {loading ? 'Searching…' : 'Search live prices'}
        </button>
      </form>

      {error ? (
        <div className="inline-alert inline-alert--error" role="alert">
          {error}
        </div>
      ) : null}

      {result ? (
        <div className="live-results">
          <div className="live-results-head">
            <div>
              <strong>
                “{searchedTerm}” near {result.zip}
              </strong>
              <span>
                {result.products.length} {result.products.length === 1 ? 'product' : 'products'} · live prices last
                checked {formatCheckedAt(result.fetchedAt, now).toLowerCase()}
              </span>
            </div>
            <DataBadge mode="live" short />
          </div>

          {result.stores.length > 0 ? (
            <div className="live-stores">
              <span className="live-stores-label">
                {result.stores.length > 1 ? 'Stores used for these prices' : 'Prices checked at this store'}
              </span>
              <div className="live-store-chips">
                {result.stores.slice(0, 4).map((store) => (
                  <span key={store.locationId} className="live-store-chip">
                    <ShoppingBag size={13} aria-hidden="true" />
                    <span>
                      <strong>{store.name}</strong> · {store.address}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {result.message ? (
            <div className="inline-alert inline-alert--info">
              <Info size={16} aria-hidden="true" />
              <span>{result.message}</span>
            </div>
          ) : null}

          {result.products.length > 0 ? (
            <div className="deal-grid">
              {result.products.map((deal) => (
                <DealCard key={deal.id} deal={deal} now={now} onOpenSources={onOpenSources} />
              ))}
            </div>
          ) : (
            !result.message || result.stores.length > 0 ? (
              <EmptyState icon={<ShoppingBag size={24} />} title="No products found">
                Try a broader term, such as “milk”, “eggs”, or “chicken”, or check that the ZIP has a Kroger-family
                store.
              </EmptyState>
            ) : null
          )}

          <div className="live-footnote">
            <Badge tone="green">Official Kroger API</Badge>
            <span>
              Prices come from the official API at search time. Availability, loyalty pricing, and promotions can
              differ at the register.{' '}
              <button type="button" className="inline-link link-btn" onClick={onOpenSources}>
                How sources work
              </button>
            </span>
          </div>
        </div>
      ) : !loading && !error && status !== null && status.krogerConfigured ? (
        <EmptyState icon={<Search size={24} />} title="Search a real Kroger price">
          Enter any grocery item above. We match the ZIP to nearby Kroger-family stores and return official product
          prices, pack sizes, and product links.
        </EmptyState>
      ) : null}
    </div>
  );
}
