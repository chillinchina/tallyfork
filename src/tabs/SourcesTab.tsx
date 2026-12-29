import { Check, Database, ExternalLink, Info, MapPin, ShieldCheck, Sparkles, X } from 'lucide-react';
import type { SourcesStatus, StoreInfo } from '../../shared/types';
import { RECIPE_PICTURES } from '../../shared/types';
import { STORES } from '../../shared/stores';
import { INGREDIENTS } from '../../shared/catalog';
import { CLASSIC_RECIPES_COUNT, GENERATED_RECIPES_COUNT, RECIPES } from '../../shared/recipes';
import { Badge, DataBadge, SafetyNote, StoreTile, cx } from '../components/Ui';
import { IS_STATIC_HOST } from '../lib/api';

const TIER_ORDER: Record<StoreInfo['sourceTier'], number> = {
  'official-api': 0,
  approval: 1,
  none: 2,
};

function storeRows(): StoreInfo[] {
  return STORES.map((store, index) => ({ store, index }))
    .sort((a, b) => TIER_ORDER[a.store.sourceTier] - TIER_ORDER[b.store.sourceTier] || a.index - b.index)
    .map((entry) => entry.store);
}

function statusLabel(store: StoreInfo, krogerOn: boolean): { tone: 'green' | 'amber' | 'neutral'; label: string } {
  if (store.liveConnector) {
    return { tone: krogerOn ? 'green' : 'neutral', label: krogerOn ? 'Official API · connector on' : 'Official API · optional' };
  }
  if (store.sourceTier === 'official-api') return { tone: 'green', label: 'Official API' };
  if (store.sourceTier === 'approval') return { tone: 'amber', label: store.sourceLabel };
  return { tone: 'neutral', label: store.sourceLabel };
}

