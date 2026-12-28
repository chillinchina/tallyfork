// Canonical buyer-facing configuration contract for TPL-0007.
function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

function number(value, fallback, minimum, maximum, step = null) {
  const parsed = Number(value);
  const finite = Number.isFinite(parsed) ? parsed : fallback;
  const clamped = Math.min(maximum, Math.max(minimum, finite));
  if (!step) return clamped;
  const decimals = (String(step).split(".")[1] || "").length;
  return Number((Math.round(clamped / step) * step).toFixed(decimals));
}

function integer(value, fallback, minimum, maximum, step = null) {
  return Math.round(number(value, fallback, minimum, maximum, step));
}

function choice(value, values, fallback) {
  return values.includes(value) ? value : fallback;
}

function text(value, fallback, maximum = 48) {
  if (typeof value !== "string") return fallback;
  const normalized = value.trim().replace(/\s+/g, " ").slice(0, maximum);
  return normalized || fallback;
}

function color(value, fallback) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase()
    : fallback;
}

export const beforeAfterCompareMediaLibrary = deepFreeze([
  {
    id: "arctic-study", label: "Arctic light study",
    before: { src: "/recipes/fish_chips.jpg", alt: "A white Arctic fox in snow, with a neutral grey colour treatment." },
    after: { src: "/recipes/pasta_toss.jpg", alt: "The same Arctic fox scene with cool blue shadows and soft rose dawn light." },
  },
  {
    id: "workspace-study",
    label: "Workspace state study",
    before: {
      src: "/recipes/fish_chips.jpg",
      alt: "Authored monochrome illustration of a fictional unfinished workspace with exposed structure and layout markings",
    },
    after: {
      src: "/recipes/pasta_toss.jpg",
      alt: "Matching authored illustration of the fictional workspace finished with graphite cabinetry, warm surfaces, and red details",
    },
  },
]);

const mediaPairs = new Map(beforeAfterCompareMediaLibrary.map((pair) => [pair.id, pair]));
const mediaImages = beforeAfterCompareMediaLibrary.flatMap(pair => ["before", "after"].map(side => ({ id: `${pair.id}-${side}`, label: `${pair.label} / ${side}`, ...pair[side] })));
const mediaOptions = mediaImages.map(image => ({ value: image.id, label: image.label, src: image.src, alt: image.alt }));
// A raster upload alone; the runtime accepts it without resolving a URL.
export function normalizeCompareUpload(value) {
  return typeof value === "string" && value.length <= 2_000_000 && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : "";
}

// The canonical image value, the same in every image contract: a JPEG, PNG or
// WebP data URL, a project path kept as written, or an http(s) URL without
// credentials. Anything else normalizes to "", which shows the slot's default image.
export function normalizeCompareImage(value) {
  if (typeof value !== "string" || value.length > 2_000_000) return "";
  if (/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return value;
  if (value.length > 2048 || /[\s<>\\\u0000-\u001f\u007f]/.test(value) || value.startsWith("//")) return "";
  if (/^(?:\.\.?\/|\/)/.test(value)) return value;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password && url.href.length <= 2048 ? url.href : "";
  } catch { return ""; }
}

export const beforeAfterCompareConfigurationDefaults = deepFreeze({
  schemaVersion: 1,
  sizeMode: "fit",
  corners: 0,
  backdropColor: "#15191b",
  frameWidth: null,
  frameHeight: null,
  mediaPair: "arctic-study",
  beforeImage: "arctic-study-before", afterImage: "arctic-study-after",
  beforeUrl: "", afterUrl: "", beforeAlt: "", afterAlt: "",
  dividerOrientation: "vertical-divider",
  initialSplit: 50,
  edgeInset: 5,
  keyboardStep: 5,
  mediaFit: "cover",
  sharedFocalX: 0.5,
  sharedFocalY: 0.58,
  handleSize: 48,

  narrowPolicy: "keep",
  narrowBreakpoint: 620,
  dividerTreatment: "pill",
  accent: "#5a6680",

});

