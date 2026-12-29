/**
 * React wrappers for the six Tweakit effects used on the public homepage and
 * on the app's loading screens. Each effect is the Vanilla package copied to
 * src/tweakit/<name>/ (its image slots point at the dish photos in
 * public/recipes and public/compare), mounted into a host element and torn
 * down when React unmounts it.
 */
import { useEffect, useRef, type DependencyList, type RefObject } from 'react';
import type { Recipe } from '../../shared/types';
import { cx, recipePhotoUrl } from './Ui';

import satinOrbOptions from '../tweakit/satin-orb/satin-orb.options.js';
import { mountSatinOrb } from '../tweakit/satin-orb/src/satin-orb.js';
import '../tweakit/satin-orb/src/styles.css';

import inwardContoursOptions from '../tweakit/inward-contours/inward-contours.options.js';
import { mountInwardContours } from '../tweakit/inward-contours/src/inward-contours.js';
import '../tweakit/inward-contours/src/styles.css';

import odometerOptions from '../tweakit/odometer-counter/odometer-counter.options.js';
import { mountOdometerCounter } from '../tweakit/odometer-counter/src/odometer-counter.js';
import '../tweakit/odometer-counter/src/styles.css';

import compareOptions from '../tweakit/before-after-compare/before-after-compare.options.js';
import { mountBeforeAfterCompare } from '../tweakit/before-after-compare/src/before-after-compare.js';
import '../tweakit/before-after-compare/src/styles.css';

import trailOptions from '../tweakit/elastic-image-trail/elastic-image-trail.options.js';
import { mountElasticImageTrail } from '../tweakit/elastic-image-trail/src/elastic-image-trail.js';
import '../tweakit/elastic-image-trail/src/styles.css';

import wordmorrowOptions from '../tweakit/wordmorrow/wordmorrow.options.js';
import { mountWordmorrow } from '../tweakit/wordmorrow/src/wordmorrow.js';
import '../tweakit/wordmorrow/src/styles.css';

type EffectHandle = { destroy?: () => void; ready?: unknown } | null | undefined;

/** Mount one effect into a fresh host. Cleanup always runs, even in StrictMode. */
function useTweakEffect(
  create: (host: HTMLDivElement) => EffectHandle,
  deps: DependencyList,
): RefObject<HTMLDivElement | null> {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let handle: EffectHandle = null;
    try {
      handle = create(host);
      Promise.resolve(handle?.ready).catch(() => {});
    } catch (error) {
      // A blocked canvas must never take the page down with it.
      console.warn('A visual effect could not start.', error);
    }
    return () => {
      try {
        handle?.destroy?.();
      } catch {
        // The host is already gone.
      }
    };
    // The caller passes the exact inputs that require a new mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return hostRef;
}

export type EffectDish = { photo: Recipe['picture']; alt: string };

/** Absolute URL for a dish photo so every image check accepts it under any base path. */
function dishUrl(photo: Recipe['picture']): string {
  return new URL(recipePhotoUrl(photo), document.baseURI).href;
}

/** Absolute URL for a Compare foods photo in public/recipes or public/compare. */
function compareUrl(photo: string, dir: 'recipes' | 'compare' = 'recipes'): string {
  const base = import.meta.env.BASE_URL || '/';
  return new URL(`${base}${dir}/${photo}.jpg`, document.baseURI).href;
}

// ---------------------------------------------------------------------------
// 1. Satin Orb — loading and status indicator
// ---------------------------------------------------------------------------

export function SatinOrbLoader({
  label,
  size,
  className,
}: {
  /** Overrides the configured "Building your plan…" caption. Keep to 20 characters. */
  label?: string;
  size?: number;
  className?: string;
}) {
  const hostRef = useTweakEffect(
    (host) =>
      mountSatinOrb(host, {
        ...satinOrbOptions,
        ...(label ? { readout: 'custom', label } : {}),
        ...(size ? { size } : {}),
      }),
    [label, size],
  );
  return <div ref={hostRef} className={cx('satin-orb-mount tk-orb', className)} />;
}

