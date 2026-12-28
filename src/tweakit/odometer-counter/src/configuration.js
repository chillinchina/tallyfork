// Odometer Counter: the customer configuration contract.
function freeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
const clamp = (value, fallback, min, max) => {
  const number = value == null || value === "" ? NaN : Number(value);
  return Math.min(max, Math.max(min, Number.isFinite(number) ? number : fallback));
};
const color = (value, fallback) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
const pick = (value, options, fallback) => options.includes(value) ? value : fallback;
const flag = (value, fallback) => value === undefined ? fallback : Boolean(value);

export const FONTS = Object.freeze({
  sans: '"Helvetica Neue", Arial, Helvetica, sans-serif',
  condensed: 'Impact, Haettenschweiler, "Arial Narrow", sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "SFMono-Regular", Menlo, "Courier New", monospace',
});
export const MAX_VALUE = 999999999;

export const defaults = freeze({
  schemaVersion: 1,
  value: 100,
  from: 0,
  unit: "%",
  unitStyle: "superscript",
  grouping: true,
  trigger: "view",
  duration: 2.4,
  steps: 0,
  bounce: 0.45,
  speed: 1,
  font: "sans",
  fontWeight: 600,
  fontSize: 120,
  tracking: -0.05,
  ink: "#f7f2eb",
  unitColor: "#ff4d3d",
});

// [key, label, min, max, step, unit]
export const ranges = freeze([
  ["value", "Count to", 0, MAX_VALUE, 1, ""],
  ["from", "Count from", 0, MAX_VALUE, 1, ""],
  ["duration", "Count time", 0.4, 8, 0.1, "s"],
  ["steps", "Jumps", 0, 20, 1, ""],
  ["bounce", "Bounce", 0, 0.9, 0.05, ""],
  ["speed", "Roll speed", 0.5, 2, 0.05, "×"],
  ["fontWeight", "Weight", 100, 900, 100, ""],
  ["fontSize", "Size", 24, 240, 1, "px"],
  ["tracking", "Tracking", -0.08, 0.1, 0.005, "em"],
]);

export function normalize(input = {}) {
  input = input && typeof input === "object" ? input : {};
  const result = {
    schemaVersion: 1,
    unit: pick(input.unit, ["", "%", "+"], defaults.unit),
    unitStyle: pick(input.unitStyle, ["superscript", "inline"], defaults.unitStyle),
    grouping: flag(input.grouping, defaults.grouping),
    trigger: pick(input.trigger, ["view", "load"], defaults.trigger),
    font: pick(input.font, Object.keys(FONTS), defaults.font),
    ink: color(input.ink, defaults.ink),
    unitColor: color(input.unitColor, defaults.unitColor),
  };
  for (const [key, , min, max, step] of ranges) {
    const decimals = (String(step).split(".")[1] || "").length;
    result[key] = Number((Math.round(clamp(input[key], defaults[key], min, max) / step) * step).toFixed(decimals));
  }
  return Object.fromEntries(Object.keys(defaults).map(key => [key, result[key]]));
}

export const formatValue = (value, options) => `${options.grouping ? new Intl.NumberFormat("en-US").format(value) : String(value)}${options.unit}`;

const field = Object.fromEntries(ranges.map(([key, label, min, max, step, unit]) => [key, { key, label, type: "range", min, max, step, unit }]));
const groups = [
  { id: "number", title: "Number", level: "simple", fields: [
    { ...field.value, numberInput: true, hint: "The number the counter rolls to. Whole numbers up to 999,999,999." },
    { ...field.from, numberInput: true, hint: "Where the count starts." },
    { key: "unit", label: "Unit", type: "segmented", options: [{ value: "", label: "None" }, { value: "%", label: "%" }, { value: "+", label: "+" }] },
    { key: "unitStyle", label: "Unit style", type: "segmented", options: [{ value: "superscript", label: "Small, raised" }, { value: "inline", label: "Full size" }], visibleWhen: { key: "unit", operator: "!=", value: "" } },
    { key: "grouping", label: "Thousands separators", type: "toggle" },
  ] },
  { id: "motion", title: "Motion", level: "simple", fields: [
    { key: "trigger", label: "Start", type: "segmented", options: [{ value: "view", label: "When scrolled into view" }, { value: "load", label: "On load" }] },
    { ...field.duration, hint: "How long the count takes to climb from the start to the number." },
    { ...field.steps, hint: "Climb in this many jumps, like a loader catching up. 0 climbs smoothly." },
    { ...field.bounce, display: { kind: "linear", factor: 100, unit: "%", step: 5, precision: 0 }, hint: "How far each digit overshoots before it settles. 0 never rolls past the number." },
    { ...field.speed, hint: "How quickly the digit columns catch up with the count; the higher places always roll more slowly." },
  ] },
  { id: "type", title: "Type", level: "simple", fields: [
    { key: "font", label: "Typeface", type: "segmented", options: [{ value: "sans", label: "Sans" }, { value: "condensed", label: "Condensed" }, { value: "serif", label: "Serif" }, { value: "mono", label: "Mono" }] },
    field.fontWeight, field.fontSize, field.tracking,
    { key: "ink", label: "Digits", type: "color" },
    { key: "unitColor", label: "Unit", type: "color", visibleWhen: { key: "unit", operator: "!=", value: "" } },
  ] },
];

export const configurationContract = freeze({
  schemaVersion: 1, templateId: "odometer-counter", title: "Odometer Counter",
  defaults, normalize, toRuntimeOptions: normalize,
  groups, editorGroups: (groups).map(group => ({ ...group, fields: group.fields.map(field =>
    ["fontSize","tracking"].includes(field.key) ? { ...field, editorCategory: 'layout' } : field) })),
  presetPreservedFields: ["value", "from", "unit", "grouping"],
  actions: [{ id: "replay", label: "Replay count" }],
  presets: [
    { id: "loader", label: "Loader", values: { duration: 2.4, steps: 6, bounce: 0, speed: 1, unitStyle: "superscript" } },
    { id: "springy", label: "Springy", values: { duration: 1.6, steps: 0, bounce: 0.6, speed: 1.2 } },
    { id: "slot", label: "Slot machine", values: { duration: 3.2, steps: 0, bounce: 0.2, speed: 0.6 } },
  ],
});