export function normalizeBeforeAfterCompareConfiguration(input = {}) {
  const defaults = beforeAfterCompareConfigurationDefaults;
  const pairIds = beforeAfterCompareMediaLibrary.map(({ id }) => id);
  const pairId = choice(input.mediaPair, pairIds, defaults.mediaPair);
  const imageIds = mediaImages.map(image => image.id);
  const sizeMode = choice(input.sizeMode, ["fit", "custom"],
    input.frameWidth != null || input.frameHeight != null ? "custom" : "fit");
  const newCustomSize = sizeMode === "custom" && input.frameWidth == null && input.frameHeight == null;
  return {
    schemaVersion: 1,
    sizeMode,
    corners: number(input.corners ?? defaults.corners, defaults.corners, 0, 160),
    backdropColor: color(input.backdropColor, defaults.backdropColor),
    frameWidth: newCustomSize ? 800 : input.frameWidth == null ? null : number(input.frameWidth, 800, 160, 1600),
    frameHeight: newCustomSize ? 500 : input.frameHeight == null ? null : number(input.frameHeight, 500, 160, 1000),
    mediaPair: pairId,
    beforeImage: choice(input.beforeImage, imageIds, `${pairId}-before`),
    afterImage: choice(input.afterImage, imageIds, `${pairId}-after`),
    beforeUrl: normalizeCompareImage(input.beforeUrl), afterUrl: normalizeCompareImage(input.afterUrl),
    beforeAlt: text(input.beforeAlt, "", 240), afterAlt: text(input.afterAlt, "", 240),
    dividerOrientation: choice(
      input.dividerOrientation,
      ["vertical-divider", "horizontal-divider"],
      defaults.dividerOrientation,
    ),
    initialSplit: integer(input.initialSplit, defaults.initialSplit, 5, 95, 1),
    edgeInset: integer(input.edgeInset, defaults.edgeInset, 0, 20, 1),
    keyboardStep: integer(input.keyboardStep, defaults.keyboardStep, 1, 10, 1),
    mediaFit: choice(input.mediaFit, ["cover", "contain"], defaults.mediaFit),
    sharedFocalX: number(input.sharedFocalX, defaults.sharedFocalX, 0, 1, 0.01),
    sharedFocalY: number(input.sharedFocalY, defaults.sharedFocalY, 0, 1, 0.01),
    handleSize: integer(input.handleSize, defaults.handleSize, 36, 76, 2),

    narrowPolicy: choice(input.narrowPolicy, ["keep", "force-vertical", "stacked"], defaults.narrowPolicy),
    narrowBreakpoint: integer(input.narrowBreakpoint, defaults.narrowBreakpoint, 480, 900, 20),
    dividerTreatment: choice(input.dividerTreatment, ["line", "pill", "high-contrast"], defaults.dividerTreatment),
    accent: color(input.accent, defaults.accent),

  };
}

export function beforeAfterCompareRuntimeOptions(configuration) {
  const value = normalizeBeforeAfterCompareConfiguration(configuration);
  const pair = mediaPairs.get(value.mediaPair) || beforeAfterCompareMediaLibrary[0];
  const before = mediaImages.find(image => image.id === value.beforeImage) || pair.before;
  const after = mediaImages.find(image => image.id === value.afterImage) || pair.after;
  return {
    frameWidth: value.sizeMode === "fit" ? null : value.frameWidth,
    frameHeight: value.sizeMode === "fit" ? null : value.frameHeight,
    corners: value.corners,
    backdropColor: value.backdropColor,
    position: value.initialSplit,
    edgeInset: value.edgeInset,
    keyboardStep: value.keyboardStep,
    dividerOrientation: value.dividerOrientation,
    mediaFit: value.mediaFit,
    sharedFocalX: value.sharedFocalX,
    sharedFocalY: value.sharedFocalY,
    handleSize: value.handleSize,

    narrowPolicy: value.narrowPolicy,
    narrowBreakpoint: value.narrowBreakpoint,
    dividerTreatment: value.dividerTreatment,
    accent: value.accent,
    before: {
      src: value.beforeUrl || before.src,
      alt: value.beforeAlt || (value.beforeUrl ? "Uploaded before image" : before.alt),
      label: "Before",
    },
    after: {
      src: value.afterUrl || after.src,
      alt: value.afterAlt || (value.afterUrl ? "Uploaded after image" : after.alt),
      label: "After",
    },
  };
}

const range = (key, label, minimum, maximum, step, unit, hint) => ({
  key,
  label,
  type: "range",
  min: minimum,
  max: maximum,
  step,
  unit,
  hint,
});

