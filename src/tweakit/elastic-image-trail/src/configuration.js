export const media = Object.freeze([
  Object.freeze({ id: 'ice-lagoon', label: 'Ice lagoon', src: '/recipes/pancakes.jpg', alt: 'Sculptural ice floating in a still lagoon' }),
  Object.freeze({ id: 'volcanic-road', label: 'Volcanic road', src: '/recipes/grain_bowl.jpg', alt: 'Winding road through rust-red volcanic terrain' }),
  Object.freeze({ id: 'salt-flats', label: 'Salt flats', src: '/recipes/lemon_chicken_sheet_pan.jpg', alt: 'Geometric salt pools with pale rose water' }),
  Object.freeze({ id: 'horse-steppe', label: 'Horse steppe', src: '/recipes/tacos.jpg', alt: 'Chestnut horse on open grassland' }),
  Object.freeze({ id: 'waterfall-gorge', label: 'Waterfall gorge', src: '/recipes/skillet_pasta.jpg', alt: 'Waterfall descending into a mossy gorge' }),
  Object.freeze({ id: 'bamboo-path', label: 'Bamboo path', src: '/recipes/curry.jpg', alt: 'Quiet path through a green bamboo grove' }),
]);

const clamp = (value, fallback, min, max) => {
  const number = value == null || value === '' ? NaN : Number(value);
  return Math.min(max, Math.max(min, Number.isFinite(number) ? number : fallback));
};
// The canonical image value, the same in every image contract: a JPEG, PNG or
// WebP data URL, a project path kept as written, or an http(s) URL without
// credentials. Anything else normalizes to '', which shows the slot's default image.
export function safeImage(value) {
  if (typeof value !== 'string' || value.length > 2_000_000) return '';
  if (/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return value;
  if (value.length > 2048 || /[\s<>\\\u0000-\u001f\u007f]/.test(value) || value.startsWith('//')) return '';
  if (/^(?:\.\.?\/|\/)/.test(value)) return value;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && url.href.length <= 2048 ? url.href : '';
  } catch { return ''; }
}
function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze); Object.freeze(value);
  }
  return value;
}
export const defaults = freeze({
  imageCount: 6,
  mediaIds: media.map(record => record.id),
  imageUrls: media.map(() => ''),
  imageAlt: media.map(record => record.alt),
  cardWidth: 180, cardHeight: 230, trailLength: 12, spacing: 64,
  elasticity: .68, rotation: 18, fadeSpeed: 1, corners: 2,
  imageCropX: media.map(() => 50), imageCropY: media.map(() => 50),
  touchMode: 'interact',
  strings: { name: 'Elastic image trail', instructions: 'Move the pointer or drag to draw. Arrow keys place images; Escape clears.' },
});
export function normalize(input = {}) {
  input = input && typeof input === 'object' ? input : {};
  const number = (key, min, max) => clamp(input[key], defaults[key], min, max);
  return {
    imageCount: Math.round(number('imageCount', 1, 6)),
    mediaIds: media.map((record, index) => media.some(item => item.id === input.mediaIds?.[index]) ? input.mediaIds[index] : record.id),
    imageUrls: media.map((_, index) => safeImage(input.imageUrls?.[index])),
    imageAlt: media.map((record, index) => typeof input.imageAlt?.[index] === 'string' ? input.imageAlt[index].slice(0, 300) : record.alt),
    cardWidth: number('cardWidth', 80, 360), cardHeight: number('cardHeight', 80, 420),
    trailLength: Math.round(number('trailLength', 3, 24)), spacing: number('spacing', 24, 160),
    elasticity: number('elasticity', 0, 1), rotation: number('rotation', 0, 40),
    // Keep the legacy multiplier in saves and APIs; 2.4 / fadeSpeed is Linger.
    fadeSpeed: number('fadeSpeed', .4, 2.5),
    corners: number('corners', 0, 80),
    imageCropX: media.map((_, index) => clamp(input.imageCropX?.[index], 50, 0, 100)),
    imageCropY: media.map((_, index) => clamp(input.imageCropY?.[index], 50, 0, 100)),
    touchMode: input.touchMode === 'page' ? 'page' : defaults.touchMode,
    strings: Object.fromEntries(Object.entries(defaults.strings).map(([key, fallback]) => [key, typeof input.strings?.[key] === 'string' && input.strings[key].trim() ? input.strings[key].slice(0, 300) : fallback])),
  };
}
export function selectedMedia(options) {
  return options.mediaIds.slice(0, options.imageCount).map((id, index) => {
    const record = media.find(item => item.id === id);
    return { ...record, src: options.imageUrls[index] || record.src, alt: options.imageAlt[index], cropX: options.imageCropX[index], cropY: options.imageCropY[index] };
  });
}
const range = (key, label, min, max, step, unit = '') => ({ key, label, type: 'range', min, max, step, unit });
const editorGroups = [
  { id: 'cards', title: 'Cards', level: 'simple', fields: [
    range('cardWidth', 'Card width', 80, 360, 1, 'px'),
    range('cardHeight', 'Card height', 80, 420, 1, 'px'),
    range('corners', 'Corners', 0, 80, 1, 'px'),
  ] },
  { id: 'trail', title: 'Trail', level: 'simple', fields: [
    range('trailLength', 'Trail length', 3, 24, 1),
    range('spacing', 'Spacing', 24, 160, 1, 'px'),
    range('elasticity', 'Elasticity', 0, 1, .01),
    range('rotation', 'Tilt', 0, 40, 1, '°'),
    { ...range('fadeSpeed', 'Linger', .4, 2.5, .01, '×'), display: { kind: 'reciprocal', factor: 2.4, unit: 's', step: .1, precision: 2, min: 1 }, hint: 'Time until each card disappears.' },
  ] },
  { id: 'images', title: 'Images', level: 'simple', fields: [
    { key: 'imageCount', label: 'Number of images', type: 'select', options: [1,2,3,4,5,6].map(value => ({ value, label: `${value} image${value === 1 ? '' : 's'}` })) },
    ...media.flatMap((record, index) => {
      const visibleWhen = { key: 'imageCount', operator: '>=', value: index + 1 };
      return [
        { key: `mediaIds.${index}`, label: `Image ${index + 1}`, type: 'image', imageUrlKey: `imageUrls.${index}`, altKey: `imageAlt.${index}`, focalXKey: `imageCropX.${index}`, focalYKey: `imageCropY.${index}`, options: media.map(item => ({ value: item.id, label: item.label, src: item.src })), visibleWhen },
        ...['X', 'Y'].map(axis => ({ ...range(`imageCrop${axis}.${index}`, `Crop ${axis}`, 0, 100, 1, '%'), visibleWhen })),
        { key: `imageAlt.${index}`, label: `Image ${index + 1} description`, type: 'text', maxLength: 300, visibleWhen },
      ];
    }),
  ] },
  { id: 'advanced', title: 'Touch screens', level: 'advanced', fields: [
    { key: 'touchMode', label: 'Finger drag (mouse unchanged)', type: 'segmented', options: [{ value: 'interact', label: 'Draw the trail' }, { value: 'page', label: 'Scroll the page' }] },
    { key: 'strings.name', label: 'Name for screen readers', type: 'text', maxLength: 300, hint: 'Used when the host has no aria-label or aria-labelledby.' },
  ] },
];
export const configurationContract = freeze({
  schemaVersion: 1, templateId: 'elastic-image-trail', title: 'Elastic Image Trail',
  defaults, normalize, toRuntimeOptions: normalize, editorGroups: (editorGroups).map(group => ({ ...group, fields: group.fields.map(field =>
    ["cardWidth","cardHeight","corners","spacing","rotation"].includes(field.key) ? { ...field, editorCategory: 'layout' }
      : ["imageCount"].includes(field.key) ? { ...field, editorCategory: 'images' } : field) })),
  groups: [...editorGroups, { id: 'developer', title: 'Developer settings', level: 'advanced', fields: [
    { key: 'strings.instructions', label: 'Keyboard and pointer instructions', type: 'text', maxLength: 300 },
  ] }],
  presets: [],
  actions: [{ id: 'sample', label: 'Draw sample trail', description: 'Draw the same S-curve to compare your settings.' }],
});
