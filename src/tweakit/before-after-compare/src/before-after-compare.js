// Canonical runtime for the persistent aligned-media comparison.
import {
  beforeAfterCompareConfigurationDefaults,
  beforeAfterCompareRuntimeOptions,
  normalizeCompareUpload,
} from "./configuration.js";

const mountedRoots = new WeakMap();
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
let instanceCounter = 0;

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function finiteNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function safeText(value, fallback, maximum = 160) {
  if (typeof value !== "string") return fallback;
  const normalized = value.trim().replace(/\s+/g, " ").slice(0, maximum);
  return normalized || fallback;
}

function safeColor(value, fallback) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase()
    : fallback;
}

// Both layers are plain image elements; nothing reads their pixels, so an image from
// another origin needs no CORS permission.
function safeSource(value, fallback, label) {
  const source = typeof value === "string" ? value.trim() : fallback;
  if (!source || CONTROL_CHARACTERS.test(source) || source.includes("\\") || source.startsWith("//")) {
    throw new TypeError(`${label} media source is not a safe image URL.`);
  }
  if (normalizeCompareUpload(source)) return source;
  const url = new URL(source, document.baseURI);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new TypeError(`${label} media source must be an HTTP(S) URL without credentials or a raster upload.`);
  }
  return url.href;
}

function normalizeMedia(value, fallback, label) {
  const input = value && typeof value === "object" ? value : {};
  return {
    src: safeSource(input.src, fallback.src, label),
    label: safeText(input.label, fallback.label, 48),
    alt: safeText(input.alt, fallback.alt, 240),
  };
}

function normalizeOptions(input = {}, fallback) {
  const edgeInset = clamp(Math.round(finiteNumber(input.edgeInset, fallback.edgeInset)), 0, 20);
  const position = clamp(
    finiteNumber(input.position, fallback.position),
    edgeInset,
    100 - edgeInset,
  );
  return {
    frameWidth: input.frameWidth == null ? null : clamp(finiteNumber(input.frameWidth, 800), 160, 1600),
    frameHeight: input.frameHeight == null ? null : clamp(finiteNumber(input.frameHeight, 500), 160, 1000),
    corners: clamp(finiteNumber(input.corners ?? fallback.corners, fallback.corners), 0, 160),
    backdropColor: safeColor(input.backdropColor, fallback.backdropColor),
    position,
    edgeInset,
    keyboardStep: clamp(Math.round(finiteNumber(input.keyboardStep, fallback.keyboardStep)), 1, 10),
    dividerOrientation: ["vertical-divider", "horizontal-divider"].includes(input.dividerOrientation)
      ? input.dividerOrientation
      : fallback.dividerOrientation,
    mediaFit: ["cover", "contain"].includes(input.mediaFit) ? input.mediaFit : fallback.mediaFit,
    sharedFocalX: clamp(finiteNumber(input.sharedFocalX, fallback.sharedFocalX), 0, 1),
    sharedFocalY: clamp(finiteNumber(input.sharedFocalY, fallback.sharedFocalY), 0, 1),
    handleSize: clamp(Math.round(finiteNumber(input.handleSize, fallback.handleSize)), 36, 76),

    narrowPolicy: ["keep", "force-vertical", "stacked"].includes(input.narrowPolicy)
      ? input.narrowPolicy
      : fallback.narrowPolicy,
    narrowBreakpoint: clamp(Math.round(finiteNumber(input.narrowBreakpoint, fallback.narrowBreakpoint)), 480, 900),
    dividerTreatment: ["line", "pill", "high-contrast"].includes(input.dividerTreatment)
      ? input.dividerTreatment
      : fallback.dividerTreatment,
    accent: safeColor(input.accent, fallback.accent),
    before: normalizeMedia(input.before, fallback.before, "Before"),
    after: normalizeMedia(input.after, fallback.after, "After"),
  };
}

const defaultRuntimeOptions = beforeAfterCompareRuntimeOptions(beforeAfterCompareConfigurationDefaults);

export const beforeAfterCompareDefaults = deepFreeze(defaultRuntimeOptions);

function snapshotRoot(root) {
  return {
    attributes: [...root.attributes].map(({ name, value }) => [name, value]),
    innerHTML: root.innerHTML,
  };
}

function restoreRoot(root, snapshot) {
  [...root.attributes].forEach(({ name }) => root.removeAttribute(name));
  snapshot.attributes.forEach(([name, value]) => root.setAttribute(name, value));
  root.innerHTML = snapshot.innerHTML;
}

