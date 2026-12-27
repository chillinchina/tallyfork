import { useMemo } from 'react';
import {
  Check,
  Info,
  MapPin,
  Share2,
  ShoppingCart,
  Tag,
} from 'lucide-react';
import type {
  GroceryItemView,
  GrocerySection,
  ListStrategy,
  NearbyResponse,
  PlanEvaluation,
  PriceBasis,
  Settings,
  StoreSingleOption,
} from '../../shared/types';
import { DEAL_TYPE_LABELS } from '../../shared/types';
import { INGREDIENT_BY_ID } from '../../shared/catalog';
import { getStore } from '../../shared/stores';
import {
  dealRequirementTexts,
  formatCheckedAt,
  formatQty,
  money,
  packagesText,
  pluralize,
} from '../lib/format';
import { Badge, EmptyState, SafetyNote, StoreTile, cx } from '../components/Ui';

function sectionSlug(section: GrocerySection): string {
  return section.toLowerCase().replace(/[^a-z]+/g, '-');
}

function formatDistance(miles: number | undefined): string | null {
  if (miles === undefined || !Number.isFinite(miles) || miles <= 0) return null;
  return `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} mi`;
}

function basisShort(basis: PriceBasis): string {
  switch (basis) {
    case 'chain':
      return 'Chain shelf prices';
    case 'store':
      return 'Local shelf prices';
    case 'mixed':
      return 'Chain + baseline';
    default:
      return 'Shared baseline';
  }
}

function basisSentence(single: StoreSingleOption): string {
  const name = getStore(single.storeId).name;
  switch (single.basis) {
    case 'chain':
      return `${name} total uses ${name} shelf-price medians, not the shared baseline.`;
    case 'store':
      return `${name} total uses local shelf-price observations.`;
    case 'mixed':
      return `${name} total mixes chain shelf prices (${single.specificItems} items) with the shared baseline for the rest.`;
    default:
      return `No store-specific shelf prices exist for ${name}, so it uses the shared baseline: BLS averages where available, then Whole Foods and Wegmans shelf medians for the other items, then tagged estimates. Stores on the baseline tie; Whole Foods and Wegmans use their own shelf prices for mapped items.`;
  }
}

