import { mountIndicator } from './indicator-runtime.js';

// Unit sphere with a vertical polar axis. Rotate the currents along the
// surface, keeping the silhouette round even at maximum wave strength.
export const TAU = 2 * Math.PI;

// Transparent indicators follow the nearest solid background. When no
// surface is painted, the page's color scheme determines its canvas color.
function lightSurface(host, prefersDark) {
  const view = host.ownerDocument.defaultView;
  const scheme = view.getComputedStyle(host).colorScheme;
  let light = 0, remaining = 1;
  for (let node = host; node && remaining > 0; node = node.parentElement) {
    const style = view.getComputedStyle(node);
    if (style.backgroundImage !== 'none') return false;
    const rgb = style.backgroundColor.match(/^rgba?\((.+)\)$/);
    if (!rgb) continue;
    const [r, g, b, alpha = 1] = rgb[1].split(',').map(Number);
    light += remaining * alpha * (0.2126 * r + 0.7152 * g + 0.0722 * b);
    remaining *= 1 - alpha;
  }
  const dark = scheme.includes('dark') && (!scheme.includes('light') || prefersDark);
  return light + remaining * (dark ? 0 : 255) >= 128;
}

// Blend the forces on each point, so a change of action never duplicates
// the artwork or resets the clock. Interrupted blends start at the current pose.
export function mountOrb(host, options, contract, paint) {
  let controller, previous, activity, from, mix, elapsed;
  let position = 0;
  const view = host.ownerDocument.defaultView;
  const scheme = view.matchMedia('(prefers-color-scheme: dark)');
  let light = lightSurface(host, scheme.matches);
  function appearance(root, settings) {
    const palette = contract.resolveColors(settings, light);
    root.style.setProperty('--orb-label-color', palette.labelColor);
    root.style.setProperty('--orb-label-size', settings.labelSize + 'px');
    root.style.setProperty('--orb-label-gap', settings.labelGap + 'px');
    return { ...settings, ...palette };
  }
  function frame(ctx, phase, settings) {
    // Travel from the current pose instead of reflecting the whole clock
    // when the direction changes. A paused frame has exactly zero travel.
    const delta = previous === undefined ? phase : (phase - previous + 1) % 1;
    if (delta) position = (position + (settings.reverse ? -delta : delta) + 1) % 1;
    const next = settings.activity;
    const state = controller?.getState();
    if (previous === undefined || state.reducedMotion || (state.paused && next !== activity)) {
      activity = next;
      mix = { [next]: 1 };
      elapsed = 1;
    } else if (next !== activity) {
      activity = next;
      from = mix;
      elapsed = 0;
    }
    if (elapsed < 1) {
      elapsed = Math.min(1, elapsed + delta * settings.period / 0.46);
      const blend = elapsed * elapsed * (3 - 2 * elapsed);
      mix = {};
      for (const key of Object.keys(from)) mix[key] = from[key] * (1 - blend);
      mix[next] = (mix[next] || 0) + blend;
    }
    previous = phase;
    paint(ctx, position, { ...settings, reverse: false, mix });
  }
  controller = mountIndicator(host, options, contract, frame, [200, 200], appearance);
  let language = host.closest('[lang]')?.lang;
  function refreshSurface() {
    const nextLight = lightSurface(host, scheme.matches);
    const nextLanguage = host.closest('[lang]')?.lang;
    if (light === nextLight && language === nextLanguage) return;
    light = nextLight;
    language = nextLanguage;
    controller.update({});
  }
  const observer = new view.MutationObserver(refreshSurface);
  for (let node = host; node; node = node.parentElement) {
    observer.observe(node, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'lang'] });
  }
  scheme.addEventListener('change', refreshSurface);
  return Object.freeze({
    ...controller,
    destroy() {
      scheme.removeEventListener('change', refreshSurface);
      observer.disconnect();
      controller.destroy();
    },
  });
}

export function orbPhase(progress, options) {
  return ((options.reverse ? 1 - progress : progress) + options.offset / 100) % 1;
}

