import { normalize } from './configuration.js';
import { paintTerrain, sampleTerrain } from './terrain.js';

export function mountInwardContours(host, initialOptions = {}) {
  if (!host?.ownerDocument?.defaultView || host.nodeType !== 1) throw new TypeError('A host element is required.');
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  const root = doc.createElement('div');
  root.className = 'inward-contours';
  root.setAttribute('aria-hidden', 'true');
  const canvas = doc.createElement('canvas');
  canvas.className = 'inward-contours__canvas';
  root.append(canvas);
  const ctx = canvas.getContext('2d', { alpha: false });
  const motion = win.matchMedia('(prefers-reduced-motion: reduce)');
  const contrast = win.matchMedia('(forced-colors: active)');
  const events = new win.AbortController();
  const { signal } = events;
  let options = normalize(initialOptions);
  let mesh = null;
  let width = 0, height = 0, elapsed = 0;
  let frame = 0, previous = null;
  let paused = false, inView = true, destroyed = false;
  if (!ctx) {
    canvas.remove();
    root.style.backgroundColor = options.backgroundColor;
  }
  host.append(root);

  function draw() {
    if (mesh && ctx) paintTerrain(ctx, mesh, width, height, options, elapsed);
  }

  function canAnimate() {
    return Boolean(!destroyed && mesh && inView && !doc.hidden && !contrast.matches && !paused && !motion.matches && options.speed > 0);
  }

  function tick(now) {
    frame = 0;
    if (!canAnimate()) {
      previous = null;
      return;
    }
    if (previous !== null) {
      elapsed += Math.min((now - previous) / 1000, 0.064) * options.speed / 100;
      draw();
    }
    previous = now;
    frame = win.requestAnimationFrame(tick);
  }

  function syncClock() {
    if (canAnimate()) {
      if (!frame) frame = win.requestAnimationFrame(tick);
    } else {
      if (frame) win.cancelAnimationFrame(frame);
      frame = 0;
      previous = null;
    }
  }

  function measure(rebuild = false) {
    if (destroyed) return;
    const box = root.getBoundingClientRect();
    const resized = width !== box.width || height !== box.height;
    width = box.width;
    height = box.height;
    if (!ctx || !width || !height) {
      mesh = null;
      syncClock();
      return;
    }
    const dpr = Math.min(Math.max(1.5, win.devicePixelRatio || 1), 2, Math.sqrt(3200000 / (width * height)));
    const pixelsWide = Math.max(1, Math.round(width * dpr));
    const pixelsHigh = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
    }
    ctx.setTransform(pixelsWide / width, 0, 0, pixelsHigh / height, 0, 0);
    if (resized || rebuild || !mesh) mesh = sampleTerrain(width, height, options.zoom, options.intensity);
    draw();
    syncClock();
  }

  const resize = win.ResizeObserver ? new win.ResizeObserver(() => measure()) : null;
  const intersection = win.IntersectionObserver ? new win.IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncClock();
  }) : null;
  resize?.observe(root);
  intersection?.observe(root);
  win.addEventListener('resize', () => measure(), { signal });
  doc.addEventListener('visibilitychange', syncClock, { signal });
  motion.addEventListener('change', syncClock, { signal });
  contrast.addEventListener('change', syncClock, { signal });
  measure();

  function getState() {
    return { options: { ...options }, width, height, elapsed, paused, running: canAnimate(),
      reducedMotion: motion.matches, renderer: ctx ? 'canvas' : 'ground', destroyed };
  }

  return {
    root, ready: Promise.resolve(),
    async update(changes = {}) {
      if (destroyed) throw new Error('Inward Contours has been destroyed.');
      const next = normalize({ ...options, ...changes });
      const rebuild = next.intensity !== options.intensity || next.zoom !== options.zoom;
      options = next;
      if (!ctx) root.style.backgroundColor = options.backgroundColor;
      measure(rebuild);
      return getState();
    },
    pause() {
      paused = true;
      syncClock();
    },
    play() {
      paused = false;
      syncClock();
    },
    getState,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      syncClock();
      events.abort();
      resize?.disconnect();
      intersection?.disconnect();
      mesh = null;
      root.remove();
    },
  };
}