function makeElement(tag, className, text = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function preloadImage(media) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = async () => {
      try {
        await image.decode?.();
      } catch {
        // A completed load still provides valid image dimensions for comparison.
      }
      resolve({
        media,
        naturalWidth: Math.max(1, image.naturalWidth),
        naturalHeight: Math.max(1, image.naturalHeight),
      });
    };
    image.onerror = () => reject(new Error(`${media.label} media could not be decoded.`));
    image.src = media.src;
  });
}

export class NTBeforeAfterCompare {
  constructor(root, options = {}) {
    if (!(root instanceof HTMLElement)) {
      throw new TypeError("Before / After Compare requires an HTMLElement mount.");
    }
    if (mountedRoots.has(root)) {
      throw new Error("Before / After Compare is already mounted on this element.");
    }

    this.root = root;
    this.snapshot = snapshotRoot(root);
    this.options = normalizeOptions(options, beforeAfterCompareDefaults);
    this.desiredMedia = {
      before: this.options.before,
      after: this.options.after,
    };
    this.position = this.options.position;
    this.configuredPosition = this.options.position;
    this.destroyed = false;
    this.dragging = false;
    this.pointerId = null;
    this.tapStart = null;
    this.mediaRevision = 0;
    this.mediaStatus = "loading";
    this.mediaError = null;
    this.mediaDimensions = null;
    this.aspectMismatch = false;
    this.effectiveOrientation = this.options.dividerOrientation;
    this.layout = "compare";
    this.direction = "ltr";
    this.resizeObserver = null;
    this.fallbackResize = null;
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    this.onHandlePointerDown = this.onHandlePointerDown.bind(this);
    this.onHandlePointerMove = this.onHandlePointerMove.bind(this);
    this.onHandlePointerEnd = this.onHandlePointerEnd.bind(this);
    this.onLostPointerCapture = this.onLostPointerCapture.bind(this);
    this.onStagePointerMove = this.onStagePointerMove.bind(this);
    this.onStagePointerDown = this.onStagePointerDown.bind(this);
    this.onStagePointerUp = this.onStagePointerUp.bind(this);
    this.onStagePointerCancel = this.onStagePointerCancel.bind(this);
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onResize = this.onResize.bind(this);
    this.onMotionPreference = this.onMotionPreference.bind(this);

    this.build();
    mountedRoots.set(root, this);
    this.bind();
    this.applyPresentation();
    this.mediaPromise = this.stageMedia(this.options.before, this.options.after);
    this.mediaPromise.catch(() => {});
  }

  build() {
    instanceCounter += 1;
    const instanceId = instanceCounter;
    this.root.replaceChildren();
    this.root.classList.add("before-after-compare");
    this.root.setAttribute("role", "group");
    this.root.setAttribute("aria-label", "Before and after media comparison");
    this.root.dataset.compareStatus = "loading";

    this.stage = makeElement("div", "before-after-compare__stage");
    this.stage.setAttribute("data-compare-stage", "");

    this.afterLayer = makeElement("div", "before-after-compare__media before-after-compare__media--after");
    this.afterImage = document.createElement("img");
    this.afterImage.decoding = "async";
    this.afterImage.draggable = false;
    this.afterLayer.append(this.afterImage);

    this.beforeLayer = makeElement("div", "before-after-compare__media before-after-compare__media--before");
    this.beforeImage = document.createElement("img");
    this.beforeImage.decoding = "async";
    this.beforeImage.draggable = false;
    this.beforeLayer.append(this.beforeImage);

    this.instructions = makeElement(
      "span",
      "before-after-compare__instructions",
      "Move the mouse over the image, drag the divider on touch screens, tap the image, or use the relevant Arrow keys. Home and End move to the allowed edges.",
    );
    this.instructions.id = `before-instructions-${instanceId}`;

    this.handle = makeElement("button", "before-after-compare__handle");
    this.handle.type = "button";
    this.handle.setAttribute("role", "slider");
    this.handle.setAttribute("aria-label", "Comparison divider");
    this.handle.setAttribute("aria-describedby", this.instructions.id);
    this.handle.setAttribute("aria-valuemin", "0");
    this.handle.setAttribute("aria-valuemax", "100");
    const rail = makeElement("span", "before-after-compare__rail");
    const knob = makeElement("span", "before-after-compare__knob");
    knob.setAttribute("aria-hidden", "true");
    knob.append(
      makeElement("span", "before-after-compare__chevron before-after-compare__chevron--start"),
      makeElement("span", "before-after-compare__grip"),
      makeElement("span", "before-after-compare__chevron before-after-compare__chevron--end"),
    );
    this.handle.append(rail, knob);

    this.error = makeElement("p", "before-after-compare__error");
    this.error.hidden = true;
    this.error.setAttribute("role", "status");

    this.stage.append(
      this.beforeLayer,
      this.afterLayer,
      this.handle,
      this.error,
    );
    this.root.append(this.stage, this.instructions);
  }