export function globe(longitude, latitude, radius = 1) {
  const ring = radius * Math.cos(latitude);
  return [ring * Math.sin(longitude), radius * Math.sin(latitude), ring * Math.cos(longitude)];
}

// The surface carries the design's own marks. These moving currents give each
// action a readable silhouette even on sparse orbs or at a small display size.
function drawCurrents(draw, options, cycle, spin, { fronts, cadence, axis }, mix, rhythm) {
  const { abs, cos, sin, exp, PI } = Math;
  const direction = Math.sign(cadence);
  const turn = direction * rhythm;
  const wave = options.swell / 100;
  const bank = options.angle * TAU / 360 + 0.09 * wave * sin(rhythm);
  const c = cos(bank), s = sin(bank);
  // Blend interrupted actions at the same clock position as the surface.
  for (const [action, share] of Object.entries(mix)) {
    if (!share || action === 'original') continue;
    const alpha = options.intensity / 100 * share;
    function dot(x, y, size, light = 1, color = options.ink) {
      draw({ x: 77 * (x * c - y * s), y: 77 * (x * s + y * c), light: 1 },
        size, alpha * light, color);
    }
    function polar(a, r, size, light, color) {
      dot(r * cos(a), r * sin(a), size, light, color);
    }

    switch (action) {
      case 'listening':
        // Pressure rings contract toward the listener, fading at both ends.
        for (let j = 0; j < 3; j++) {
          const u = ((rhythm / TAU + j / 3) % 1 + 1) % 1;
          const envelope = sin(PI * u) ** 2;
          for (let i = 0; i < 52; i++) {
            const a = TAU * i / 52 + spin + 0.14 * sin(rhythm + j * TAU / 3);
            const r = 0.91 - 0.81 * u + 0.035 * wave * sin(fronts * a + 2 * rhythm);
            polar(a, r, 0.62 + 0.35 * envelope, envelope, j === 1 ? options.accent : options.ink);
          }
        }
        dot(0, 0, 1.5 + 0.65 * cos(3 * rhythm));
        break;
      case 'searching': {
        // A bright leading radius with a fanned, curved wake.
        const sweep = cadence * cycle + axis + 0.45 * sin(2 * cycle);
        for (let j = 0; j < 10; j++) {
          const tail = j / 10;
          for (let i = 1; i <= 18; i++) {
            const r = i / 20;
            polar(sweep - direction * (tail * 1.65 + wave * 0.35 * (1 - r)),
              r, j ? 0.76 : 1.14, (1 - tail) ** 2 * (0.35 + 0.65 * r), j ? options.accent : options.ink);
          }
        }
        polar(sweep - direction * wave * 0.035, 0.9, 2.1);
        break;
      }
      case 'thinking':
        // Two inclined orbits weave over and under each other.
        for (const side of [-1, 1]) {
          const tilt = 0.72 * side + 0.48 * sin(rhythm);
          for (let i = 0; i < 72; i++) {
            const a = side * turn - TAU * i / 72;
            const x = 0.8 * cos(a), y = (0.27 + 0.12 * sin(rhythm + side)) * sin(a);
            const head = (1 - i / 72) ** 4;
            dot(x * cos(tilt) - y * sin(tilt), x * sin(tilt) + y * cos(tilt),
              0.65 + 0.81 * head, 0.58 + 0.4 * head, side > 0 ? options.ink : options.accent);
          }
        }
        break;
      case 'solving':
        // Twisted rays straighten together, linger in formation, then unwind.
        for (let j = 0; j < fronts + 5; j++) {
          const a = TAU * j / (fronts + 5) + axis + 0.27 * sin(rhythm);
          for (let i = 0; i < 12; i++) {
            const u = i / 11;
            polar(a + direction * (1 - u) * (1 + cos(rhythm)), 0.16 + u * 0.66,
              0.68 + 0.46 * u, 0.76 + 0.24 * cos(5 * u - rhythm));
          }
        }
        break;
      case 'speaking':
        // Symmetric columns rise and fall in syllables around the equator.
        for (let i = -9; i <= 9; i++) {
          const x = i * 0.089;
          const envelope = 0.45 + 0.55 * sin(2 * rhythm + 0.8 * sin(3 * cycle)) ** 2;
          const height = envelope * (1 - x * x) * (0.18 + 0.53 * sin(2 * rhythm + 6 * x + sin(9 * x - cycle)) ** 2);
          for (let j = -9; j <= 9; j++) {
            const y = j * 0.073;
            dot(x, y, 1.03, Math.min(1, Math.max(0, (height - abs(y)) * 14)), i % 3 ? options.ink : options.accent);
          }
        }
        break;
      case 'connecting':
        for (const side of [-1, 1]) {
          const gap = 0.35 + 0.17 * cos(rhythm);
          for (let i = 0; i < 48; i++) {
            const a = TAU * i / 48 + side * turn;
            dot(side * gap + 0.34 * cos(a), 0.36 * sin(a) + 0.12 * side * sin(rhythm),
              0.97 + 0.43 * cos(a - side * turn), 0.93, side > 0 ? options.ink : options.accent);
          }
        }
        break;
      case 'reading':
        for (let j = -3; j <= 3; j++) {
          const focus = exp(-1.9 * (j - 3 * sin(rhythm)) ** 2);
          for (let i = -9; i <= 9; i++) {
            const x = i * 0.073 * (1 - 0.028 * j * j);
            dot(x, j * 0.16 + 0.028 * wave * sin(5 * x - rhythm),
              0.72 + 0.5 * focus, 0.28 + 0.72 * focus);
          }
        }
        break;
      case 'analyzing':
        for (let i = -5; i <= 5; i++) {
          for (let j = -5; j <= 5; j++) {
            if (i * i + j * j > 30) continue;
            const scan = 0.5 + 0.5 * cos(0.77 * (i + j) - 2 * rhythm);
            dot(i * 0.143, j * 0.143, 0.65 + scan ** 3, 0.34 + 0.66 * scan);
          }
        }
        break;
      case 'planning':
        for (let j = 1; j <= 3; j++) {
          const sides = 3 + j;
          for (let i = 0; i < sides; i++) {
            const step = TAU / sides;
            const a = i * step + (j === 2 ? -turn : turn) + axis;
            const r = 0.27 * j;
            for (let k = 0; k < 5 * j; k++) {
              const u = k / (5 * j);
              dot(r * ((1 - u) * cos(a) + u * cos(a + step)), r * ((1 - u) * sin(a) + u * sin(a + step)),
                k ? 0.72 : 1.3, k ? 0.72 : 1);
            }
          }
        }
        break;
      case 'writing':
        for (let i = 0; i <= 136; i++) {
          const u = i / 136;
          const head = (1 + sin(rhythm)) / 2;
          polar(4.5 * PI * u - turn, 0.08 + 0.75 * u,
            0.72 + 0.86 * exp(-500 * (u - head) ** 2), 0.63 + 0.36 * cos(6 * (u - head)));
        }
        break;
      case 'generating':
        for (let i = 0; i < 176; i++) {
          const a = TAU * i / 176 + cycle;
          const petal = cos((fronts + 2) * (a - axis) - turn);
          const r = 0.53 + (0.21 + 0.1 * sin(rhythm)) * petal;
          polar(a, r, 0.93 + 0.24 * petal, 0.91);
        }
        break;
      case 'checking':
        for (let i = 0; i <= 40; i++) {
          const u = i / 40;
          const x = u - 0.52;
          const y = u < 0.35 ? u : 0.35 - (u - 0.35) * 1.14;
          const tip = (1 + sin(rhythm)) / 2;
          dot(x, y, 1.26 + 0.46 * exp(-150 * (u - tip) ** 2), 0.64 + 0.36 * Math.tanh((tip - u) * 9));
        }
        break;
      case 'syncing':
        for (const side of [0, PI]) {
          for (let i = 0; i < 52; i++) {
            const u = i / 52;
            polar(turn + side - 2.85 * u, 0.64 - 0.24 * u ** 2, 1.7 - 1.15 * u,
              1 - u ** 2, side ? options.ink : options.accent);
          }
        }
        break;
      case 'retrying': {
        const head = axis + 2.8 * sin(rhythm - 0.68 * sin(rhythm));
        for (let i = 0; i < 80; i++) {
          const u = i / 80;
          polar(head - 4.85 * u, 0.57 + 0.08 * sin(PI * u + rhythm), 1.27 - 0.65 * u, 1 - 0.75 * u);
        }
        polar(head, 0.57 + 0.08 * sin(rhythm), 2.24);
        break;
      }
      case 'waiting':
        for (let j = -1; j <= 1; j++) {
          const lift = ((1 + cos(2 * rhythm - 1.32 * j)) / 2) ** 3;
          dot(0.32 * j, 0.05 - 0.21 * lift, 2.35 + 0.58 * lift, 0.6 + 0.4 * lift);
        }
        break;
      case 'idle':
        for (let i = 0; i < 38; i++) {
          polar(TAU * i / 38 + 0.42 * sin(cycle), 0.32 + 0.12 * sin(cycle + axis), 0.87, 0.83);
        }
        break;
    }
  }
}

