import { indicatorContract } from './indicator-contract.js';

const activities = [
  'Original motion', 'Listening', 'Searching', 'Thinking', 'Solving', 'Speaking', 'Connecting',
  'Reading', 'Analyzing', 'Planning', 'Writing', 'Generating', 'Checking', 'Syncing', 'Retrying',
  'Waiting', 'Idle',
].map(label => ({ label, value: label === 'Original motion' ? 'original' : label.toLowerCase() }));

const statuses = activities.slice(1);
const portuguese = {
  loading: 'Carregando', listening: 'Ouvindo', searching: 'Buscando', thinking: 'Pensando',
  solving: 'Resolvendo', speaking: 'Falando', connecting: 'Conectando', reading: 'Lendo',
  analyzing: 'Analisando', planning: 'Planejando', writing: 'Escrevendo', generating: 'Gerando',
  checking: 'Verificando', syncing: 'Sincronizando', retrying: 'Tentando novamente',
  waiting: 'Aguardando', idle: 'Em repouso',
};

function readoutText({ readout, activity, label }, lang) {
  if (readout === 'custom' && label) return label;
  const value = readout === 'auto' ? activity : readout;
  if (/^pt(-|$)/i.test(lang)) return portuguese[value] ?? portuguese.loading;
  return statuses.find(item => item.value === value)?.label ?? 'Loading';
}

const colors = { ink: '#ffffff', accent: '#cadbe6', labelColor: '#ffffff' };
const labelDefaults = { labelSize: 18, labelGap: 8, autoContrast: true };

// Resolve the displayed swatches and the painted colors from the same palette.
// The host surface never becomes a saved setting or part of the artwork.
function resolveColors(options, light) {
  const darken = light && options.autoContrast;
  return Object.fromEntries(Object.entries(colors).map(([key, initial]) =>
    [key, darken && options[key] === initial ? '#000000' : options[key]],
  ));
}

function migrateSavedSettings(saved) {
  const values = saved?.values;
  if (!values || typeof values !== 'object' || Array.isArray(values)) return saved;
  const fixed = statuses.find(item => item.value === values.readout);
  // Before the label controls, the caption inherited the main lights.
  const legacy = !['labelColor', 'labelGap', 'labelSize', 'autoContrast'].some(key => Object.hasOwn(values, key));
  if (!fixed && !legacy) return saved;
  return {
    ...saved,
    values: {
      ...(legacy ? { ...labelDefaults, labelColor: values.ink, label: '' } : {}),
      ...values,
      ...(fixed ? { readout: 'custom', label: fixed.label } : {}),
    },
  };
}

function motionPresets(period) {
  // Only change the loop and its character. Preserve the selected action, its
  // intensity, direction, start point, typography, palette and composition.
  const preset = (id, label, description, seconds, pulse, beats, turns, twist, swell) => ({
    id, label, description,
    values: { period: seconds, pulse, beats, turns, twist, swell },
  });
  return [
    preset('default', 'Default', 'Restore the original rhythm and twirl.', period, 55, 2, 1, 45, 75),
    preset('calm', 'Calm', 'Slow breathing with a gentle drift.', 10, 28, 1, 0, 18, 32),
    preset('dreamy', 'Dreamy', 'Long, flowing waves with a deep twist.', 9, 68, 2, 1, 90, 130),
    preset('energetic', 'Energetic', 'Quick pulses and a steady spin.', 4, 62, 3, 1, 46, 82),
    preset('intense', 'Intense', 'Strong pulses and two fast turns.', 3, 90, 4, 2, 78, 115),
  ];
}