  bind() {
    this.handle.addEventListener("pointerdown", this.onHandlePointerDown);
    this.handle.addEventListener("pointermove", this.onHandlePointerMove);
    this.handle.addEventListener("pointerup", this.onHandlePointerEnd);
    this.handle.addEventListener("pointercancel", this.onHandlePointerEnd);
    this.handle.addEventListener("lostpointercapture", this.onLostPointerCapture);
    this.handle.addEventListener("keydown", this.onKeyDown);
    this.stage.addEventListener("pointermove", this.onStagePointerMove);
    this.stage.addEventListener("pointerdown", this.onStagePointerDown);
    this.stage.addEventListener("pointerup", this.onStagePointerUp);
    this.stage.addEventListener("pointercancel", this.onStagePointerCancel);
    this.reducedMotion.addEventListener?.("change", this.onMotionPreference);

    if (typeof ResizeObserver === "function") {
      this.resizeObserver = new ResizeObserver(this.onResize);
      this.resizeObserver.observe(this.root);
    } else {
      this.fallbackResize = this.onResize;
      window.addEventListener("resize", this.fallbackResize);
    }
  }

  assertActive() {
    if (this.destroyed) throw new Error("Before / After Compare has been destroyed.");
  }

  async stageMedia(before, after) {
    const revision = ++this.mediaRevision;
    this.mediaStatus = "loading";
    this.mediaError = null;
    this.root.dataset.compareStatus = "loading";
    this.error.hidden = true;

    try {
      const [beforeResult, afterResult] = await Promise.all([
        preloadImage(before),
        preloadImage(after),
      ]);
      if (this.destroyed || revision !== this.mediaRevision) return this;

      const committedBefore = this.desiredMedia.before.src === beforeResult.media.src
        ? this.desiredMedia.before
        : beforeResult.media;
      const committedAfter = this.desiredMedia.after.src === afterResult.media.src
        ? this.desiredMedia.after
        : afterResult.media;
      this.beforeImage.src = committedBefore.src;
      this.beforeImage.alt = committedBefore.alt;
      this.afterImage.src = committedAfter.src;
      this.afterImage.alt = committedAfter.alt;
      this.options.before = committedBefore;
      this.options.after = committedAfter;
      this.mediaDimensions = {
        before: { width: beforeResult.naturalWidth, height: beforeResult.naturalHeight },
        after: { width: afterResult.naturalWidth, height: afterResult.naturalHeight },
      };
      const beforeRatio = beforeResult.naturalWidth / beforeResult.naturalHeight;
      const afterRatio = afterResult.naturalWidth / afterResult.naturalHeight;
      this.aspectMismatch = Math.abs(beforeRatio - afterRatio) / Math.max(beforeRatio, afterRatio) > 0.02;
      this.mediaStatus = "ready";
      this.mediaError = beforeResult.media.src === afterResult.media.src
        ? "Both states currently use the same source."
        : this.aspectMismatch
          ? "The media aspect ratios differ; shared fitting preserves geometry but cannot register unrelated viewpoints."
          : null;
      this.root.dataset.compareStatus = this.mediaError ? "diagnostic" : "ready";
      this.root.dataset.aspectMismatch = String(this.aspectMismatch);
      this.applyLabels();
      this.root.dispatchEvent(new CustomEvent("before-after:ready", {
        detail: this.getState(),
      }));
      return this;
    } catch (error) {
      if (this.destroyed || revision !== this.mediaRevision) return this;
      this.mediaStatus = "error";
      this.mediaError = error instanceof Error ? error.message : String(error);
      this.desiredMedia = {
        before: this.options.before,
        after: this.options.after,
      };
      this.root.dataset.compareStatus = "error";
      this.error.textContent = this.mediaDimensions
        ? `${this.mediaError} The last valid pair remains visible.`
        : `${this.mediaError} No comparison media is currently available.`;
      this.error.hidden = false;
      this.root.dispatchEvent(new CustomEvent("before-after:error", {
        detail: this.getState(),
      }));
      throw error;
    }
  }

