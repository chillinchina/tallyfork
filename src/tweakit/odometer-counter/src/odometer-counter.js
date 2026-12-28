import { FONTS, formatValue, normalize } from "./configuration.js";

// Odometer Counter: a number that rolls up to its value. The count climbs over
// time, smoothly or in jumps, and every digit column chases it on its own
// spring: the ones spin past fastest, each higher place rolls more slowly, and a
// new leading digit rolls in from below as the count reaches it.

const clamp01 = v => Math.max(0, Math.min(1, v));
const STIFFNESS = [15, 12, 10, 9, 8, 7.5, 7, 6.5, 6]; // ones, tens, hundreds…
const instances = new WeakMap();

export function mountOdometerCounter(host, input = {}) {
  if (!host || host.nodeType !== 1) throw new TypeError("mountOdometerCounter needs a host element.");
  instances.get(host)?.destroy();

  const doc = host.ownerDocument, win = doc.defaultView;
  const reducedQuery = win.matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = reducedQuery.matches;
  let options = normalize(input);

  const original = [...host.childNodes];
  original.forEach(node => node.remove());
  const root = doc.createElement("div");
  root.className = "odo";
  const number = doc.createElement("span");
  number.className = "odo__number";
  number.setAttribute("aria-hidden", "true");
  const text = doc.createElement("span");
  text.className = "odo__text";
  root.append(number, text);
  host.append(root);

  let cols = [], seps = [], unit = null, target = 0, startAt = 0, from = 0, to = 0, counting = false;
  let raf = 0, last = 0, destroyed = false, started = false, visible = !("IntersectionObserver" in win);

  // ---------- digits ----------
  function build() {
    const places = Math.max(1, String(Math.max(options.value, options.from)).length);
    number.replaceChildren();
    cols = []; seps = [];
    for (let i = places - 1; i >= 0; i--) {
      const col = doc.createElement("span"); col.className = "odo__col";
      const strip = doc.createElement("span"); strip.className = "odo__strip";
      strip.append(..."01234567890".split("").map(d => { const s = doc.createElement("span"); s.textContent = d; return s; }));
      col.append(strip); number.append(col);
      cols[i] = { el: col, strip, p: 0, v: 0, d: -1, shown: true };
      if (i > 0 && i % 3 === 0) { const sep = doc.createElement("span"); sep.className = "odo__sep"; sep.textContent = ","; number.append(sep); seps[i] = sep; }
    }
    unit = doc.createElement("span"); unit.className = "odo__unit"; number.append(unit);
    style();
  }
  function style() {
    root.style.setProperty("--odo-font", FONTS[options.font]);
    root.style.setProperty("--odo-weight", String(options.fontWeight));
    root.style.setProperty("--odo-size", `${options.fontSize}px`);
    root.style.setProperty("--odo-tracking", `${options.tracking}em`);
    root.style.setProperty("--odo-ink", options.ink);
    root.style.setProperty("--odo-unit", options.unitColor);
    root.dataset.unitStyle = options.unitStyle;
    unit.textContent = options.unit; unit.hidden = !options.unit;
    text.textContent = formatValue(options.value, options);
  }
  // each column chases its share of the count: the ones the whole count, the tens a tenth of it…
  function stepColumns(dt) {
    const s = Math.min(dt, 40) / 1000, z = 1 - options.bounce;
    let moving = false;
    cols.forEach((c, i) => {
      const goal = Math.floor(target / Math.pow(10, i)), w = (STIFFNESS[i] ?? 6) * options.speed;
      if (reduced) { c.p = goal; c.v = 0; }
      else {
        const before = c.p;
        c.v += (w * w * (goal - c.p) - 2 * z * w * c.v) * s; c.p += c.v * s;
        if (options.bounce === 0) c.p = goal >= before ? Math.min(c.p, goal) : Math.max(c.p, goal); // never past the number
      }
      if (Math.abs(goal - c.p) > 1e-3 || Math.abs(c.v) > 1e-3) moving = true; else { c.p = goal; c.v = 0; }
      const d = Math.round((((c.p % 10) + 10) % 10) * 1000) / 1000;
      if (d !== c.d) { c.d = d; c.strip.style.transform = `translateY(${-d}em)`; }
      // no leading zeros: a new place rolls in from below as the count reaches it
      const shown = i === 0 || c.p > 0.4;
      if (shown !== c.shown) { c.shown = shown; c.el.hidden = !shown; if (seps[i]) seps[i].hidden = !shown || !options.grouping; }
    });
    seps.forEach((sep, i) => { if (sep) sep.hidden = !cols[i].shown || !options.grouping; });
    return moving;
  }
  function count(now) {
    if (!counting) return;
    const p = clamp01((now - startAt) / (options.duration * 1000));
    let eased = 1 - (1 - p) * (1 - p);
    if (options.steps > 0) eased = p >= 1 ? 1 : Math.floor(eased * options.steps) / options.steps;
    target = Math.round(from + (to - from) * eased);
    if (p >= 1) counting = false;
  }

  // ---------- the loop ----------
  function frame(now) {
    raf = 0;
    if (destroyed) return;
    const dt = Math.min(64, now - last || 16); last = now;
    count(now);
    const moving = stepColumns(dt);
    root.dataset.state = counting || moving ? "counting" : "settled";
    if (counting || moving) raf = win.requestAnimationFrame(frame);
  }
  function wake() { if (!raf && !destroyed) { last = win.performance.now(); raf = win.requestAnimationFrame(frame); } }
  function start(fromValue = options.from) {
    started = true;
    from = fromValue; to = options.value; startAt = win.performance.now(); counting = true;
    if (reduced) { counting = false; target = to; stepColumns(0); root.dataset.state = "settled"; }
    wake();
  }
  // before it starts, the counter shows where the count begins
  function rest() { target = options.from; cols.forEach((c, i) => { c.p = Math.floor(target / Math.pow(10, i)); c.v = 0; }); stepColumns(0); }

  const onReduced = () => { reduced = reducedQuery.matches; root.dataset.reducedMotion = String(reduced); wake(); };
  reducedQuery.addEventListener("change", onReduced);
  const sighting = "IntersectionObserver" in win ? new win.IntersectionObserver(entries => {
    visible = entries.some(entry => entry.isIntersecting);
    if (visible && !started && options.trigger === "view") start();
  }, { threshold: 0.4 }) : null;
  sighting?.observe(root);

  root.dataset.reducedMotion = String(reduced);
  build(); rest();
  if (options.trigger === "load" || !sighting) start();

  const ready = Promise.resolve();
  const publicHandle = {
    root,
    ready,
    update(next = {}) {
      if (destroyed) return ready;
      const previous = options;
      options = normalize({ ...previous, ...next });
      const places = String(Math.max(options.value, options.from)).length !== String(Math.max(previous.value, previous.from)).length;
      if (places) { build(); rest(); if (started) start(); }
      else {
        style();
        if (previous.from !== options.from || previous.duration !== options.duration || previous.steps !== options.steps) { rest(); if (started) start(); }
        else if (previous.value !== options.value && started) start(target); // roll on from where it is
      }
      if (!started && options.trigger === "load") start();
      stepColumns(0); wake();
      return ready;
    },
    replay() { if (destroyed) return; rest(); start(); },
    set(value) { if (destroyed) return; this.update({ value }); if (!started) start(); },
    getState() {
      return {
        mounted: !destroyed, ready: true, status: counting ? "counting" : started ? "settled" : "waiting", started, reducedMotion: reduced,
        value: options.value, displayed: target, places: cols.length, rolling: root.dataset.state === "counting",
        columns: cols.map(c => Math.round(c.p * 1000) / 1000).reverse(), text: text.textContent, options: structuredClone(options),
      };
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      win.cancelAnimationFrame(raf); sighting?.disconnect();
      reducedQuery.removeEventListener("change", onReduced);
      root.remove();
      host.append(...original);
      instances.delete(host);
    },
  };
  instances.set(host, publicHandle);
  return publicHandle;
}
