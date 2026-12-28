import { normalize, selectedMedia } from './configuration.js';

const mounted = new WeakMap();
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const radians = Math.PI / 180;

/** A bounded spring trail. The host owns its dimensions; no global pointer listener. */
export function mountElasticImageTrail(host, input = {}) {
  if (!host?.ownerDocument || host.nodeType !== 1) throw new TypeError('An image trail host element is required.');
  mounted.get(host)?.destroy();
  const doc = host.ownerDocument, win = doc.defaultView;
  const original = [...host.childNodes];
  const stage = doc.createElement('div'), status = doc.createElement('p');
  stage.className = 'eit'; stage.tabIndex = 0;
  stage.setAttribute('role', 'group');
  const hostLabel = host.getAttribute('aria-label'), hostLabelledBy = host.getAttribute('aria-labelledby');
  status.className = 'eit__status'; status.setAttribute('role', 'status');
  stage.append(status); host.replaceChildren(stage);

  let options = normalize(input), records = [], images = [], pool = [], cards = [];
  let disposed = false, imagesReady = false, loadError = '', visible = true;
  let loader, pending, requestedMedia = '', generation = 0;
  let frame = 0, previousTime = 0, idleTimer = 0, frameCount = 0, spawned = 0, sequence = 0;
  let width = 0, height = 0, cardWidth = 0, cardHeight = 0, fit = 1;
  let pointer = null, distance = 0, activePointer = null, resting = false;
  const reduced = win.matchMedia('(prefers-reduced-motion: reduce)');
  const events = new win.AbortController();
  const listen = (target, name, callback) => target.addEventListener(name, callback, { signal: events.signal });
  const now = () => win.performance.now();

  function stop() { win.cancelAnimationFrame(frame); frame = 0; previousTime = 0; }
  function resetPointer() { pointer = null; distance = 0; }
  function releasePointer() {
    const id = activePointer; activePointer = null;
    if (id !== null && stage.hasPointerCapture?.(id)) stage.releasePointerCapture(id);
    resetPointer();
  }
  function clearCards() {
    stop(); win.clearTimeout(idleTimer); idleTimer = 0; resting = false;
    cards.forEach(card => { card.node.hidden = true; }); cards = [];
  }
  function clear() { clearCards(); releasePointer(); }
  function wake() {
    if (!disposed && !resting && !frame && cards.length && visible && width > 0 && height > 0 && !doc.hidden && !reduced.matches) frame = win.requestAnimationFrame(animate);
  }
  function resize() {
    const nextWidth = stage.clientWidth, nextHeight = stage.clientHeight;
    if (width !== nextWidth || height !== nextHeight) clear();
    width = nextWidth; height = nextHeight;
    fit = Math.min(1, width / (options.cardWidth * 2.2), height / (options.cardHeight * 2.2));
    cardWidth = options.cardWidth * fit; cardHeight = options.cardHeight * fit;
    stage.style.touchAction = options.touchMode === 'page' ? 'pan-y pinch-zoom' : 'none';
    if (hostLabelledBy) stage.setAttribute('aria-labelledby', hostLabelledBy);
    else stage.setAttribute('aria-label', hostLabel || options.strings.name);
    stage.setAttribute('aria-description', options.strings.instructions);
    pool.forEach(({ node }) => { node.style.width = `${cardWidth}px`; node.style.height = `${cardHeight}px`; });
    paint();
    if (resting || !cards.length) showRestingTrail();
  }
  function makePool() {
    clear();
    pool.forEach(({ node }) => node.remove());
    pool = Array.from({ length: options.trailLength }, () => {
      const node = doc.createElement('div'), image = doc.createElement('img');
      node.className = 'eit__card'; node.hidden = true;
      node.setAttribute('aria-hidden', 'true');
      image.alt = ''; image.draggable = false;
      node.append(image); stage.append(node);
      return { node, image };
    });
    resize();
  }

  function spawn(x, y, vx, vy, time) {
    if (reduced.matches) { cards.forEach(card => { card.node.hidden = true; }); cards = []; }
    const slot = cards.length === pool.length ? cards.shift() : pool.find(item => !cards.some(card => card.node === item.node));
    const index = sequence++ % images.length;
    const speed = Math.hypot(vx, vy), energy = Math.min(1, speed / 1800);
    const dx = speed ? vx / speed : 1, dy = speed ? vy / speed : 0;
    const lag = (7 + energy * 35) * fit * options.elasticity;
    const motion = reduced.matches ? 0 : 1;
    const card = { ...slot, index, born: time, anchorX: x, anchorY: y,
      x: x - dx * lag * motion, y: y - dy * lag * motion,
      vx: vx * (.12 + options.elasticity * .26) * motion, vy: vy * (.12 + options.elasticity * .26) * motion,
      axis: Math.atan2(dy, dx) / radians,
      stretch: 1 + energy * (.08 + options.elasticity * .65) * motion, stretchVelocity: 0,
      tilt: (dx * .55 + dy * .8) * options.rotation * energy * motion, tiltVelocity: 0,
      scale: reduced.matches ? 1 : .88, scaleVelocity: 0, opacity: reduced.matches ? 1 : .05, blur: 0,
    };
    card.image.src = images[index].src;
    card.node.hidden = false; stage.append(card.node);
    cards.push(card); spawned++;
    if (reduced.matches) {
      // One still image in the centre: no moving pursuit, stretch, blur or rotation.
      card.x = width / 2; card.y = height / 2; card.axis = 0;
      win.clearTimeout(idleTimer);
      idleTimer = win.setTimeout(() => {
        idleTimer = 0; showRestingTrail();
      }, 2400 / options.fadeSpeed);
    }
    paint(); wake();
  }

  // A still trail keeps the product visible before input and after motion has
  // settled. It uses the same decoded images, pool and paint path, with no idle
  // animation loop. Pointer/keyboard input immediately takes over the pool.
  function showRestingTrail() {
    if (disposed || !imagesReady || !visible || doc.hidden || !width || !height) return;
    const nextImage = sequence, placed = spawned;
    clearCards(); resting = true; sequence = 0;
    const count = reduced.matches ? 1 : Math.min(5, images.length, pool.length);
    const step = Math.min(cardWidth * .72, Math.max(0, (width - cardWidth - 32) / Math.max(1, count - 1)));
    for (let index = 0; index < count; index++) {
      const offset = index - (count - 1) / 2;
      spawn(width / 2 + offset * step, height / 2 + Math.abs(offset) * cardHeight * .045, 0, 0, now());
      const card = cards.at(-1);
      card.scale = 1; card.opacity = 1; card.tilt = reduced.matches ? 0 : offset * options.rotation * .18;
    }
    win.clearTimeout(idleTimer); idleTimer = 0; sequence = nextImage; spawned = placed;
    paint();
  }

  // Carry unspent path length across events, and interpolate every crossing.
  // A stationary pointer never creates a card; event frequency cannot add cards.
  function moveTo(x, y, time = now()) {
    if (disposed || !imagesReady || !visible || doc.hidden || !width || !height) return;
    if (![x, y, time].every(Number.isFinite)) return;
    x = clamp(x, 0, width); y = clamp(y, 0, height);
    if (!pointer) { pointer = { x, y, time }; return; }
    const dx = x - pointer.x, dy = y - pointer.y, travel = Math.hypot(dx, dy);
    const elapsed = Math.max(8, time - pointer.time) / 1000;
    const speed = Math.min(2200, travel / elapsed);
    const vx = travel ? dx / travel * speed : 0, vy = travel ? dy / travel * speed : 0;
    const spacing = Math.max(8, options.spacing * fit);
    let crossing = spacing - distance;
    // Bound a large jump to the visible pool while preserving its final path phase.
    const crossings = Math.max(0, Math.floor((travel + distance + 1e-7) / spacing));
    if (crossings > pool.length) crossing += (crossings - pool.length) * spacing;
    for (; crossing <= travel + 1e-7 && travel > 0; crossing += spacing) {
      if (resting) clearCards();
      const fraction = clamp(crossing / travel, 0, 1);
      spawn(pointer.x + dx * fraction, pointer.y + dy * fraction, vx, vy, time);
    }
    distance = (distance + travel) % spacing;
    if (distance < 1e-7 || spacing - distance < 1e-7) distance = 0;
    pointer = { x, y, time };
  }
  function sample(event) {
    if (event.pointerType === 'touch' && options.touchMode === 'page') return;
    if (!event.isPrimary || (event.pointerType !== 'mouse' && activePointer !== event.pointerId)) return;
    if (activePointer !== null && activePointer !== event.pointerId) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const coalesced = event.getCoalescedEvents?.();
    for (const point of coalesced?.length ? coalesced : [event]) {
      moveTo((point.clientX - rect.left) * width / rect.width, (point.clientY - rect.top) * height / rect.height, point.timeStamp);
    }
  }
  function key(event) {
    if (event.key === 'Escape') { event.preventDefault(); clear(); return; }
    const direction = { ArrowRight: [1,0], ArrowLeft: [-1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }[event.key];
    if (!direction || !imagesReady) return;
    event.preventDefault();
    const spacing = Math.max(8, options.spacing * fit);
    const origin = pointer || { x: width / 2, y: height / 2 };
    const x = origin.x + direction[0] * spacing, y = origin.y + direction[1] * spacing;
    const time = now();
    if (x < 0 || x > width || y < 0 || y > height) resetPointer();
    if (!pointer) moveTo(width / 2, height / 2, time - 100);
    else pointer.time = time - 100;
    moveTo(pointer.x + direction[0] * spacing, pointer.y + direction[1] * spacing, time);
    status.textContent = records[cards.at(-1)?.index]?.alt || '';
  }

  // Feed a fixed path and velocity through the same distance sampler. All cards
  // are born now, so repeat clicks compare settings without stale age or timers.
  function sampleTrail() {
    if (disposed || !imagesReady || !visible || doc.hidden || !width || !height) return;
    clear(); sequence = 0;
    const time = now();
    for (let index = 0; index <= 64; index++) {
      const t = index / 64;
      if (pointer) pointer.time = time - 16;
      moveTo(width * (.15 + .7 * t), height * (.5 + .24 * Math.sin(t * Math.PI * 2)), time);
    }
    resetPointer();
  }

  function spring(card, key, target, stiffness, damping, dt) {
    const velocity = `${key}Velocity`;
    card[velocity] += ((target - card[key]) * stiffness - damping * card[velocity]) * dt;
    card[key] += card[velocity] * dt;
  }
  function animate(time) {
    frame = 0;
    if (disposed || resting || doc.hidden || !visible || reduced.matches) return;
    const elapsed = previousTime ? clamp((time - previousTime) / 1000, 0, .05) : 1 / 60;
    previousTime = time; frameCount++;
    cards = cards.filter(card => {
      if (time - card.born < 2400 / options.fadeSpeed) return true;
      card.node.hidden = true; return false;
    });
    const stiffness = 250 - options.elasticity * 140;
    const damping = 2 * Math.sqrt(stiffness) * (1 - options.elasticity * .57);
    const steps = Math.max(1, Math.ceil(elapsed * 120)), dt = elapsed / steps;
    for (let step = 0; step < steps; step++) {
      // Newest first: a neighbour's displacement gently pulls the preceding card,
      // preserving the path while transmitting motion along the spring chain.
      for (let index = cards.length - 1; index >= 0; index--) {
        const card = cards[index], next = cards[index + 1];
        const coupling = .22 * options.elasticity;
        const targetX = card.anchorX + (next ? (next.x - next.anchorX) * coupling : 0);
        const targetY = card.anchorY + (next ? (next.y - next.anchorY) * coupling : 0);
        card.vx += ((targetX - card.x) * stiffness - damping * card.vx) * dt;
        card.vy += ((targetY - card.y) * stiffness - damping * card.vy) * dt;
        card.x += card.vx * dt; card.y += card.vy * dt;
        const rank = (cards.length - 1 - index) / Math.max(1, options.trailLength - 1);
        const age = (time - card.born) * options.fadeSpeed / 2400;
        const fade = clamp((age - .3) / .7, 0, 1);
        spring(card, 'stretch', 1, stiffness, damping, dt);
        spring(card, 'tilt', 0, stiffness, damping, dt);
        spring(card, 'scale', 1 - rank * .42 - fade * .18, 180, 24, dt);
        const entry = clamp((time - card.born) / 90, 0, 1);
        card.opacity += (entry * (1 - rank * .76) * (1 - fade) ** 2 - card.opacity) * (1 - Math.exp(-24 * dt));
        card.blur = rank * 1.25 + fade * .6;
      }
    }
    paint();
    if (cards.length) wake(); else { previousTime = 0; showRestingTrail(); }
  }
  function paint() {
    for (const card of cards) {
      card.image.style.objectPosition = `${options.imageCropX[card.index]}% ${options.imageCropY[card.index]}%`;
      card.image.style.borderRadius = `${options.corners * fit}px`;
      const stretch = clamp(card.stretch, .8, 1.8), squash = 1 / Math.sqrt(stretch);
      const scale = clamp(card.scale, .2, 1.1), axis = card.axis * radians, angle = (card.tilt - card.axis) * radians;
      const ca = Math.cos(axis), sa = Math.sin(axis), cb = Math.cos(angle), sb = Math.sin(angle);
      const a = (ca * stretch * cb - sa * squash * sb) * scale;
      const b = (sa * stretch * cb + ca * squash * sb) * scale;
      const c = (-ca * stretch * sb - sa * squash * cb) * scale;
      const d = (-sa * stretch * sb + ca * squash * cb) * scale;
      const insetX = (Math.abs(a) * cardWidth + Math.abs(c) * cardHeight) / 2 + 4;
      const insetY = (Math.abs(b) * cardWidth + Math.abs(d) * cardHeight) / 2 + 4;
      const x = clamp(card.x, Math.min(width / 2, insetX), Math.max(width / 2, width - insetX));
      const y = clamp(card.y, Math.min(height / 2, insetY), Math.max(height / 2, height - insetY));
      card.node.style.transform = `translate3d(${x - cardWidth / 2}px,${y - cardHeight / 2}px,0) matrix(${a},${b},${c},${d},0,0)`;
      card.node.style.opacity = String(clamp(card.opacity, 0, 1));
      card.node.style.filter = card.blur > .01 ? `blur(${card.blur}px)` : 'none';
    }
  }

  function decode(record, signal) {
    return new Promise((resolve, reject) => {
      const image = new win.Image(); let finished = false;
      const finish = error => {
        if (finished) return;
        finished = true; win.clearTimeout(timer); signal.removeEventListener('abort', abort);
        image.onload = image.onerror = null;
        if (error) { image.removeAttribute('src'); reject(error); } else resolve(image);
      };
      const abort = () => finish(new win.DOMException('Image loading cancelled.', 'AbortError'));
      const timer = win.setTimeout(() => finish(new Error('An image took too long to load. Retry or choose another image.')), 15000);
      image.onload = () => image.decode().then(() => finish(), () => finish(new Error('An image could not be decoded.')));
      image.onerror = () => finish(new Error('An image could not load. Retry or choose another image.'));
      signal.addEventListener('abort', abort, { once: true }); image.src = record.src;
    });
  }
  function loadMedia() {
    const nextRecords = selectedMedia(options), signature = JSON.stringify(nextRecords.map(record => record.src));
    if (signature === requestedMedia && (imagesReady || !loadError)) { if (imagesReady) records = nextRecords; return pending; }
    requestedMedia = signature; imagesReady = false; loadError = ''; status.textContent = '';
    loader?.abort(); loader = new win.AbortController();
    const revision = ++generation;
    pending = Promise.all(nextRecords.map(record => decode(record, loader.signal))).then(loaded => {
      if (disposed || revision !== generation) return getState();
      clear(); images = loaded; records = selectedMedia(options); sequence = 0; imagesReady = true; showRestingTrail();
      return getState();
    }).catch(error => {
      if (disposed || revision !== generation) return getState();
      loadError = error.message; status.textContent = loadError; throw error;
    });
    pending.catch(() => {}); return pending;
  }
  function getState() {
    return { ...structuredClone(options), ready: imagesReady, loadError, mounted: !disposed,
      reducedMotion: reduced.matches, visible, resting, animating: Boolean(frame), frameCount, spawned,
      status: loadError ? 'error' : imagesReady ? 'ready' : 'loading',
      width, height, renderedCardWidth: cardWidth, renderedCardHeight: cardHeight, poolSize: pool.length,
      cards: cards.map(({ index, anchorX, anchorY, x, y, vx, vy, stretch, tilt, scale, opacity, blur }) => ({ index, anchorX, anchorY, x, y, vx, vy, stretch, tilt, scale, opacity, blur })),
    };
  }
  function update(value = {}) {
    if (disposed) return Promise.resolve(getState());
    const previous = options; options = normalize({ ...options, ...value });
    if (previous.trailLength !== options.trailLength) makePool();
    if (previous.touchMode !== options.touchMode) releasePointer();
    if (previous.spacing !== options.spacing) resetPointer();
    resize(); wake(); return loadMedia();
  }

  makePool();
  listen(stage, 'pointermove', sample);
  listen(stage, 'pointerdown', event => {
    if (event.pointerType === 'touch' && options.touchMode === 'page') return;
    if (!event.isPrimary || event.button !== 0 || activePointer !== null) return;
    activePointer = event.pointerId; resetPointer();
    stage.setPointerCapture(event.pointerId); stage.focus({ preventScroll: true }); sample(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(stage, type, event => { if (event.pointerId === activePointer) releasePointer(); });
  listen(stage, 'pointerleave', () => { if (activePointer === null) resetPointer(); });
  listen(stage, 'keydown', key);
  listen(stage, 'blur', resetPointer);
  listen(reduced, 'change', () => { clear(); showRestingTrail(); });
  listen(doc, 'visibilitychange', () => { if (doc.hidden) clear(); else showRestingTrail(); });
  const resizeObserver = new win.ResizeObserver(resize); resizeObserver.observe(stage);
  const intersection = new win.IntersectionObserver(entries => {
    visible = entries[0]?.isIntersecting ?? true;
    if (!visible) clear(); else if (!cards.length) showRestingTrail();
  });
  intersection.observe(stage);
  const controller = {
    get ready() { return pending; }, getState, update, clear, sampleTrail,
    destroy() {
      if (disposed) return;
      disposed = true; generation++; clear(); loader?.abort();
      resizeObserver.disconnect(); intersection.disconnect(); events.abort();
      pool.forEach(({ image }) => image.removeAttribute('src'));
      pool = []; cards = []; images = []; records = [];
      host.replaceChildren(...original); mounted.delete(host);
    },
  };
  mounted.set(host, controller); loadMedia(); return controller;
}
