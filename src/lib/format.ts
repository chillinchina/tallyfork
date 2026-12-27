import type { Deal, PricedPackLine, Settings } from '../../shared/types';

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function money(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return currency.format(safe);
}

export function signedMoney(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (Math.abs(safe) < 0.005) return '$0.00';
  return `${safe < 0 ? '−' : '+'}${money(Math.abs(safe))}`;
}

export function trimNum(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '0';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return String(rounded);
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? singular : plural ?? `${singular}s`;
}

const PLURAL_UNITS: Record<string, string> = {
  cup: 'cups',
  can: 'cans',
  slice: 'slices',
  clove: 'cloves',
  stalk: 'stalks',
  head: 'heads',
  bunch: 'bunches',
  each: '',
};

export function formatQty(qty: number, unit: string): string {
  const rounded = trimNum(qty, 2);
  if (unit === 'each') return rounded;
  const unitLabel =
    Math.abs(qty - 1) > 0.001 && PLURAL_UNITS[unit] ? PLURAL_UNITS[unit] : unit;
  return `${rounded} ${unitLabel}`;
}

export function formatMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0 min';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function formatTimer(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function sameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  );
}

export function formatCheckedAt(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return 'Not checked yet';
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (sameLocalDay(date, now)) return `Today, ${time}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameLocalDay(date, yesterday)) return `Yesterday, ${time}`;
  const day = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${day}, ${time}`;
}

export interface DealEndInfo {
  dateLabel: string;
  relativeLabel: string;
  urgent: boolean;
  soon: boolean;
}

export function dealEndInfo(deal: Deal, now: Date = new Date()): DealEndInfo {
  if (!deal.endDate) {
    return { dateLabel: 'End date not listed by source', relativeLabel: '', urgent: false, soon: false };
  }
  const end = new Date(deal.endDate);
  if (!Number.isFinite(end.getTime())) {
    return { dateLabel: 'End date not listed by source', relativeLabel: '', urgent: false, soon: false };
  }
  const startOfDay = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((startOfDay(end) - startOfDay(now)) / 86_400_000);
  const dateLabel = `Ends ${end.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })}`;
  let relativeLabel = '';
  if (days <= 0) relativeLabel = 'Ends today';
  else if (days === 1) relativeLabel = 'Ends tomorrow';
  else if (days <= 6) relativeLabel = `Ends in ${days} days`;
  return { dateLabel, relativeLabel, urgent: days <= 0, soon: days <= 1 };
}

export function dealRequirementTexts(deal: Deal): string[] {
  const out: string[] = [];
  const req = deal.requirements;
  if (req.membership) out.push(req.membership);
  if (req.appCoupon) out.push(`App coupon${req.appName ? ` · ${req.appName}` : ''}`);
  if (req.minQty && req.minQty > 1) out.push(`Must buy ${req.minQty}`);
  return out;
}

export function packagesText(packages: PricedPackLine[]): string {
  return packages.map((pack) => `${pack.units} × ${pack.packLabel}`).join(' + ');
}

export function budgetPeriodLabel(period: Settings['budgetPeriod']): string {
  return period === 'week' ? 'weekly' : 'per-trip';
}

export function skillLabel(skill: number): string {
  if (skill <= 1) return 'Beginner';
  if (skill === 2) return 'Home cook';
  return 'Confident';
}

export function formatDateRange(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
