import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Coffee,
  CookingPot,
  Drumstick,
  Egg,
  Fish,
  Leaf,
  LoaderCircle,
  Minus,
  Plus,
  Salad,
  Sandwich,
  ShieldCheck,
  Soup,
  X,
} from 'lucide-react';
import type { DataMode, Recipe } from '../../shared/types';
import { getStore } from '../../shared/stores';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

// ---------------------------------------------------------------------------
// Brand
// ---------------------------------------------------------------------------

export function LogoMark({ size = 36, onDark = false }: { size?: number; onDark?: boolean }) {
  return (
    <svg
      className="logo-mark"
      width={size}
      height={size}
      viewBox="0 0 44 44"
      role="img"
      aria-label="Tallyfork"
    >
      <rect width="44" height="44" rx="12" fill={onDark ? '#fbf6ea' : '#1e3529'} />
      <g
        stroke={onDark ? '#1e3529' : '#fbf6ea'}
        strokeWidth="3.6"
        strokeLinecap="round"
        fill="none"
      >
        <path d="M13 12.5v19" />
        <path d="M20 12.5v19" />
        <path d="M27 12.5v19" />
        <path d="M9.5 32.5 33.5 11.5" />
      </g>
      <circle cx="33.5" cy="31.5" r="4.2" fill="#e4572e" />
    </svg>
  );
}