export function orbContract({ id, title, period, weight, count }) {
  const presets = motionPresets(period);
  const rhythm = presets[0].values;
  const base = indicatorContract({
    id, title, period,
    width: 428,
    ink: ['Main color', colors.ink],
    accent: ['Accent color', colors.accent],
    controls: [
      ['intensity', 'Action intensity', 85, 0, 100, '%'],
      ['count', ...count],
      ['weight', 'Mark thickness', weight, 40, 180, '%'],
      ['angle', 'Angle', 0, -180, 180, '°'],
      ['depth', 'Depth shading', 94, 0, 100, '%'],
      ['glow', 'Glow', 46, 0, 100, '%'],
      ['pulse', 'Pulse strength', rhythm.pulse, 0, 100, '%'],
      ['beats', 'Pulses per loop', rhythm.beats, 1, 5],
      ['turns', 'Twirl turns per loop', rhythm.turns, -2, 2],
      ['twist', 'Twirl depth', rhythm.twist, 0, 100, '%'],
      ['swell', 'Wave strength', rhythm.swell, 0, 150, '%'],
      ['offset', 'Starting point', 0, 0, 99, '%'],
      ['labelSize', 'Label size', labelDefaults.labelSize, 10, 48, 'px'],
      ['labelGap', 'Distance from orb', labelDefaults.labelGap, 0, 64, 'px'],
    ],
  });
  const field = Object.fromEntries(base.groups.flatMap(group => group.fields.map(item => [item.key, item])));
  const [off, loading, ...counts] = field.readout.options;
  const labels = [
    { value: 'auto', label: 'Match action' },
    { value: 'custom', label: 'Custom text' },
    loading,
  ];
  const whenCounting = [...labels, off].map(({ value }) => ({ key: 'readout', operator: '!=', value }));
  const whenShown = { key: 'readout', operator: '!=', value: 'off' };
  const readouts = [...labels, ...counts, off];
  const { numberInput, ...duration } = field.period;
  const groups = [
    {
      id: 'shape', title: 'Appearance', level: 'simple', icon: 'sparkle',
      fields: [
        { ...field.size, label: 'Orb size' },
        { key: 'autoContrast', type: 'toggle', label: 'Automatic contrast',
          hint: 'Default colors turn black on light backgrounds. Turn off to use exact colors.' },
        { ...field.ink, editorCategory: 'inline' },
        { ...field.accent, editorCategory: 'inline' },
        field.glow,
        { ...field.count, label: 'Density', hint: field.count.label },
      ],
    },
    {
      id: 'motion', title: 'Motion', level: 'simple', icon: 'motion',
      fields: [
        { key: 'activity', label: 'Motion action', type: 'select', options: activities },
        { ...duration, label: 'Speed', display: { kind: 'reciprocal', factor: period, unit: '×', step: 0.05, precision: 2 } },
        { ...field.intensity, visibleWhen: { key: 'activity', operator: '!=', value: 'original' } },
        field.pulse, field.twist,
        { key: 'reverse', label: 'Reverse motion', type: 'toggle' },
      ],
    },
    {
      id: 'progress', title: 'Label', level: 'simple', icon: 'type',
      fields: [
        { ...field.readout, label: 'Status label', options: readouts },
        { key: 'label', label: 'Label text', type: 'text', maxLength: 20, visibleWhen: { key: 'readout', value: 'custom' } },
        { ...field.progress, visibleWhen: whenCounting, hint: 'Your app sets progress. Replay runs a sample in the editor.' },
        { key: 'labelColor', label: 'Label color', type: 'color', editorCategory: 'inline', visibleWhen: whenShown },
        { ...field.labelSize, visibleWhen: whenShown },
        { ...field.labelGap, visibleWhen: whenShown },
      ],
    },
    {
      id: 'advanced', title: 'Advanced', level: 'advanced', icon: 'settings',
      fields: [
        field.depth, field.weight, field.swell, field.offset, field.angle,
        { ...field.beats, visibleWhen: { key: 'pulse', operator: '>', value: 0 } },
        { ...field.turns, hint: 'Negative values reverse only the spin. Zero stops the full turns.' },
      ],
    },
  ];
  const actions = base.actions.map(action =>
    action.id === 'pause'
      ? { ...action, label: 'Pause', resumeLabel: 'Resume' }
      : { ...action, visibleWhen: whenCounting },
  );
  const defaults = Object.freeze({
    ...base.defaults, ...labelDefaults, labelColor: colors.labelColor,
    readout: 'auto', label: '', reverse: false, activity: 'original',
  });
  function normalize(input) {
    const fixed = statuses.find(item => item.value === input?.readout);
    const label = fixed?.label ?? input?.label;
    return {
      ...base.normalize(input),
      autoContrast: input?.autoContrast !== false,
      labelColor: typeof input?.labelColor === 'string' && /^#[a-f0-9]{6}$/i.test(input.labelColor)
        ? input.labelColor.toLowerCase() : defaults.labelColor,
      readout: fixed ? 'custom' : readouts.find(item => item.value === input?.readout)?.value ?? defaults.readout,
      label: typeof label === 'string' ? Array.from(label.trim()).slice(0, 20).join('') : '',
      reverse: input?.reverse === true,
      activity: activities.find(item => item.value === input?.activity)?.value ?? defaults.activity,
    };
  }
  return Object.freeze({
    ...base, defaults, groups, presets, actions, readoutText, resolveColors,
    migrateSavedSettings, normalize, toRuntimeOptions: normalize,
  });
}