  ready() {
    this.assertActive();
    return this.mediaPromise.then(() => this);
  }

  onResize() {
    if (this.destroyed) return;
    this.applyResponsiveState();
  }

  onMotionPreference() {
    if (this.destroyed) return;
    this.root.dataset.reducedMotion = String(this.reducedMotion.matches);
  }

  applyResponsiveState() {
    const width = this.root.getBoundingClientRect().width;
    const narrow = width > 0 && width <= this.options.narrowBreakpoint;
    this.direction = getComputedStyle(this.root).direction === "rtl" ? "rtl" : "ltr";
    this.layout = narrow && this.options.narrowPolicy === "stacked" ? "stacked" : "compare";
    this.effectiveOrientation = narrow && this.options.narrowPolicy === "force-vertical"
      ? "vertical-divider"
      : this.options.dividerOrientation;
    this.root.dataset.narrow = String(narrow);
    this.root.dataset.layout = this.layout;
    this.root.dataset.dividerOrientation = this.effectiveOrientation;
    this.root.dataset.direction = this.direction;
    // Fit panels respect a bounded host; explicit stacked panel heights still
    // describe each image in ordinary document flow.
    this.stage.style.maxHeight = this.layout === "stacked" && this.options.frameHeight != null ? "" : "100%";
    this.stage.style.height = this.layout === "stacked" || this.options.frameHeight == null ? "" : `${this.options.frameHeight}px`;
    this.stage.style.aspectRatio = this.layout === "stacked" || this.options.frameHeight == null ? "" : "auto";
    this.root.style.setProperty("--before-after-panel-height", this.options.frameHeight == null ? "auto" : `${this.options.frameHeight}px`);
    this.handle.hidden = this.layout === "stacked";
    this.handle.tabIndex = this.layout === "stacked" ? -1 : 0;
    this.handle.setAttribute("aria-hidden", String(this.layout === "stacked"));
    this.instructions.hidden = this.layout === "stacked";
    this.instructions.setAttribute("aria-hidden", String(this.layout === "stacked"));
    this.handle.setAttribute(
      "aria-orientation",
      this.effectiveOrientation === "vertical-divider" ? "horizontal" : "vertical",
    );
    if (this.layout === "compare") {
      const bounds = this.positionBounds();
      this.position = clamp(this.position, bounds.minimum, bounds.maximum);
      this.root.style.setProperty("--before-after-position", `${this.position}%`);
    }
    this.updateAccessibleValue();
  }

  positionBounds() {
    const bounds = this.stage?.getBoundingClientRect();
    const axisLength = this.effectiveOrientation === "vertical-divider"
      ? bounds?.width
      : bounds?.height;
    const hitSize = Math.max(44, this.options.handleSize);
    const geometryInset = axisLength > 0 ? hitSize / 2 / axisLength * 100 : 0;
    const minimum = Math.min(49, Math.max(this.options.edgeInset, geometryInset));
    return { minimum, maximum: 100 - minimum };
  }

  applyLabels() {
    this.beforeImage.alt = this.options.before.alt;
    this.afterImage.alt = this.options.after.alt;
    this.updateAccessibleValue();
  }

  applyPresentation() {
    this.root.style.setProperty("--before-after-position", `${this.position}%`);
    this.stage.style.width = this.options.frameWidth == null ? "" : `min(100%, ${this.options.frameWidth}px)`;
    this.stage.style.minHeight = this.options.frameHeight == null ? "" : "0";
    this.root.style.setProperty("--before-after-focal-x", `${this.options.sharedFocalX * 100}%`);
    this.root.style.setProperty("--before-after-focal-y", `${this.options.sharedFocalY * 100}%`);
    this.root.style.setProperty("--before-after-handle-size", `${this.options.handleSize}px`);
    this.root.style.setProperty("--before-after-hit-size", `${Math.max(44, this.options.handleSize)}px`);
    this.root.style.setProperty("--before-after-accent", this.options.accent);
    this.root.style.setProperty("--before-after-corners", `${this.options.corners}px`);
    this.root.style.setProperty("--before-after-backdrop", this.options.backdropColor);
    this.root.dataset.mediaFit = this.options.mediaFit;
    this.root.dataset.dividerTreatment = this.options.dividerTreatment;
    this.root.dataset.reducedMotion = String(this.reducedMotion.matches);
    this.applyLabels();
    this.applyResponsiveState();
    this.updateAccessibleValue();
  }