function GroceryRow({
  item,
  isChecked,
  onToggle,
}: {
  item: GroceryItemView;
  isChecked: boolean;
  onToggle: () => void;
}) {
  const requirementTexts = item.dealApplied && item.deal ? dealRequirementTexts(item.deal) : [];
  return (
    <li className={cx('grocery-row', isChecked && 'is-checked', item.dealApplied && 'has-deal')}>
      <button
        type="button"
        role="checkbox"
        aria-checked={isChecked}
        className="grocery-check"
        onClick={onToggle}
        aria-label={`${isChecked ? 'Uncheck' : 'Check off'} ${item.name}`}
      >
        {isChecked ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : null}
      </button>
      <div className="grocery-info">
        <div className="grocery-top">
          <button type="button" className="grocery-name" onClick={onToggle}>
            {item.name}
          </button>
          <div className="grocery-price">
            {item.savings > 0.004 ? <s>{money(item.regularTotal)}</s> : null}
            <strong>{money(item.total)}</strong>
          </div>
        </div>
        <p className="grocery-meta">
          <span>{packagesText(item.packages)}</span>
          <span aria-hidden="true">·</span>
          <span>Need {formatQty(item.needQty, item.unit)}</span>
          {item.extraQty > 0.011 ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="grocery-extra">{formatQty(item.extraQty, item.unit)} extra</span>
            </>
          ) : null}
        </p>
        <p className="grocery-source" title={item.evidence.detail}>
          <span className={cx('evidence-chip', item.evidence.estimate && 'evidence-chip--estimate')}>
            {item.evidence.short}
          </span>
          <span className="grocery-source-label">{item.evidence.label}</span>
          <span className="sr-only">{item.evidence.detail}</span>
        </p>
        {item.dealApplied && item.deal ? (
          <div className="grocery-deal">
            <Badge tone="green">
              <Tag size={11} aria-hidden="true" />
              {DEAL_TYPE_LABELS[item.deal.dealType]} · save {money(item.savings)}
            </Badge>
            {requirementTexts.map((text) => (
              <Badge key={text} tone="amber">
                {text}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>
    </li>
  );
}

export function GroceryTab({
  evaluation,
  settings,
  zipInfo,
  now,
  checked,
  onToggleChecked,
  onClearChecked,
  onOpenShare,
  onOpenStores,
  onGoToSettings,
  onStrategyChange,
}: {
  evaluation: PlanEvaluation;
  settings: Settings;
  zipInfo: NearbyResponse;
  now: Date;
  checked: Record<string, boolean>;
  onToggleChecked: (key: string) => void;
  onClearChecked: () => void;
  onOpenShare: () => void;
  onOpenStores: () => void;
  onGoToSettings: () => void;
  onStrategyChange: (strategy: ListStrategy) => void;
}) {
  const { comparison } = evaluation;
  const selected = comparison.selected;
  const bestSingle = comparison.bestSingle;
  const bestSplit = comparison.bestSplit;

  const flatItems = useMemo(
    () => evaluation.grocery.flatMap((group) => group.sections.flatMap((section) => section.items)),
    [evaluation.grocery],
  );
  const itemCount = flatItems.length;
  const realCount = flatItems.filter((item) => !item.evidence.estimate).length;
  const estimateCount = itemCount - realCount;
  const estimateCost = Math.round(flatItems.reduce((sum, item) => sum + (item.evidence.estimate ? item.total : 0), 0) * 100) / 100;
  const unpriced = !evaluation.budget.priced && evaluation.needs.length > 0;
  const checkedCount = flatItems.filter((item) => checked[item.key]).length;
  const progressPct = itemCount > 0 ? Math.round((checkedCount / itemCount) * 100) : 0;
  const storeCount = evaluation.grocery.length;

  const singleActive = selected?.kind === 'single';
  const splitActive = selected?.kind === 'split';
  const activeSingleStoreId = singleActive && selected?.single ? selected.single.storeId : null;
  const bestSingleActive = Boolean(
    singleActive && bestSingle && activeSingleStoreId === bestSingle.storeId,
  );
  const bestSplitActive = Boolean(splitActive && bestSplit);
  const mode = settings.listStrategy.mode;
  const chosenSingleId =
    activeSingleStoreId ?? settings.listStrategy.singleStoreId ?? bestSingle?.storeId ?? comparison.singles[0]?.storeId ?? '';
  const incompleteSingle =
    selected?.kind === 'single' && selected.single && !selected.single.complete ? selected.single : null;
  const splitGap =
    bestSplit && bestSingle ? Math.round((bestSingle.total - bestSplit.total) * 100) / 100 : null;
  const overrideSingle =
    activeSingleStoreId && bestSingle && activeSingleStoreId !== bestSingle.storeId
      ? comparison.singles.find((single) => single.storeId === activeSingleStoreId) ?? null
      : null;

  const switchMode = (next: 'auto' | 'single' | 'split') => {
    if (next === 'auto') {
      if (mode !== 'auto') onStrategyChange({ mode: 'auto' });
    } else if (next === 'split') {
      if (mode !== 'split') onStrategyChange({ mode: 'split' });
    } else if (chosenSingleId) {
      onStrategyChange({ mode: 'single', singleStoreId: chosenSingleId });
    }
  };

  const header = (
    <div className="tab-head grocery-head">
      <div>
        <div className="eyebrow">Grocery list</div>
        <h1>Shop the list, not the guesswork</h1>
        <p className="tab-sub">
          Grouped by store and aisle, priced as full packages, with the cheapest single-store and two-store ways to
          shop your picks.
        </p>
      </div>
      <div className="tab-head-actions">
        <button type="button" className="btn btn--primary" onClick={onOpenShare} disabled={itemCount === 0}>
          <Share2 size={16} aria-hidden="true" />
          Share list
        </button>
      </div>
    </div>
  );

  if (itemCount === 0) {
    return (
      <div className="tab grocery-tab">
        {header}
        <EmptyState
          icon={<ShoppingCart size={24} />}
          title={unpriced ? 'This list could not be priced' : 'Your grocery list is empty'}
          action={
            <button type="button" className="btn btn--primary" onClick={unpriced ? onOpenStores : onGoToSettings}>
              {unpriced ? 'Change stores' : 'Adjust settings'}
            </button>
          }
        >
          {unpriced
            ? 'No single store or two-store split carries every item on this list. Add a nearby store or change your picks so we can price the list.'
            : 'No meals are planned yet, or every ingredient is already at home. Loosen a filter in Settings to build a plan and fill this list.'}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="tab grocery-tab">
      {header}

      <div className="list-summary">
        <div className="summary-card">
          <span className="fact-label">List total</span>
          <strong>{money(evaluation.total)}</strong>
          <small>
            {itemCount} {pluralize(itemCount, 'item')} · {storeCount} {pluralize(storeCount, 'store')}
          </small>
        </div>
        <div className="summary-card summary-card--saving">
          <span className="fact-label">Real public prices</span>
          <strong>
            {realCount} of {itemCount}
          </strong>
          <small>
            {estimateCount === 0
              ? 'no estimates needed · every price has a public source'
              : `${estimateCount} estimated (${money(estimateCost)}) · tagged on each item`}
          </small>
        </div>
        <div className="summary-card summary-card--progress">
          <div className="summary-progress-head">
            <span className="fact-label">Checked off</span>
            <strong>
              {checkedCount}/{itemCount}
            </strong>
          </div>
          <div
            className="progress"
            role="progressbar"
            aria-label="Items checked off"
            aria-valuemin={0}
            aria-valuemax={itemCount}
            aria-valuenow={checkedCount}
          >
            <span style={{ width: `${progressPct}%` }} />
          </div>
          <div className="summary-progress-foot">
            <small>
              {checkedCount === itemCount ? 'All picked up!' : `${itemCount - checkedCount} to go`}
            </small>
            {checkedCount > 0 ? (
              <button type="button" className="inline-link link-btn" onClick={onClearChecked}>
                Clear check-offs
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <section className="compare-card" aria-labelledby="compare-title">
        <div className="compare-top">
          <div>
            <div className="eyebrow">Store comparison</div>
            <h2 id="compare-title">One store or two?</h2>
            <p>
              Whole-list totals for the stores you picked, using full packages and public prices: BLS averages, Whole
              Foods and Wegmans shelf medians, and labelled estimates for the rest.
            </p>
          </div>
          <div className="segmented segmented--3" role="group" aria-label="Shopping mode">
            <button
              type="button"
              className={cx('segmented-btn', mode === 'auto' && 'is-active')}
              aria-pressed={mode === 'auto'}
              onClick={() => switchMode('auto')}
            >
              Auto
            </button>
            <button
              type="button"
              className={cx('segmented-btn', mode === 'single' && 'is-active')}
              aria-pressed={mode === 'single'}
              onClick={() => switchMode('single')}
              disabled={!chosenSingleId}
            >
              One store
            </button>
            <button
              type="button"
              className={cx('segmented-btn', mode === 'split' && 'is-active')}
              aria-pressed={mode === 'split'}
              onClick={() => switchMode('split')}
              disabled={!bestSplit}
            >
              Two stores
            </button>
          </div>
        </div>

        <div className="compare-options">
          <button
            type="button"
            className={cx('compare-option', bestSingleActive && 'is-active')}
            onClick={() => {
              if (bestSingle) onStrategyChange({ mode: 'single', singleStoreId: bestSingle.storeId });
            }}
            disabled={!bestSingle}
            aria-pressed={bestSingleActive}
          >
            <span className="compare-option-top">
              <span className="compare-option-label">Cheapest single store</span>
              {bestSingleActive ? <Badge tone="green">Current</Badge> : null}
            </span>
            {bestSingle ? (
              <>
                <span className="compare-option-store">
                  <StoreTile storeId={bestSingle.storeId} size="sm" />
                  <strong>{getStore(bestSingle.storeId).name}</strong>
                </span>
                <span className="compare-option-price">{money(bestSingle.total)}</span>
                <span className="compare-option-sub">
                  {bestSingle.savings > 0.004
                    ? `Saves ${money(bestSingle.savings)} vs regular prices`
                    : bestSingle.basis === 'baseline'
                      ? 'BLS + chain median baseline'
                      : basisShort(bestSingle.basis)}
                </span>
              </>
            ) : (
              <span className="compare-option-empty">No single store has everything on this list.</span>
            )}
          </button>

          <button
            type="button"
            className={cx('compare-option', bestSplitActive && 'is-active')}
            onClick={() => {
              if (bestSplit) onStrategyChange({ mode: 'split' });
            }}
            disabled={!bestSplit}
            aria-pressed={bestSplitActive}
          >
            <span className="compare-option-top">
              <span className="compare-option-label">Cheapest two-store split</span>
              {bestSplitActive ? <Badge tone="green">Current</Badge> : null}
            </span>
            {bestSplit ? (
              <>
                <span className="compare-option-store">
                  <span className="store-pair">
                    <StoreTile storeId={bestSplit.pair[0]} size="sm" />
                    <StoreTile storeId={bestSplit.pair[1]} size="sm" />
                  </span>
                  <strong>
                    {getStore(bestSplit.pair[0]).name} + {getStore(bestSplit.pair[1]).name}
                  </strong>
                </span>
                <span className="compare-option-price">{money(bestSplit.total)}</span>
                <span className="compare-option-sub">
                  {splitGap !== null && splitGap > 0.004
                    ? `Saves ${money(splitGap)} vs the cheapest single store`
                    : splitGap !== null
                      ? 'Same total as shopping one store'
                      : bestSplit.savings > 0.004
                        ? `Saves ${money(bestSplit.savings)} vs regular prices`
                        : 'Mixes chain shelf prices with the shared baseline'}
                </span>
              </>
            ) : (
              <span className="compare-option-empty">
                A two-store split only shows when both stores get items and the pair costs less than the cheapest single
                store. For this list, one store is cheapest (stores without chain data share the same baseline prices).
              </span>
            )}
          </button>
        </div>

        {bestSingle ? (
          <p className="compare-note">
            <Info size={15} aria-hidden="true" />
            {basisSentence(bestSingle)}
          </p>
        ) : null}

        {mode === 'single' ? (
          <div className="compare-single-pick">
            <label htmlFor="single-store-select" className="field-label">
              Shop all at
            </label>
            <select
              id="single-store-select"
              value={chosenSingleId}
              onChange={(event) => onStrategyChange({ mode: 'single', singleStoreId: event.target.value })}
            >
              {comparison.singles.map((single) => (
                <option key={single.storeId} value={single.storeId}>
                  {getStore(single.storeId).name} — {single.complete ? money(single.total) : 'missing items'}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {splitActive && selected?.split ? (
          <p className="compare-note compare-note--ok">
            <Check size={15} aria-hidden="true" />
            Split trip:{' '}
            {selected.split.pair
              .map((storeId) => {
                const count = selected.split?.itemCounts[storeId] ?? 0;
                const subtotal = selected.split?.storeTotals[storeId] ?? 0;
                return `${getStore(storeId).name} (${count} ${pluralize(count, 'item')}, ${money(subtotal)})`;
              })
              .join(' + ')}
            .
          </p>
        ) : null}

        {overrideSingle ? (
          <p className="compare-note">
            <Info size={15} aria-hidden="true" />
            {bestSingle && overrideSingle.total > bestSingle.total + 0.004 ? (
              <>
                You are shopping all at {getStore(overrideSingle.storeId).name} for {money(overrideSingle.total)}. The
                cheapest single store is {getStore(bestSingle.storeId).name} at {money(bestSingle.total)}.
              </>
            ) : (
              <>
                You are shopping all at {getStore(overrideSingle.storeId).name} for {money(overrideSingle.total)}. It
                ties with the cheapest single store for this list.
              </>
            )}
          </p>
        ) : null}

        {incompleteSingle ? (
          <div className="inline-alert inline-alert--warn" role="status">
            <Info size={16} aria-hidden="true" />
            <span>
              {getStore(incompleteSingle.storeId).name} does not carry{' '}
              {incompleteSingle.missing.length}{' '}
              {pluralize(incompleteSingle.missing.length, 'item')} on this list (
              {incompleteSingle.missing
                .map((ingredientId) => INGREDIENT_BY_ID[ingredientId]?.name ?? ingredientId)
                .join(', ')}
              ). Pick another store or switch to Auto.
            </span>
          </div>
        ) : null}

        {mode === 'auto' && selected ? (
          <p className="compare-note">
            <Info size={15} aria-hidden="true" />
            Auto picks the lower total: {selected.kind === 'split' ? 'a two-store split' : 'one store'}
            {bestSingle && bestSplit
              ? splitGap !== null && splitGap > 0.004
                ? `, saving ${money(splitGap)} vs the cheapest single store`
                : ', because a split does not cost less for this list'
              : ''}
            .
          </p>
        ) : null}

        {comparison.singles.length > 1 ? (
          <details className="compare-all">
            <summary>
              Compare all {comparison.singles.length} selected stores
            </summary>
            <ul className="compare-all-list">
              {comparison.singles.map((single) => {
                const isBest = bestSingle?.storeId === single.storeId;
                const isCurrent = activeSingleStoreId === single.storeId;
                return (
                  <li key={single.storeId}>
                    <StoreTile storeId={single.storeId} size="xs" />
                    <span className="compare-all-name">
                      <strong>{getStore(single.storeId).name}</strong>
                      {isBest ? <Badge tone="green">Cheapest single</Badge> : null}
                      {isCurrent ? <Badge tone="ink">Current</Badge> : null}
                    </span>
                    <span className="compare-all-meta">
                      {single.complete
                        ? single.savings > 0.004
                          ? `Saves ${money(single.savings)}`
                          : basisShort(single.basis)
                        : `Missing ${single.missing.length} ${pluralize(single.missing.length, 'item')}`}
                    </span>
                    <strong className="compare-all-total">
                      {single.complete ? money(single.total) : 'Incomplete'}
                    </strong>
                    {single.complete && !isCurrent ? (
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => onStrategyChange({ mode: 'single', singleStoreId: single.storeId })}
                      >
                        Shop here
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <p className="compare-all-note">
              Split totals try every pair of selected stores and keep the cheapest complete pair.
            </p>
          </details>
        ) : (
          <p className="compare-note">
            <Info size={15} aria-hidden="true" />
            Add more nearby stores to unlock two-store split comparisons.{' '}
            <button type="button" className="inline-link link-btn" onClick={onOpenStores}>
              Change stores
            </button>
          </p>
        )}
      </section>

      {!selected ? (
        <div className="inline-alert inline-alert--warn" role="status">
          <Info size={16} aria-hidden="true" />
          <div>
            <strong>No complete store option for this list.</strong>
            <p>Add a nearby store that carries every item to price this list.</p>
            <button type="button" className="btn btn--small btn--ghost" onClick={onOpenStores}>
              Change stores
            </button>
          </div>
        </div>
      ) : null}

      <div className="grocery-groups">
        {evaluation.grocery.map((group) => {
          const store = getStore(group.storeId);
          const storeItems = group.sections.reduce((sum, section) => sum + section.items.length, 0);
          const storeSpecific = group.sections
            .flatMap((section) => section.items)
            .filter((item) => !item.evidence.estimate && (item.evidence.scope === 'chain' || item.evidence.scope === 'store')).length;
          const distance = formatDistance(
            zipInfo.stores.find((entry) => entry.storeId === group.storeId)?.distanceMiles,
          );
          return (
            <section key={group.storeId} className="grocery-store" aria-label={`${store.name} list`}>
              <header className="grocery-store-head">
                <StoreTile storeId={group.storeId} size="md" />
                <div className="grocery-store-copy">
                  <h2>{store.name}</h2>
                  <p>
                    {storeItems} {pluralize(storeItems, 'item')} · {group.sections.length}{' '}
                    {pluralize(group.sections.length, 'section')}
                    {distance ? (
                      <>
                        {' '}
                        · <MapPin size={12} aria-hidden="true" /> {distance}
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="grocery-store-total">
                  <strong>{money(group.total)}</strong>
                  {group.savings > 0.004 ? (
                    <span>Save {money(group.savings)}</span>
                  ) : (
                    <span>
                      {storeSpecific === 0
                        ? 'BLS + chain baseline'
                        : storeSpecific === storeItems
                          ? 'Store shelf prices'
                          : 'Chain + baseline'}
                    </span>
                  )}
                </div>
              </header>
              {group.sections.map((section) => {
                const subtotal = section.items.reduce((sum, item) => sum + item.total, 0);
                return (
                  <div key={section.section} className="grocery-section">
                    <h3 className="grocery-section-head">
                      <span className={cx('section-dot', `section-dot--${sectionSlug(section.section)}`)} aria-hidden="true" />
                      {section.section}
                      <span className="grocery-section-count">
                        {section.items.length} {pluralize(section.items.length, 'item')} · {money(subtotal)}
                      </span>
                    </h3>
                    <ul className="grocery-list">
                      {section.items.map((item) => (
                        <GroceryRow
                          key={item.key}
                          item={item}
                          isChecked={Boolean(checked[item.key])}
                          onToggle={() => onToggleChecked(item.key)}
                        />
                      ))}
                    </ul>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>

      <div className="grocery-foot">
        <p className="grocery-last-checked">
          <Info size={14} aria-hidden="true" />
          Prices checked {formatCheckedAt(evaluation.lastCheckedAt, now)}. Each item shows its source: BLS averages,
          Whole Foods or Wegmans shelf medians, Open Prices observations, or a tagged estimate. Full packages are
          priced, so you may have extra ingredients after the plan.
        </p>
        <SafetyNote />
        <p className="footnote">
          Estimate tags mark Tallyfork reference prices, not store quotes. Shelf prices change — check the price tag
          before you buy. No Kroger account or key is needed.
        </p>
      </div>
    </div>
  );
}
