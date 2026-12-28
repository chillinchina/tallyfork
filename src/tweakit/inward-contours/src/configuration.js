function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

export const defaults = freeze({
  zoom: 100, intensity: 100, ridgeColor: '#dfdfdf', basinColor: '#dfdfdf', backgroundColor: '#000000', speed: 100,
});

const zoom = { key: 'zoom', label: 'Zoom', type: 'range', min: 50, max: 200, step: 1, unit: '%', numberInput: true, editorCategory: 'layout', hint: 'Magnify the terrain around the centre of the field.' };
const intensity = { key: 'intensity', label: 'Intensity', type: 'range', min: 25, max: 175, step: 1, unit: '%', numberInput: true, editorCategory: 'layout', hint: 'Higher relief draws more nested lines around each peak and basin.' };
const speed = { key: 'speed', label: 'Speed', type: 'range', min: 0, max: 200, step: 1, unit: '%', numberInput: true, hint: 'Sets the pace of the inward sweep. Zero holds the current view.' };
const colors = [
  { key: 'ridgeColor', label: 'Ridge lines' },
  { key: 'basinColor', label: 'Basin lines' },
  { key: 'backgroundColor', label: 'Ground' },
].map(field => ({ ...field, type: 'color', editorCategory: 'colors' }));

export function normalize(input = {}) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const options = { ...defaults };
  for (const { key, min, max } of [zoom, intensity, speed]) {
    const raw = source[key];
    const n = typeof raw === 'number' || (typeof raw === 'string' && raw.trim()) ? Number(raw) : NaN;
    if (Number.isFinite(n)) options[key] = Math.round(Math.max(min, Math.min(max, n)));
  }
  for (const { key } of colors) {
    if (typeof source[key] === 'string' && /^#[0-9a-f]{6}$/i.test(source[key])) options[key] = source[key].toLowerCase();
  }
  return options;
}

export const configurationContract = freeze({
  schemaVersion: 1, templateId: 'inward-contours', title: 'Inward Contours',
  defaults, normalize, toRuntimeOptions: normalize, presets: [], actions: [],
  groups: [
    { id: 'terrain', title: 'Terrain', level: 'simple', fields: [zoom, intensity] },
    { id: 'colors', title: 'Colors', level: 'simple', fields: colors },
    { id: 'motion', title: 'Motion', level: 'simple', fields: [speed] },
  ],
});