  updateAccessibleValue() {
    if (!this.handle) return;
    const rounded = Math.round(this.position);
    const actual = Number(this.position.toFixed(2));
    const bounds = this.positionBounds();
    this.handle.setAttribute("aria-valuemin", String(Number(bounds.minimum.toFixed(2))));
    this.handle.setAttribute("aria-valuemax", String(Number(bounds.maximum.toFixed(2))));
    this.handle.setAttribute("aria-valuenow", String(actual));
    this.handle.setAttribute(
      "aria-valuetext",
      `${this.options.before.label} ${rounded} percent; ${this.options.after.label} ${100 - rounded} percent`,
    );
  }

  pointerPosition(event) {
    const bounds = this.stage.getBoundingClientRect();
    if (this.effectiveOrientation === "vertical-divider") {
      const physical = (event.clientX - bounds.left) / Math.max(1, bounds.width) * 100;
      return this.direction === "rtl" ? 100 - physical : physical;
    }
    return (event.clientY - bounds.top) / Math.max(1, bounds.height) * 100;
  }

  onHandlePointerDown(event) {
    if (this.destroyed || this.layout === "stacked" || event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    event.stopPropagation();
    this.handle.focus({ preventScroll: true });
    this.dragging = true;
    this.pointerId = event.pointerId;
    this.root.dataset.dragging = "true";
    this.handle.setPointerCapture(event.pointerId);
    this.setPosition(this.pointerPosition(event), { source: "pointer", committed: false });
  }

  onHandlePointerMove(event) {
    if (!this.dragging || event.pointerId !== this.pointerId) return;
    this.setPosition(this.pointerPosition(event), { source: "pointer", committed: false });
  }

  onHandlePointerEnd(event) {
    if (!this.dragging || event.pointerId !== this.pointerId) return;
    if (event.type === "pointerup") {
      this.setPosition(this.pointerPosition(event), { source: "pointer", committed: true });
    }
    if (this.handle.hasPointerCapture?.(event.pointerId)) this.handle.releasePointerCapture(event.pointerId);
    this.finishPointer();
  }

  onLostPointerCapture(event) {
    if (event.pointerId === this.pointerId) this.finishPointer();
  }

  finishPointer() {
    this.dragging = false;
    this.pointerId = null;
    this.root.dataset.dragging = "false";
  }

  onStagePointerMove(event) {
    // Hover follows the same measured geometry as drag and keyboard input.
    // Touch still uses deliberate handle dragging so page scrolling is preserved.
    if (this.destroyed || this.layout === "stacked" || this.dragging
      || event.pointerType !== "mouse" || !event.isPrimary || event.buttons !== 0) return;
    this.setPosition(this.pointerPosition(event), { source: "hover", committed: false });
  }

  onStagePointerDown(event) {
    if (this.destroyed || this.layout === "stacked" || event.button !== 0 || !event.isPrimary || this.handle.contains(event.target)) return;
    this.tapStart = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: performance.now(),
    };
  }

  onStagePointerUp(event) {
    if (!this.tapStart || event.pointerId !== this.tapStart.pointerId) return;
    const distance = Math.hypot(event.clientX - this.tapStart.x, event.clientY - this.tapStart.y);
    const duration = performance.now() - this.tapStart.time;
    this.tapStart = null;
    if (distance <= 9 && duration <= 700) {
      this.setPosition(this.pointerPosition(event), { source: "tap", committed: true });
      this.handle.focus({ preventScroll: true });
    }
  }

  onStagePointerCancel() {
    this.tapStart = null;
  }

  onKeyDown(event) {
    if (this.destroyed || this.layout === "stacked") return;
    const step = this.options.keyboardStep;
    let next = this.position;
    const bounds = this.positionBounds();
    if (event.key === "Home") next = bounds.minimum;
    else if (event.key === "End") next = bounds.maximum;
    else if (event.key === "PageUp") next += step * 2;
    else if (event.key === "PageDown") next -= step * 2;
    else if (this.effectiveOrientation === "vertical-divider" && event.key === "ArrowLeft") {
      next += this.direction === "rtl" ? step : -step;
    } else if (this.effectiveOrientation === "vertical-divider" && event.key === "ArrowRight") {
      next += this.direction === "rtl" ? -step : step;
    } else if (this.effectiveOrientation === "horizontal-divider" && event.key === "ArrowUp") next -= step;
    else if (this.effectiveOrientation === "horizontal-divider" && event.key === "ArrowDown") next += step;
    else return;
    event.preventDefault();
    this.setPosition(next, { source: "keyboard", committed: true });
  }