// ---------------------------------------------------------------------------
// 2. Inward Contours — animated background (fills its positioned parent)
// ---------------------------------------------------------------------------

export function ContourField() {
  const hostRef = useTweakEffect((host) => mountInwardContours(host, { ...inwardContoursOptions }), []);
  return <div ref={hostRef} className="tk-contours" aria-hidden="true" />;
}

// ---------------------------------------------------------------------------
// 3. Odometer Counter — rolling number (sized by CSS through --odo-size)
// ---------------------------------------------------------------------------

export function CountUp({ value }: { value: number }) {
  const hostRef = useTweakEffect(
    (host) => mountOdometerCounter(host, { ...odometerOptions, value }),
    [value],
  );
  return <div ref={hostRef} className="tk-odo" />;
}

// ---------------------------------------------------------------------------
// 4. Before / After Compare — compare two dishes
// ---------------------------------------------------------------------------

type CompareDish = { photo: string; alt: string; label: string; dir?: 'recipes' | 'compare' };

export function FoodCompare({
  before,
  after,
  className,
}: {
  before: CompareDish;
  after: CompareDish;
  className?: string;
}) {
  const hostRef = useTweakEffect(
    (host) =>
      mountBeforeAfterCompare(host, {
        ...compareOptions,
        // Let the stage keep its 8:5 ratio at any width instead of a fixed 780 × 520 box.
        frameWidth: null,
        frameHeight: null,
        before: { ...compareOptions.before, src: compareUrl(before.photo, before.dir), alt: before.alt, label: before.label },
        after: { ...compareOptions.after, src: compareUrl(after.photo, after.dir), alt: after.alt, label: after.label },
      }),
    [before.photo, before.dir, before.alt, before.label, after.photo, after.dir, after.alt, after.label],
  );
  return <div ref={hostRef} className={cx('tk-compare', className)} />;
}

// ---------------------------------------------------------------------------
// 5. Elastic Image Trail — cursor trail of dish photos
// ---------------------------------------------------------------------------

export function DishTrail({
  dishes,
  name = 'Dish photos from the recipe box',
  className,
}: {
  dishes: EffectDish[];
  name?: string;
  className?: string;
}) {
  const photoKey = dishes.map((dish) => dish.photo).join('|');
  const altKey = dishes.map((dish) => dish.alt).join('|');
  const hostRef = useTweakEffect(
    (host) =>
      mountElasticImageTrail(host, {
        ...trailOptions,
        // Touch screens keep normal page scrolling; a mouse or arrow keys drive the trail.
        touchMode: window.matchMedia('(pointer: coarse)').matches ? 'page' : trailOptions.touchMode,
        imageCount: dishes.length,
        imageUrls: dishes.map((dish) => dishUrl(dish.photo)),
        imageAlt: dishes.map((dish) => dish.alt),
        strings: { ...trailOptions.strings, name },
      }),
    [photoKey, altKey, name],
  );
  return <div ref={hostRef} className={cx('tk-trail', className)} aria-label={name} />;
}

// ---------------------------------------------------------------------------
// 6. Wordmorrow — text emergence for the hero headline
// ---------------------------------------------------------------------------

export function EmergeHeadline({ className }: { className?: string }) {
  const hostRef = useTweakEffect((host) => {
    const handle = mountWordmorrow(host, { ...wordmorrowOptions });
    // Drop the asset's labelled group wrapper so the page heading stands on its own.
    const root = host.querySelector('.wordmorrow');
    root?.removeAttribute('role');
    root?.removeAttribute('aria-label');
    return handle;
  }, []);
  return (
    <div ref={hostRef} className={cx('tk-headline', className)}>
      {/* Shown only if the effect cannot start; Wordmorrow swaps this text for its animated copy. */}
      <h1 className="home-h1-fallback">
        Plan the week.
        <br />
        Price the list.
        <br />
        Cook it your way.
      </h1>
    </div>
  );
}