export function Logo({ onDark = false, compact = false }: { onDark?: boolean; compact?: boolean }) {
  return (
    <span className={cx('logo', onDark && 'logo--dark', compact && 'logo--compact')}>
      <LogoMark size={compact ? 30 : 38} onDark={onDark} />
      <span className="logo-word">
        Tally<span className="logo-fork">fork</span>
      </span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Store tile + recipe glyph
// ---------------------------------------------------------------------------

export function StoreTile({
  storeId,
  size = 'md',
  className,
}: {
  storeId: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const store = getStore(storeId);
  return (
    <span
      className={cx('store-tile', `store-tile--${size}`, className)}
      style={{ backgroundColor: store.color }}
      aria-hidden="true"
    >
      {store.monogram}
    </span>
  );
}

function glyphKind(recipe: Recipe): 'coffee' | 'egg' | 'sandwich' | 'soup' | 'salad' | 'fish' | 'pot' | 'meat' {
  const n = recipe.name.toLowerCase();
  if (/smoothie|parfait|oats|porridge/.test(n)) return 'coffee';
  if (/pancake|toast|melt|scramble|egg/.test(n)) return 'egg';
  if (/taco|wrap|sandwich|fajita|nachos/.test(n)) return 'sandwich';
  if (/soup|chili|stew|curry/.test(n)) return 'soup';
  if (/salad|slaw|hummus/.test(n)) return 'salad';
  if (/salmon|cod|fish|shrimp|tuna/.test(n)) return 'fish';
  if (/chicken|turkey|beef|steak|pork/.test(n)) return 'meat';
  return 'pot';
}

function hashTone(id: string): number {
  let sum = 0;
  for (let i = 0; i < id.length; i += 1) sum = (sum + id.charCodeAt(i) * (i + 3)) % 8;
  return sum;
}

export function RecipeGlyph({
  recipe,
  size = 'md',
  className,
}: {
  recipe: Recipe;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const kind = glyphKind(recipe);
  const tone = typeof recipe.tone === 'number' ? recipe.tone % 8 : hashTone(recipe.id);
  const iconSize = size === 'sm' ? 22 : size === 'xs' ? 18 : size === 'lg' ? 34 : size === 'xl' ? 42 : 28;
  const icon =
    kind === 'coffee' ? (
      <Coffee size={iconSize} strokeWidth={1.8} />
    ) : kind === 'egg' ? (
      <Egg size={iconSize} strokeWidth={1.8} />
    ) : kind === 'sandwich' ? (
      <Sandwich size={iconSize} strokeWidth={1.8} />
    ) : kind === 'soup' ? (
      <Soup size={iconSize} strokeWidth={1.8} />
    ) : kind === 'salad' ? (
      <Salad size={iconSize} strokeWidth={1.8} />
    ) : kind === 'fish' ? (
      <Fish size={iconSize} strokeWidth={1.8} />
    ) : kind === 'meat' ? (
      <Drumstick size={iconSize} strokeWidth={1.8} />
    ) : (
      <CookingPot size={iconSize} strokeWidth={1.8} />
    );
  return (
    <span className={cx('glyph', `glyph--${size}`, `tone-${tone}`, className)} aria-hidden="true">
      {icon}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Small display atoms
// ---------------------------------------------------------------------------

type BadgeTone = 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'violet' | 'ink' | 'butter';

export function Badge({
  children,
  tone = 'neutral',
  className,
  title,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
  title?: string;
}) {
  return (
    <span className={cx('badge', `badge--${tone}`, className)} title={title}>
      {children}
    </span>
  );
}

export function DataBadge({ mode, short = false }: { mode: DataMode; short?: boolean }) {
  if (mode === 'live') {
    return (
      <span className="data-badge data-badge--live">
        <span className="data-dot" />
        {short ? 'Live' : 'Live · official API'}
      </span>
    );
  }
  if (mode === 'real') {
    return (
      <span className="data-badge data-badge--real">
        <span className="data-dot" />
        {short ? 'Real prices' : 'Real price data'}
      </span>
    );
  }
  if (mode === 'estimate') {
    return (
      <span className="data-badge data-badge--estimate">
        <span className="data-dot" />
        {short ? 'Estimates' : 'Estimates only'}
      </span>
    );
  }
  return (
    <span className="data-badge data-badge--mixed">
      <span className="data-dot" />
      {short ? 'Real + est.' : 'Real prices + estimates'}
    </span>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return <LoaderCircle size={size} className="spin" aria-hidden="true" />;
}

export function SafetyNote({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div className={cx('safety-note', className)}>
      <ShieldCheck size={17} aria-hidden="true" />
      <p>
        {children ??
          'Always check labels. Brands, recipes, and facilities change. We never include a listed allergen in your plan.'}
      </p>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      {icon ? <div className="empty-icon">{icon}</div> : null}
      <h3>{title}</h3>
      {children ? <div className="empty-copy">{children}</div> : null}
      {action ? <div className="empty-action">{action}</div> : null}
    </div>
  );
}

export function Stepper({
  value,
  min,
  max,
  onChange,
  unit,
  ariaLabel,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
  unit?: string;
  ariaLabel: string;
}) {
  return (
    <div className="stepper" role="group" aria-label={ariaLabel}>
      <button
        type="button"
        className="stepper-btn"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={`Decrease ${ariaLabel}`}
      >
        <Minus size={16} />
      </button>
      <span className="stepper-value" aria-live="polite">
        {value}
        {unit ? <small>{unit}</small> : null}
      </span>
      <button
        type="button"
        className="stepper-btn"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label={`Increase ${ariaLabel}`}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={cx('toggle', checked && 'is-on')}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-thumb" />
    </button>
  );
}

export function LeafIcon({ size = 14 }: { size?: number }) {
  return <Leaf size={size} aria-hidden="true" />;
}

// ---------------------------------------------------------------------------
// Bottom sheet / modal
// ---------------------------------------------------------------------------

export function Sheet({
  open,
  onClose,
  title,
  eyebrow,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const appRoot = document.getElementById('root');
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    appRoot?.setAttribute('inert', '');
    const getFocusable = () => {
      const root = sheetRef.current;
      if (!root) return [] as HTMLElement[];
      return Array.from(
        root.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (!focusable.length) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const inside = Boolean(active && sheetRef.current?.contains(active));
      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKey);
    const focusTimer = window.setTimeout(() => {
      if (!sheetRef.current?.contains(document.activeElement)) closeRef.current?.focus();
    }, 40);
    return () => {
      document.body.style.overflow = previousOverflow;
      appRoot?.removeAttribute('inert');
      document.removeEventListener('keydown', handleKey);
      window.clearTimeout(focusTimer);
      if (previousFocus && document.contains(previousFocus)) previousFocus.focus();
    };
  }, [open]);

  if (!open) return null;

  const sheet = (
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={sheetRef}
        className={cx('sheet', `sheet--${size}`)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="sheet-head">
          <div className="sheet-heading">
            {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
            <h2 id={titleId}>{title}</h2>
          </div>
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
        {footer ? <footer className="sheet-foot">{footer}</footer> : null}
      </section>
    </div>
  );
  // Server rendering has no portal target, so return the dialog markup inline.
  if (typeof document === 'undefined') return sheet;
  return createPortal(sheet, document.body);
}

export function BackButton({ onClick, children = 'Back' }: { onClick: () => void; children?: ReactNode }) {
  return (
    <button type="button" className="text-btn" onClick={onClick}>
      <ArrowLeft size={16} />
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Recipe photo (one original photo per dish style)
// ---------------------------------------------------------------------------

export function recipePhotoUrl(picture: Recipe['picture']): string {
  let base = '/';
  try {
    base = import.meta.env.BASE_URL || '/';
  } catch {
    // Outside Vite (for example in Node tests), import.meta.env is undefined.
    base = '/';
  }
  return `${base}recipes/${picture ?? 'skillet'}.jpg`;
}

export function RecipePhoto({
  recipe,
  size = 'card',
  className,
}: {
  recipe: Recipe;
  size?: 'thumb' | 'card' | 'hero';
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={cx('recipe-photo', `recipe-photo--${size}`, failed && 'is-fallback', className)}>
      {failed ? (
        <RecipeGlyph recipe={recipe} size={size === 'hero' ? 'xl' : size === 'thumb' ? 'sm' : 'lg'} />
      ) : (
        <img
          src={recipePhotoUrl(recipe.picture)}
          alt={size === 'hero' ? recipe.name : ''}
          loading={size === 'hero' ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}
