import { TAU, globe, orb, orbPhase } from './orb-drawing.js';

export function paint(ctx, progress, o) {
  const phase = orbPhase(progress, o);
  const { sin, cos } = Math;
  const { t, bead } = orb(ctx, phase, o, -0.18, -0.18, { fronts: 2, cadence: 2, axis: 1.57 });
  for (let i = 0; i < o.count; i++) {
    const a = TAU * i / o.count + t;
    const fold = cos(2 * a - 3 * t);
    for (let j = -11; j <= 11; j++) {
      const b = j * 0.112 + 0.32 * fold;
      const light = (1 + cos(2.7 * b + 1.8 * fold + 2 * t)) / 2;
      bead(globe(a + 0.28 * sin(2 * b + t), b), 0.55 + light * 0.34, 0.2 + light * 0.8, j % 2 ? o.ink : o.accent);
    }
  }
}