// Each design sets the number of wave fronts, the signed cadence and the
// axis they travel along. Only whole revolutions enter the periodic terms.
function actionField(draw, options, cycle, spin, profile) {
  const { sin, cos } = Math;
  const mix = options.mix ?? { [options.activity]: 1 };
  const amount = options.intensity / 100;
  if (!amount || mix.original === 1) return null;
  const { fronts, cadence, axis } = profile;
  const strength = amount * (1 - (mix.original || 0));
  const listen = (mix.listening || 0) * amount;
  const search = (mix.searching || 0) * amount;
  const think = (mix.thinking || 0) * amount;
  const solve = (mix.solving || 0) * amount;
  const speak = (mix.speaking || 0) * amount;
  const connect = (mix.connecting || 0) * amount;
  const read = (mix.reading || 0) * amount;
  const analyze = (mix.analyzing || 0) * amount;
  const plan = (mix.planning || 0) * amount;
  const write = (mix.writing || 0) * amount;
  const generate = (mix.generating || 0) * amount;
  const check = (mix.checking || 0) * amount;
  const sync = (mix.syncing || 0) * amount;
  const retry = (mix.retrying || 0) * amount;
  const wait = (mix.waiting || 0) * amount;
  const idle = (mix.idle || 0) * amount;
  const rhythm = Math.abs(cadence) * cycle + axis + 0.36 * sin(cycle + axis);
  drawCurrents(draw, options, cycle, spin, profile, mix, rhythm);
  const sweep = cadence * cycle + axis + 0.45 * sin(2 * cycle) - spin;
  const focus = (1 - cos(rhythm)) / 2;
  const voice = (0.55 + 0.45 * sin(2 * rhythm + 0.75 * sin(3 * cycle))) * (0.7 + 0.3 * cos(3 * cycle));
  const lock = solve * focus ** 2;
  const scanX = cos(spin), scanY = sin(spin);
  const pause = (1 + cos(cycle)) / 2;
  return (point, depth) => {
    const r = Math.hypot(point.x, point.y) / 77;
    const a = Math.atan2(point.y, point.x);
    const band = fronts * (a - axis);
    const inner = Math.max(0, 1 - r * r);
    let turn = 0, pull = 0, light = 0;
    if (listen) {
      // A soft intake followed by an inward travelling echo.
      const echo = cos(10 * r + 2 * rhythm + 0.75 * sin(band));
      pull += listen * (0.07 * focus + inner * (0.12 + 0.48 * echo));
      light += listen * (0.52 * echo + 0.12);
    }
    if (search) {
      const distance = a - sweep + 0.55 * (1 - r) * Math.sign(cadence);
      const beam = ((1 + cos(distance)) / 2) ** (4 + fronts);
      turn += search * 0.78 * sin(distance) * (1 - depth * 0.4);
      light += search * (1.3 * beam - 0.3);
    }
    if (think) {
      const eddy = sin(band + rhythm * Math.sign(cadence) - 3 * depth);
      turn += think * (1.72 * depth * sin(rhythm) + 0.32 * eddy);
      light += think * 0.46 * eddy;
    }
    if (solve) {
      // Gather the marks into spokes and release them on the next beat.
      const spoke = band * 2 + 0.35 * sin(cycle);
      turn -= lock * 0.46 / fronts * sin(spoke);
      pull += lock * inner * 0.45;
      light += lock * (0.24 + 0.5 * cos(spoke));
    }
    if (speak) {
      const wave = sin(2 * rhythm - 8 * r + 0.5 * cos(band));
      pull += speak * (0.18 * (1 - voice) - 0.45 * voice * inner * wave);
      light += speak * (0.57 * voice + 0.4 * wave - 0.2);
    }
    if (connect) {
      const arc = a - axis + 0.28 * sin(band);
      const gap = Math.PI * focus;
      const pair = ((1 + cos(arc - gap)) / 2) ** 6 + ((1 + cos(arc + gap)) / 2) ** 6;
      turn -= connect * 0.64 * cos(gap) * sin(arc);
      light += connect * (0.85 * pair - 0.23);
    }
    if (read) {
      // Keep the reading line horizontal even as the sphere rotates.
      const row = (point.y * scanX + point.x * scanY) / 77 - 0.87 * sin(rhythm);
      const line = Math.exp(-32 * row * row);
      light += read * (1.15 * line - 0.21);
      turn += read * 0.32 * line;
    }
    if (analyze) {
      const lattice = cos(12 * r - rhythm) * cos(band + rhythm);
      turn += analyze * 0.26 * lattice;
      light += analyze * (0.8 * lattice + 0.08);
    }
    if (plan) {
      const rings = sin(16 * r + axis);
      pull += plan * inner * 0.25 * rings * focus;
      light += plan * (0.55 * cos(16 * r + axis - rhythm) + 0.09);
    }
    if (write) {
      const stroke = a - sweep - 5 * r;
      const trail = ((1 + cos(stroke)) / 2) ** 5;
      turn += write * 0.54 * trail;
      light += write * (1.05 * trail - 0.14);
    }
    if (generate) {
      const bloom = (1 + cos(band + 3 * r - rhythm)) / 2;
      pull -= generate * inner * 0.52 * bloom;
      light += generate * (0.78 * bloom - 0.22);
    }
    if (check) {
      const flash = ((1 + cos(rhythm + 2 * r)) / 2) ** 6;
      pull += check * 0.09 * focus;
      light += check * (0.88 * flash - 0.18);
    }
    if (sync) {
      const pair = sin(2 * (a - sweep) + 2 * depth);
      turn += sync * 0.4 * pair;
      light += sync * 0.56 * pair;
    }
    if (retry) {
      const rewind = sin(rhythm - 0.8 * sin(rhythm));
      turn -= retry * 1.32 * rewind;
      light += retry * 0.42 * cos(a + 2 * rewind);
    }
    if (wait) {
      const beacon = ((1 + cos(3 * (a - axis) - cycle)) / 2) ** 5;
      light += wait * (0.72 * beacon - 0.25);
      pull += wait * 0.08 * pause;
    }
    if (idle) {
      light -= idle * (0.35 - 0.16 * sin(cycle + depth));
      pull += idle * 0.06 * pause;
    }
    const edge = Math.min(1, inner * 2.5);
    // Open the center and ease outward travel to a stop at the sphere's edge.
    pull -= inner * (0.41 * strength + 0.22 * idle);
    if (pull < 0 && r > 0 && r < 1) {
      const room = (1 - r) / r;
      pull = -room * Math.tanh(-pull / room);
    }
    point.visibility = 1 - strength * (0.04 + 0.74 * edge);
    turn *= edge;
    const c = cos(turn), s = sin(turn);
    const { x, y } = point;
    point.x = (1 - pull) * (x * c - y * s);
    point.y = (1 - pull) * (x * s + y * c);
    point.light = Math.min(1, point.light + Math.max(light, -point.light * (0.26 + 0.6 * edge)));
    return point;
  };
}

