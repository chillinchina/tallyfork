import { Calendar, ExternalLink, Info, Smartphone, Tag, Users } from 'lucide-react';
import type { Deal } from '../../shared/types';
import { DEAL_TYPE_LABELS } from '../../shared/types';
import { getStore } from '../../shared/stores';
import { dealEndInfo, money } from '../lib/format';
import { Badge, StoreTile, cx } from './Ui';

function RequirementBadges({ deal }: { deal: Deal }) {
  const req = deal.requirements;
  const chips = [];
  if (req.membership) {
    chips.push(
      <Badge key="membership" tone="amber">
        <Users size={11} aria-hidden="true" />
        {req.membership}
      </Badge>,
    );
  }
  if (req.appCoupon) {
    chips.push(
      <Badge key="app" tone="amber">
        <Smartphone size={11} aria-hidden="true" />
        App coupon{req.appName ? ` · ${req.appName}` : ''}
      </Badge>,
    );
  }
  if (req.minQty && req.minQty > 1) {
    chips.push(
      <Badge key="min" tone="blue">
        <Tag size={11} aria-hidden="true" />
        Must buy {req.minQty}
      </Badge>,
    );
  }
  if (chips.length === 0) {
    chips.push(
      deal.mode === 'live' ? (
        <Badge key="none" tone="neutral">
          Check product page for offers
        </Badge>
      ) : (
        <Badge key="none" tone="neutral">
          Receipt observation · no coupon needed
        </Badge>
      ),
    );
  }
  return <div className="deal-chips">{chips}</div>;
}

function observedDateLabel(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'recently';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function DealCard({
  deal,
  now,
  onOpenSources,
}: {
  deal: Deal;
  now: Date;
  onOpenSources: () => void;
}) {
  const store = getStore(deal.storeId);
  const end = dealEndInfo(deal, now);
  const hasDiscount = deal.savings > 0.004 && deal.salePrice < deal.regularPrice - 0.004;
  const sourceUrl = deal.source.url ?? deal.productUrl;
  const minQty = deal.requirements.minQty && deal.requirements.minQty > 1 ? deal.requirements.minQty : 0;

  return (
    <article className={cx('deal-card', deal.mode === 'live' && 'deal-card--live')}>
      <header className="deal-head">
        <StoreTile storeId={deal.storeId} size="sm" />
        <div className="deal-store">
          <strong>{store.name}</strong>
          <span>{DEAL_TYPE_LABELS[deal.dealType]}</span>
        </div>
        {hasDiscount ? (
          <Badge tone="green" className="deal-pct">
            −{Math.round(deal.savingsPct)}%
          </Badge>
        ) : (
          <Badge tone="neutral">Regular</Badge>
        )}
      </header>

      <div className="deal-main">
        {deal.imageUrl ? (
          <img
            className="deal-thumb"
            src={deal.imageUrl}
            alt=""
            loading="lazy"
            onError={(event) => {
              event.currentTarget.style.display = 'none';
            }}
          />
        ) : null}
        <div className="deal-title-wrap">
          <h3 className="deal-title">{deal.productName}</h3>
          <p className="deal-pack">
            {deal.packLabel}
            {minQty ? ` · must buy ${minQty}` : ''}
          </p>
        </div>
      </div>

      <div className="deal-prices">
        <div className="deal-price-main">
          <span className="deal-sale">{money(deal.salePrice)}</span>
          <span className="deal-unit-note">per pack</span>
        </div>
        {hasDiscount ? (
          <>
            <span className="deal-regular">
              Regular <s>{money(deal.regularPrice)}</s>
            </span>
            <span className="deal-save">Save {money(deal.savings)}</span>
          </>
        ) : (
          <span className="deal-regular">No active promotion in this result</span>
        )}
      </div>

      <RequirementBadges deal={deal} />
      {deal.note ? (
        <p className="deal-live-note">
          <Info size={14} aria-hidden="true" />
          <span>{deal.note}</span>
        </p>
      ) : null}

      <footer className="deal-foot">
        <span className={cx('deal-end', (end.urgent || end.soon) && 'is-soon')}>
          <Calendar size={13} aria-hidden="true" />
          {deal.mode === 'observed'
            ? `Observed ${observedDateLabel(deal.lastCheckedAt)}`
            : `${end.dateLabel}${end.relativeLabel ? ` · ${end.relativeLabel}` : ''}`}
        </span>
        {sourceUrl ? (
          <a className="inline-link" href={sourceUrl} target="_blank" rel="noreferrer">
            Source: {deal.source.label}
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        ) : (
          <a
            className="inline-link"
            href="/sources"
            onClick={(event) => {
              event.preventDefault();
              onOpenSources();
            }}
          >
            Source: {deal.source.label} · data disclosure
          </a>
        )}
      </footer>
      <p className="deal-disclaimer">
        {deal.mode === 'observed'
          ? 'Observed shelf price from an Open Prices contributor. One receipt entry, not a weekly-ad guarantee.'
          : 'Live from an official API. Prices and availability can change in store.'}
      </p>
    </article>
  );
}