  setPosition(value, { source = "api", committed = true } = {}) {
    this.assertActive();
    const bounds = this.positionBounds();
    const next = clamp(finiteNumber(value, this.position), bounds.minimum, bounds.maximum);
    this.position = Number(next.toFixed(2));
    this.root.style.setProperty("--before-after-position", `${this.position}%`);
    this.updateAccessibleValue();
    this.root.dispatchEvent(new CustomEvent("before-after:change", {
      detail: {
        ...this.getState(),
        source,
        committed,
      },
    }));
    return this.getState();
  }

  center() {
    return this.setPosition(50, { source: "action", committed: true });
  }

  update(patch = {}) {
    this.assertActive();
    const previousDesiredBefore = this.desiredMedia.before;
    const previousDesiredAfter = this.desiredMedia.after;
    const next = normalizeOptions({
      ...this.options,
      ...patch,
      before: { ...previousDesiredBefore, ...(patch.before || {}) },
      after: { ...previousDesiredAfter, ...(patch.after || {}) },
    }, this.options);
    const configuredPositionChanged = next.position !== this.configuredPosition;
    const mediaChanged = next.before.src !== previousDesiredBefore.src
      || next.after.src !== previousDesiredAfter.src;
    const retryMedia = this.mediaStatus === "error" && Boolean(patch.before?.src || patch.after?.src);
    const stagedBefore = next.before;
    const stagedAfter = next.after;
    this.desiredMedia = { before: stagedBefore, after: stagedAfter };

    if (stagedBefore.src !== this.options.before.src) {
      next.before = this.options.before;
    }
    if (stagedAfter.src !== this.options.after.src) {
      next.after = this.options.after;
    }
    this.options = next;
    this.configuredPosition = next.position;
    if (configuredPositionChanged) this.position = next.position;
    else this.position = clamp(this.position, next.edgeInset, 100 - next.edgeInset);
    this.applyPresentation();

    if (mediaChanged || retryMedia) {
      this.mediaPromise = this.stageMedia(stagedBefore, stagedAfter);
      this.mediaPromise.catch(() => {});
    } else if (this.mediaStatus !== "loading") {
      this.mediaPromise = Promise.resolve(this);
    }
    return this;
  }

  getState() {
    return {
      mounted: !this.destroyed,
      status: this.mediaStatus,
      position: this.position,
      configuredOrientation: this.options.dividerOrientation,
      effectiveOrientation: this.effectiveOrientation,
      layout: this.layout,
      dragging: this.dragging,
      direction: this.direction,
      reducedMotion: this.reducedMotion.matches,
      mediaDimensions: this.mediaDimensions ? structuredClone(this.mediaDimensions) : null,
      aspectMismatch: this.aspectMismatch,
      diagnostic: this.mediaError,
      bounds: this.positionBounds(),
    };
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.mediaRevision += 1;
    this.handle.removeEventListener("pointerdown", this.onHandlePointerDown);
    this.handle.removeEventListener("pointermove", this.onHandlePointerMove);
    this.handle.removeEventListener("pointerup", this.onHandlePointerEnd);
    this.handle.removeEventListener("pointercancel", this.onHandlePointerEnd);
    this.handle.removeEventListener("lostpointercapture", this.onLostPointerCapture);
    this.handle.removeEventListener("keydown", this.onKeyDown);
    this.stage.removeEventListener("pointermove", this.onStagePointerMove);
    this.stage.removeEventListener("pointerdown", this.onStagePointerDown);
    this.stage.removeEventListener("pointerup", this.onStagePointerUp);
    this.stage.removeEventListener("pointercancel", this.onStagePointerCancel);
    this.reducedMotion.removeEventListener?.("change", this.onMotionPreference);
    this.resizeObserver?.disconnect();
    if (this.fallbackResize) window.removeEventListener("resize", this.fallbackResize);
    mountedRoots.delete(this.root);
    restoreRoot(this.root, this.snapshot);
  }
}

export function mountBeforeAfterCompare(root, options = {}) {
  return new NTBeforeAfterCompare(root, options);
}