const contract = {
  schemaVersion: 1,
  templateId: "before-after-compare",
  title: "Before / After Compare",
  defaults: beforeAfterCompareConfigurationDefaults,
  normalize: normalizeBeforeAfterCompareConfiguration,
  toRuntimeOptions: beforeAfterCompareRuntimeOptions,
  presetPreservedFields: ["beforeImage", "afterImage", "beforeUrl", "afterUrl", "beforeAlt", "afterAlt", "sharedFocalX", "sharedFocalY"],
  presets: [],
  actions: [
    {
      id: "centerDivider",
      label: "Reset divider",
      description: "Return the live comparison divider to the configured Starting position, within its safe bounds, without changing saved settings.",
    },
  ],
  groups: [
    { id: "dimensions", title: "Frame", level: "simple", fields: [
      { key: "sizeMode", label: "Size", type: "segmented", options: [
        { label: "Fill container", value: "fit" }, { label: "Custom size", value: "custom" },
      ] },
      { ...range("frameWidth", "Width", 160, 1600, 1, "px", "Independent width, limited by the container. Auto uses the full container width."), fallback: 800, visibleWhen: { key: "sizeMode", value: "custom" } },
      { ...range("frameHeight", "Height", 160, 1000, 1, "px", "Independent height. Auto fills a sized container and keeps an 8:5 ratio in ordinary document flow."), fallback: 500, visibleWhen: { key: "sizeMode", value: "custom" } },
      range("corners", "Corners", 0, 160, 1, "px", "Corner radius for the image frame, including stacked images."),
      { key: "backdropColor", label: "Backdrop color", type: "color", visibleWhen: { key: "mediaFit", value: "contain" } },
    ] },
    {
      id: "images", title: "Images", level: "simple",
      description: "Choose a matching pair, or upload your own JPG, PNG or WebP images with the same framing.",
      fields: [
        { key: "beforeImage", label: "Before image", type: "image", options: mediaOptions, imageUrlKey: "beforeUrl", altKey: "beforeAlt" },
        { key: "beforeAlt", label: "Before description", type: "text", maxLength: 240 },
        { key: "afterImage", label: "After image", type: "image", options: mediaOptions, imageUrlKey: "afterUrl", altKey: "afterAlt" },
        { key: "afterAlt", label: "After description", type: "text", maxLength: 240 },
      ],
    },
    {
      id: "interaction",
      title: "Comparison behavior",
      description: "Set the divider axis, starting share, safe edge range, and keyboard precision.",
      level: "simple",
      fields: [
        {
          key: "dividerOrientation",
          label: "Divider orientation",
          type: "segmented",
          hint: "A vertical divider moves left and right. A horizontal divider moves up and down.",
          options: [
            { label: "Vertical", value: "vertical-divider" },
            { label: "Horizontal", value: "horizontal-divider" },
          ],
        },
        range("initialSplit", "Starting split", 5, 95, 1, "% before", "Initial share of the Before state. Direct manipulation remains live after mounting."),
        range("edgeInset", "Edge inset", 0, 20, 1, "%", "Requested symmetric clamp. The runtime adds any larger geometry inset needed to keep the full pointer target inside the stage."),
        range("keyboardStep", "Keyboard step", 1, 10, 1, "%", "Distance moved by each relevant Arrow key press."),
      ],
    },
    {
      id: "composition",
      title: "Aligned composition",
      description: "Apply one crop and focal transform to both media layers, then choose handle and narrow-layout behavior.",
      level: "simple",
      fields: [
        {
          key: "mediaFit",
          label: "Media fit",
          type: "segmented",
          options: [
            { label: "Cover", value: "cover" },
            { label: "Contain", value: "contain" },
          ],
        },
        range("sharedFocalX", "Shared focus X", 0, 1, 0.01, "ratio", "One horizontal focal point is applied identically to both aligned sources."),
        range("sharedFocalY", "Shared focus Y", 0, 1, 0.01, "ratio", "One vertical focal point is applied identically to both aligned sources."),
        range("handleSize", "Handle size", 36, 76, 2, "px", "Visible handle size. The operative pointer target remains at least 44px."),
        {
          key: "narrowPolicy",
          label: "Narrow layout",
          type: "select",
          hint: "Force vertical keeps touch dragging aligned with horizontal movement. Stacked removes the slider and shows both states in order.",
          options: [
            { label: "Keep orientation", value: "keep" },
            { label: "Force vertical divider", value: "force-vertical" },
            { label: "Stack both states", value: "stacked" },
          ],
        },
        range("narrowBreakpoint", "Narrow breakpoint", 480, 900, 20, "px", "Root width at or below which the selected narrow policy applies."),
      ],
    },
    {
      id: "presentation",
      title: "Divider treatment",
      description: "Choose one coordinated divider recipe and its accessible accent.",
      level: "simple",
      fields: [
        {
          key: "dividerTreatment",
          label: "Divider treatment",
          type: "segmented",
          options: [
            { label: "Line", value: "line" },
            { label: "Pill", value: "pill" },
            { label: "Contrast", value: "high-contrast" },
          ],
        },
        { key: "accent", label: "Accent", type: "color" },
      ],
    },

  ],
};

const editorField = key => contract.groups.flatMap(group => group.fields).find(field => field.key === key);
const editorGroup = id => contract.groups.find(group => group.id === id);
export const beforeAfterCompareConfigurationContract = deepFreeze({
  ...contract,
  editorGroups: ([
    { id: "dimensions", title: "Image size", level: "simple", fields: [
      ...["frameWidth", "frameHeight"].map(key => ({ ...editorField(key), visibleWhen: undefined, numberInput: true, resets: { sizeMode: "custom" } })),
      editorField("corners"),
    ] },
    { ...editorGroup("images"), fields: [
      ...editorGroup("images").fields,
    ] },
    { id: "divider", title: "Divider", level: "simple", fields: [
      { ...editorField("dividerOrientation"), label: "Compare direction", options: [
        { label: "Left ↔ right", value: "vertical-divider" },
        { label: "Top ↕ bottom", value: "horizontal-divider" },
      ] },
      { ...editorField("initialSplit"), label: "Starting position" },
      { ...editorField("accent"), label: "Divider color" },
    ] },
  ]).map(group => ({ ...group, fields: group.fields.map(field =>
    ["frameWidth","frameHeight","corners"].includes(field.key) ? { ...field, editorCategory: 'layout' } : field) })),
});