function formatWhen(value: string | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function SourcesTab({
  status,
  onOpenStores,
}: {
  status: SourcesStatus | null;
  onOpenStores: () => void;
}) {
  const rows = storeRows();
  const counts = {
    official: STORES.filter((store) => store.sourceTier === 'official-api').length,
    approval: STORES.filter((store) => store.sourceTier === 'approval').length,
    none: STORES.filter((store) => store.sourceTier === 'none').length,
  };

  const krogerOn = Boolean(status?.krogerConfigured);
  const aiOn = Boolean(status?.aiConfigured);
  const coverage = status?.priceCoverage;
  const checkedLabel = status
    ? new Date(status.lastCheckedAt).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : 'Unavailable';

  return (
    <div className="tab sources-tab">
      <div className="tab-head">
        <div>
          <div className="eyebrow">Data &amp; sources</div>
          <h1>Where prices and deals come from</h1>
          <p className="tab-sub">
            Tallyfork works without any store account or API key. Prices come from public, permitted data: U.S. BLS
            averages, Whole Foods and Wegmans shelf-price medians, and Open Prices shelf observations. Every
            ingredient without a public price is marked as an estimate. Nothing is scraped, and no deal is invented.
          </p>
        </div>
        <DataBadge mode="mixed" />
      </div>

      <div className="source-summary-grid">
        <article className="source-summary-card source-summary-card--primary">
          <div className="source-summary-head">
            <span className="settings-icon" aria-hidden="true">
              <Database size={19} />
            </span>
            <Badge tone="green">On · no key needed</Badge>
          </div>
          <h2>Public price data</h2>
          <p>
            <strong>BLS averages:</strong> monthly U.S. average prices for staples,{' '}
            {IS_STATIC_HOST
              ? `bundled in the public price snapshot (updated ${formatWhen(status?.priceUpdatedAt) || 'recently'}) and refreshed by the site’s scheduled price job from the free Grocery Charts API.`
              : 'read from the free Grocery Charts API.'}{' '}
            <strong>Whole Foods &amp; Wegmans:</strong> shelf-price medians from ScraperCompany&apos;s free daily
            grocery-prices summary: they set prices at those two chains and act as the fallback baseline where BLS has no
            series (shown as “WF median” on those items). <strong>Open Prices:</strong> community-reported shelf prices
            near your ZIP, shown in the Deals tab.
          </p>
          <p className="source-summary-foot">
            {coverage
              ? `${coverage.realIngredients} of ${INGREDIENTS.length} catalog ingredients have a public price. The other ${coverage.estimatedIngredients} use a reference estimate that is tagged everywhere it appears. ${RECIPES.length} recipes, swaps, and the cheaper-plan optimizer all run on this price book.`
              : `The app ships with a public price snapshot. ${RECIPES.length} recipes, swaps, and the cheaper-plan optimizer all run on this price book.`}
          </p>
          <p>
            <strong>The recipe box:</strong> {RECIPES.length.toLocaleString('en-US')} recipes = {CLASSIC_RECIPES_COUNT} hand-written classics +{' '}
            {GENERATED_RECIPES_COUNT.toLocaleString('en-US')} original recipes written by Tallyfork&apos;s own recipe
            generator from the catalog (dish style, main ingredient, flavor kit,
            vegetables, and a full method). None are copied from Allrecipes, Land of 10,000 Recipes, or any other site;
            those sites were used only as a guide to which dish styles people cook. Every generated recipe has a unique
            name, its own ingredient combination, and long step-by-step instructions. Photos: {RECIPE_PICTURES.length} original
            photos made for Tallyfork (AI-generated: one dedicated photo for every dish style, plus extra photos for
            hand-written classics that need their own dish; see public/recipes/CREDITS.txt).
          </p>
        </article>

        <article className="source-summary-card">
          <div className="source-summary-head">
            <span className="settings-icon" aria-hidden="true">
              <ShieldCheck size={19} />
            </span>
            <Badge tone={krogerOn ? 'green' : 'neutral'}>{krogerOn ? 'Keys detected · optional' : 'Not needed · off'}</Badge>
          </div>
          <h2>Kroger live · optional</h2>
          <p>
            You do not need Kroger or any store login to use Tallyfork.{' '}
            {IS_STATIC_HOST
              ? 'This published site does not include the optional Kroger live view.'
              : 'When the server owner chooses to add Kroger API keys, an extra “Kroger live” view appears on the Deals tab with official product prices for a nearby Kroger-family store.'}
          </p>
          <p className="source-summary-foot">
            Kroger data is never merged into plan prices or the store comparison: Kroger&apos;s API rules restrict
            cross-retailer comparison and price databases. The API has no coupon feed and usually no promo end date.
          </p>
        </article>

        <article className="source-summary-card">
          <div className="source-summary-head">
            <span className="settings-icon" aria-hidden="true">
              <Sparkles size={19} />
            </span>
            <Badge tone={aiOn ? 'green' : 'neutral'}>{aiOn ? 'Keys detected' : 'Optional · off'}</Badge>
          </div>
          <h2>AI chef&apos;s note · Baseten</h2>
          <p>
            The meal plan, cost math, leftover reuse, swaps, “Make it cheaper / faster”, and the automatic cheaper-recipe
            guard run in the built-in planner. No AI service is needed for them.
          </p>
          <p className="source-summary-foot">
            {IS_STATIC_HOST
              ? 'This published site uses the built-in chef’s note. No AI service is connected, so no plan text leaves your device.'
              : 'When the server has a Baseten key, the Chef’s note button can ask a Baseten model to reword the plan facts in two sentences on the same price data. Without a key, the built-in note is shown. Only plan facts are sent: meals, stores, budget, and the diet, allergy, appliance, and household filters. Your ZIP and any typed text stay on this device.'}
          </p>
        </article>
      </div>

      <div className="status-strip" role="list" aria-label="Feature status">
        <div role="listitem">
          <span className={cx('status-icon', status?.priceCoverage ? 'status-icon--on' : 'status-icon--off')} aria-hidden="true">
            {status?.priceCoverage ? <Check size={15} /> : <X size={15} />}
          </span>
          <div>
            <strong>Public prices</strong>
            <span>
              {status
                ? `On · ${status.priceCoverage.realIngredients} real, ${status.priceCoverage.estimatedIngredients} estimated · updated ${formatWhen(status.priceUpdatedAt)}`
                : 'Server status unavailable'}
            </span>
          </div>
        </div>
        <div role="listitem">
          <span className={krogerOn ? 'status-icon status-icon--on' : 'status-icon status-icon--off'} aria-hidden="true">
            {krogerOn ? <Check size={15} /> : <X size={15} />}
          </span>
          <div>
            <strong>Kroger live API</strong>
            <span>{status ? (krogerOn ? 'Keys detected · optional view in Deals' : 'Not configured · not needed') : 'Server status unavailable'}</span>
          </div>
        </div>
        <div role="listitem">
          <span className={aiOn ? 'status-icon status-icon--on' : 'status-icon status-icon--off'} aria-hidden="true">
            {aiOn ? <Check size={15} /> : <X size={15} />}
          </span>
          <div>
            <strong>AI chef&apos;s note</strong>
            <span>
              {status
                ? aiOn
                  ? `On · ${status.aiChefName ?? 'Baseten'}`
                  : IS_STATIC_HOST
                    ? 'Built-in note only · no AI service'
                    : 'Optional key not set'
                : 'Server status unavailable'}
            </span>
          </div>
        </div>
        <div role="listitem">
          <span className="status-icon status-icon--on" aria-hidden="true">
            <MapPin size={15} />
          </span>
          <div>
            <strong>Nearby stores</strong>
            <span>
              {IS_STATIC_HOST ? 'OpenStreetMap + Zippopotam.us · live from your browser' : 'OpenStreetMap + Zippopotam.us · 7-day cache'}
            </span>
          </div>
        </div>
      </div>
      <p className="field-help status-checked">
        {IS_STATIC_HOST ? 'Browser status checked' : 'Server status checked'} {checkedLabel}.{' '}
        <button type="button" className="inline-link link-btn" onClick={onOpenStores}>
          Review nearby stores
        </button>
      </p>

      {status?.priceSources?.length ? (
        <div className="source-detail-grid source-detail-grid--sources">
          {status.priceSources.map((source) => (
            <section key={source.id} className="source-detail-card">
              <div className="source-detail-head">
                <h3>{source.name}</h3>
                <Badge tone={source.ok ? 'green' : 'neutral'}>{source.ok ? 'Active' : 'Standby'}</Badge>
              </div>
              <p>{source.note}</p>
              {source.detail ? <p className="field-help">{source.detail}</p> : null}
              <div className="source-detail-foot">
                {source.updatedAt ? <span>Data: {formatWhen(source.updatedAt)}</span> : null}
                <a className="inline-link" href={source.url} target="_blank" rel="noreferrer">
                  Visit source <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
            </section>
          ))}
        </div>
      ) : null}

      <div className="section-head">
        <div>
          <div className="eyebrow">Store audit · December 2026</div>
          <h2>The 31-store list: what is usable</h2>
        </div>
        <div className="section-head-meta">
          <span>{counts.official} official API</span>
          <span aria-hidden="true">·</span>
          <span>{counts.approval} approval-only</span>
          <span aria-hidden="true">·</span>
          <span>{counts.none} no public feed</span>
        </div>
      </div>

      <div className="inline-alert inline-alert--info source-rule-alert">
        <Info size={17} aria-hidden="true" />
        <p>
          <strong>Rules we follow:</strong> no scraping, no typed store names, no invented prices or deals, full
          packages priced, expired deals removed, the source shown on every price, and estimates always labeled. Stores
          without an authorized feed link only to their own official ad page. Sorted by data-source tier, then the
          fixed list order.
        </p>
      </div>

      <div className="source-table-wrap">
        <table className="source-table">
          <thead>
            <tr>
              <th scope="col">Store</th>
              <th scope="col">Usable data source</th>
              <th scope="col">What the audit found</th>
              <th scope="col">Official links</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((store) => {
              const badge = statusLabel(store, krogerOn);
              return (
                <tr key={store.id}>
                  <th scope="row" data-label="Store">
                    <span className="source-store">
                      <StoreTile storeId={store.id} size="sm" />
                      <span>
                        <strong>{store.name}</strong>
                        <small>{store.membership ?? store.loyalty ?? 'No membership needed'}</small>
                      </span>
                    </span>
                  </th>
                  <td data-label="Data source">
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                  </td>
                  <td data-label="Audit" className="source-note-cell">
                    <p>
                      {store.sourceNote}
                      {store.liveConnector
                        ? krogerOn
                          ? ' Live connector is enabled as an optional view in Deals.'
                          : IS_STATIC_HOST
                            ? ' Live connector is optional and off on this site.'
                            : ' Live connector is optional and off on this server.'
                        : ''}
                    </p>
                  </td>
                  <td data-label="Links">
                    <div className="source-links">
                      <a href={store.adUrl} target="_blank" rel="noreferrer">
                        Official ad / deals
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>
                      <a href={store.sourceUrl} target="_blank" rel="noreferrer">
                        {store.sourceTier === 'none' ? 'Store terms' : 'Developer docs'}
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="source-detail-grid">
        <section className="source-detail-card">
          <h3>How prices are matched</h3>
          <p>
            Each public observation is converted to the catalog&apos;s own unit and package size: BLS averages are
            national monthly averages (for example 1 gal of milk = 16 cups), produce sold by weight is converted from
            per kg to per lb, and Whole Foods or Wegmans medians set prices for those two chains and act as the fallback
            baseline elsewhere. Packages are priced in
            full.
          </p>
          <p className="field-help">
            Every other store shares the same baseline: the BLS average first, then the Whole Foods or Wegmans median
            where BLS has no series (for example apples, avocado, or marinara), then a tagged estimate. Baseline stores
            have equal totals — that is a real tie, not a claim that one is cheaper.
          </p>
        </section>
        <section className="source-detail-card">
          <h3>Deals, expiry, and automatic savings</h3>
          <p>
            Price drops in the Deals tab are real shelf-price observations from Open Prices contributors, each with
            the date and store noted. No end date is claimed when the source has none, and nothing is generated to fill
            a gap. When fresh prices or a settings change make your plan cost more than before, Tallyfork
            automatically swaps in cheaper recipes so the total drops again.
          </p>
          <p className="field-help">
            “Make it cheaper” and “Make it faster” apply the same swap engine on demand. Kroger live results show only
            what the official API returns.
          </p>
        </section>
        <section className="source-detail-card">
          <h3>How nearby stores are found</h3>
          <p>
            {IS_STATIC_HOST
              ? 'Your browser sends the ZIP code to Zippopotam.us for approximate coordinates and place name, then asks the OpenStreetMap Overpass API for branches of the fixed chains within 20 miles. Results stay in this tab.'
              : 'A ZIP code goes to Zippopotam.us for approximate coordinates and place name. The server then asks the OpenStreetMap Overpass API for branches of the fixed chains within 20 miles. Results are cached for 7 days.'}{' '}
            If Overpass is rate-limited, the app falls back to a saved list for 8 major ZIP codes and says so.
          </p>
          <p className="field-help">
            Distances are straight-line estimates. Chain names and branch data come from OpenStreetMap contributors.
          </p>
        </section>
        <section className="source-detail-card">
          <h3>What we do not do</h3>
          <ul className="source-do-not">
            <li>No scraping of store sites or apps.</li>
            <li>No made-up prices, coupons, deals, or end dates.</li>
            <li>No estimates shown without an Estimate tag.</li>
            <li>No cross-retailer comparison with Kroger API data.</li>
            <li>No stored payment or login data. Settings and check-offs stay in this browser.</li>
            <li>No health claims. Always check labels for allergens.</li>
          </ul>
        </section>
      </div>

      <div className="source-refs">
        <strong>Reference links</strong>
        <div className="source-ref-links">
          <a href="https://www.bls.gov/cpi/" target="_blank" rel="noreferrer">
            U.S. Bureau of Labor Statistics <ExternalLink size={12} aria-hidden="true" />
          </a>
          <a href="https://grocerycharts.com/" target="_blank" rel="noreferrer">
            Grocery Charts <ExternalLink size={12} aria-hidden="true" />
          </a>
          <a href="https://scrapercompany.com/data/grocery-prices" target="_blank" rel="noreferrer">
            ScraperCompany grocery prices <ExternalLink size={12} aria-hidden="true" />
          </a>
          <a href="https://prices.openfoodfacts.org/" target="_blank" rel="noreferrer">
            Open Prices <ExternalLink size={12} aria-hidden="true" />
          </a>
          <a href="https://opendatacommons.org/licenses/odbl/" target="_blank" rel="noreferrer">
            Open Database Licence (ODbL) <ExternalLink size={12} aria-hidden="true" />
          </a>
          <a href="https://developer.kroger.com/" target="_blank" rel="noreferrer">
            Kroger Developer <ExternalLink size={12} aria-hidden="true" />
          </a>
          <a href="https://zippopotam.us/" target="_blank" rel="noreferrer">
            Zippopotam.us <ExternalLink size={12} aria-hidden="true" />
          </a>
          <a href="https://overpass-api.de/" target="_blank" rel="noreferrer">
            Overpass API <ExternalLink size={12} aria-hidden="true" />
          </a>
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap contributors <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>
      </div>

      <SafetyNote />
    </div>
  );
}
