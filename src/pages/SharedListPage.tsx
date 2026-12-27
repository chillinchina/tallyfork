import { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, Check, Printer } from 'lucide-react';
import type { ShareRecord } from '../../shared/types';
import { getShare } from '../lib/api';
import { money } from '../lib/format';
import { DataBadge, Logo, SafetyNote, Spinner, StoreTile } from '../components/Ui';

/** Home link that respects the build's base path (for example /tallyfork/ on GitHub Pages). */
const HOME_HREF = import.meta.env.BASE_URL || '/';

export function SharedListPage({ id, encoded = false }: { id: string; encoded?: boolean }) {
  const [record, setRecord] = useState<ShareRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getShare(id, encoded)
      .then((data) => {
        if (!cancelled) setRecord(data);
      })
      .catch((fetchError: unknown) => {
        if (!cancelled) {
          setError(fetchError instanceof Error ? fetchError.message : 'Could not load this shared list.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, encoded]);

  useEffect(() => {
    document.title = 'Shared grocery list · Tallyfork';
    return () => {
      document.title = 'Tallyfork — meal plans that add up';
    };
  }, []);

  return (
    <div className="shared-page">
      <header className="shared-top">
        <a href={HOME_HREF} className="shared-logo-link" aria-label="Tallyfork home">
          <Logo />
        </a>
        <div className="shared-top-actions">
          {record ? (
            <button type="button" className="btn btn--small btn--ghost no-print" onClick={() => window.print()}>
              <Printer size={15} />
              Print
            </button>
          ) : null}
          <a className="btn btn--small btn--ink" href={HOME_HREF}>
            Plan your own list
            <ArrowRight size={15} />
          </a>
        </div>
      </header>

      {loading ? (
        <div className="shared-state" role="status">
          <Spinner size={24} />
          <p>Opening shared list…</p>
        </div>
      ) : error || !record ? (
        <div className="shared-state shared-state--error" role="alert">
          <AlertCircle size={26} />
          <h1>This list could not be opened</h1>
          <p>{error ?? 'The link may be wrong or the shared list was not saved on this server.'}</p>
          <a className="btn btn--primary" href={HOME_HREF}>
            Open Tallyfork
          </a>
        </div>
      ) : (
        <main className="shared-card">
          <div className="shared-banner">
            <DataBadge mode={record.dataMode} />
            <span>
              {record.dataMode === 'real'
                ? 'Prices in this list come from public sources: BLS averages, Whole Foods/Wegmans shelf medians, or Open Prices observations.'
                : record.dataMode === 'estimate'
                  ? 'Prices in this list are reference estimates, not store quotes.'
                  : record.dataMode === 'live'
                    ? 'Prices in this list came from an official API when the list was shared.'
                    : 'Prices in this list use public sources with some items marked as estimates.'}
            </span>
          </div>

          <div className="shared-head">
            <div className="eyebrow">Shared grocery list</div>
            <h1>{record.title}</h1>
            <p className="shared-sub">{record.subtitle}</p>
            <div className="shared-stats">
              <div>
                <span className="fact-label">Total</span>
                <strong>{money(record.total)}</strong>
              </div>
              <div>
                <span className="fact-label">Price data</span>
                <strong>
                  {record.dataMode === 'real'
                    ? 'Real prices'
                    : record.dataMode === 'estimate'
                      ? 'Estimates'
                      : record.dataMode === 'live'
                        ? 'Live prices'
                        : 'Real + estimates'}
                </strong>
              </div>
              <div>
                <span className="fact-label">Checked off</span>
                <strong>
                  {record.checkedCount}/{record.itemCount}
                </strong>
              </div>
            </div>
            <p className="shared-budget">{record.budgetText}</p>
          </div>

          {record.stores.map((store) => {
            const count = store.sections.reduce((sum, section) => sum + section.items.length, 0);
            return (
              <section key={store.storeId} className="shared-store" aria-label={store.name}>
                <header className="shared-store-head">
                  <StoreTile storeId={store.storeId} size="sm" />
                  <div>
                    <h2>{store.name}</h2>
                    <span>
                      {count} {count === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                  <strong>{money(store.total)}</strong>
                </header>
                {store.sections.map((section) => (
                  <div key={section.name} className="shared-section">
                    <h3>{section.name}</h3>
                    <ul>
                      {section.items.map((item, index) => (
                        <li key={`${section.name}-${item.name}-${index}`} className={item.checked ? 'is-checked' : undefined}>
                          <span className="shared-item-check" aria-hidden="true">
                            {item.checked ? <Check size={13} strokeWidth={3} /> : null}
                          </span>
                          <div className="shared-item-body">
                            <div className="shared-item-top">
                              <strong>{item.name}</strong>
                              <span className="shared-item-price">
                                {item.regularTotal > item.total + 0.004 ? (
                                  <s>{money(item.regularTotal)}</s>
                                ) : null}
                                {money(item.total)}
                              </span>
                            </div>
                            <p className="shared-item-meta">
                              {item.packageText}
                              {item.needText ? ` · ${item.needText}` : ''}
                            </p>
                            {item.dealText ? <p className="shared-item-deal">{item.dealText}</p> : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            );
          })}

          <SafetyNote>{record.safetyNote}</SafetyNote>
          <p className="shared-foot">
            Shared {new Date(record.sharedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. This is a
            snapshot of the list when it was shared. Check-offs do not change it later.
          </p>
        </main>
      )}
    </div>
  );
}