export function orb(ctx, phase, options, pitch, roll, profile) {
  const { sin, cos } = Math;
  const cycle = phase * TAU;
  const flow = options.swell / 100;
  const t = cycle + flow * (0.19 * sin(cycle) - 0.06 * sin(2 * cycle));
  // Contract a little faster than the release. Each layer takes the turn
  // slightly later than the one ahead. Whole turns keep the seam smooth.
  const beat = options.beats * cycle;
  const pulse = options.pulse / 100;
  const breath = 1 - 0.24 * pulse * (0.5 + 0.5 * cos(beat + 0.24 * sin(beat)));
  // The spin has its own easing, independent of the pulse rhythm.
  const spin = options.turns * (cycle - 0.085 * sin(2 * cycle));
  const twist = options.twist / 100;
  ctx.scale(breath, breath);
  const tilt = pitch + 0.08 * flow * sin(t);
  const bank = roll + options.angle * TAU / 360 + 0.09 * flow * sin(2 * t - 1);
  const cp = cos(tilt), sp = sin(tilt), cr = cos(bank), sr = sin(bank);
  const weight = options.weight / 100;
  const glow = options.glow / 100;
  const depthFade = options.depth / 100;
  ctx.lineCap = 'round';

  function project([x, y, z]) {
    // The secondary wave lags the travelling crest, displacing the next
    // layer sideways as the first one settles. Both close at a whole turn.
    const wave = sin(3 * y + 2 * x - 2 * t);
    const drift = flow * 0.19 * sin(3 * y - 2 * t - 0.65);
    const side = x * cos(drift) + z * sin(drift);
    const back = z * cos(drift) - x * sin(drift);
    const up = y * cp - back * sp;
    const depth = y * sp + back * cp;
    const curl = flow * (0.14 * wave + 0.08 * sin(4 * back - 3 * x + 3 * t));
    const lag = twist * depth * (0.65 * sin(2 * t - depth) + 0.36 * cos(t));
    const c = cos(curl + lag), s = sin(curl + lag);
    const u = side * cr - up * sr, v = side * sr + up * cr;
    const scale = 76 / (1 - 0.13 * depth);
    const light = 0.52 + 0.45 * depth + 0.1 * wave;
    const point = {
      x: scale * (u * c - v * s),
      y: scale * (u * s + v * c),
      light: 1 - depthFade * (1 - Math.min(1, Math.max(0, light))),
    };
    return applyAction ? applyAction(point, depth) : point;
  }

  function draw(p, size, opacity, color) {
    const radius = weight * size * (1.02 + 1.1 * p.light);
    const alpha = opacity * (0.1 + 0.9 * p.light) * (p.visibility ?? 1);
    if (alpha <= 0) return p;
    ctx.fillStyle = color;
    // Soft penumbra and a sharp centre, both scaled with the artwork.
    for (const scale of [3.1, 1.8, 1]) {
      ctx.globalAlpha = alpha * (scale === 1 ? 1 : glow * (scale > 2 ? 0.055 : 0.16));
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius * scale, 0, TAU);
      ctx.fill();
    }
    return p;
  }

  function bead(position, size = 1, opacity = 1, color = options.ink) {
    return draw(project(position), size, opacity, color);
  }

  function rim(opacity) {
    for (let i = 0; i < 64; i++) {
      const a = TAU * i / 64 + t;
      const light = 0.73 + 0.26 * sin(3 * a - 2 * t);
      const point = { x: 77 * cos(a), y: 77 * sin(a), light };
      draw(applyAction ? applyAction(point, 0) : point, 0.89, opacity, options.accent);
    }
  }

  function link(a, b, width = 0.65, opacity = 1, color = options.accent) {
    ctx.lineWidth = width * weight;
    ctx.strokeStyle = color;
    ctx.globalAlpha = opacity * (0.1 + 0.45 * (a.light + b.light)) * (a.visibility ?? 1);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  const applyAction = actionField(draw, options, cycle, spin, profile);
  ctx.rotate(spin);
  return { t, bead, link, project, rim };
}
