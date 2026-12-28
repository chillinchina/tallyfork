// Elevation controls for one continuous terrain tile, in contour intervals.
// Cubic B-splines round the ridges and join opposite edges with matching slopes.
const elevations = [
  [7, 7.8, 2.4, 2.5, -1.4, -3.3, -2.3, -1.9, 1.9, 4, 1.5, 3, 0.4, 0.1, 4.7, -0.5, -4.5, -2.1, 1.2, 4.2],
  [6.4, 5.8, 1.9, 2.3, -1.9, 0.1, 2.7, -2.2, -2.8, -0.2, 0.6, 4.3, 1.8, -1.2, 3.8, 1.6, -3.3, -1.4, 1.7, 4.6],
  [4, 1.1, 2.1, 3.8, 2.5, 3.4, 5.7, 2.5, -2.3, -3.4, -2.3, 2.3, 2.7, -2.4, 1.3, 0.9, -2.3, 0.5, 2.7, 4.4],
  [1.3, 3, 6.4, 6, 3.2, 2, 5.3, 4.5, -1.3, -3.2, -2.6, -1.7, -0.1, -1.7, -0.9, -2, -0.2, 3.1, 3.3, 2.8],
  [3, 4.1, 6.2, 6.5, 0.9, -2.1, 1.3, 2, -2.5, -3.9, -1.7, -2.6, 0, 1.6, -1.7, -3.9, -1.4, 1.5, 2.3, 2.6],
  [4.9, 5.4, 5.3, 5, -0.7, -4.8, -2.5, 1.1, -2.3, -5.1, -3.5, -3, 0.4, 4.1, 3.2, 1.6, 0.2, -0.5, 0.6, 2.3],
  [3.9, 3.4, 0.2, -1.1, -3.6, -4.9, -3.2, 0.5, -0.4, 0.1, 1.7, 1.5, 1.3, 3.2, 6.4, 5.6, 0.8, -1.1, -0.4, 1.4],
  [2.6, -0.3, -4.4, -4.1, -2.3, -1.7, -3.6, -3.1, 0.3, 2.3, 3.7, 6, 2.5, 0.3, 4.5, 5.1, 0.7, -0.5, 0.2, 1.5],
  [4.1, 0.2, -3.5, -3.1, -2.5, 1.4, 1.2, -1.7, 0.5, -0.7, -0.8, 5.6, 4.2, 2.5, 5.2, 5.8, 3.1, 1.4, 1.6, 2.8],
  [5.8, 1.7, -0.8, -1.8, -4, -0.4, 2.1, 0.6, 1.3, -0.1, -2.6, 0.1, 3.2, 6.3, 4.3, 1.4, 2.4, 2.6, 2.9, 4.3],
  [4.9, 3.1, 1.1, -0.8, -2.5, -1.5, 0.3, 1.2, 1.7, 0.4, -2.5, -2.8, 0.5, 3.5, 2.1, 0.9, 2.3, 2.8, 3.1, 4.2],
  [4.5, 4, 2.1, 0.1, -1.1, -1.9, -1.2, 0.8, 2.2, 1.7, -0.1, -1.1, -0.1, 1.2, 1.1, 0.2, 0.4, 1.1, 2.3, 3.6],
  [5.7, 5.7, 2.7, 1.3, -0.8, -2.8, -2.5, -0.1, 2.9, 3.6, 1.8, 1.1, 0.4, 1, 2.2, -0.6, -2.4, -1.1, 1.3, 3.7],
];
const knotSpacing = 28;
const fieldWidth = 462;
const fieldHeight = 257;

function splineAxis(count, extent, centre, knotCount) {
  return Array.from({ length: count + 1 }, (_, i) => {
    const coordinate = (centre + (i / count - 0.5) * extent) / knotSpacing;
    const knot = Math.floor(coordinate);
    const t = coordinate - knot;
    const t2 = t * t;
    const t3 = t2 * t;
    const indices = [knot - 1, knot, knot + 1, knot + 2].map(index => (index % knotCount + knotCount) % knotCount);
    const weights = [(1 - t) ** 3, 3 * t3 - 6 * t2 + 4, -3 * t3 + 3 * t2 + 3 * t + 1, t3].map(weight => weight / 6);
    return { indices, weights };
  });
}

export function sampleTerrain(width, height, zoom, intensity) {
  // Equal horizontal and vertical scale keeps the landforms round on tall hosts.
  const baseScale = Math.max(Math.sqrt(width * height / (fieldWidth * fieldHeight)), height / 360, width / 610);
  const scale = baseScale * zoom / 100;
  const extentX = width / scale;
  const extentY = height / scale;
  const spacing = Math.max(2.35, extentX / 280, extentY / 240, Math.sqrt(extentX * extentY / 24000));
  const columns = Math.max(2, Math.ceil(extentX / spacing));
  const rows = Math.max(2, Math.ceil(extentY / spacing));
  const stride = columns + 1;
  const values = new Float32Array(stride * (rows + 1));
  const xs = splineAxis(columns, extentX, fieldWidth / 2, elevations[0].length);
  const ys = splineAxis(rows, extentY, fieldHeight / 2, elevations.length);
  for (let y = 0; y <= rows; y++) {
    for (let x = 0; x <= columns; x++) {
      let elevation = 0;
      for (let j = 0; j < 4; j++) {
        const ridge = elevations[ys[y].indices[j]];
        let along = 0;
        for (let i = 0; i < 4; i++) along += ridge[xs[x].indices[i]] * xs[x].weights[i];
        elevation += along * ys[y].weights[j];
      }
      values[y * stride + x] = elevation * intensity / 100;
    }
  }

  // Only the cells that can contain a given elevation need visiting per frame.
  const bands = new Map();
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const cell = y * stride + x;
      const a = values[cell], b = values[cell + 1], c = values[cell + stride + 1], d = values[cell + stride];
      const low = Math.floor(Math.min(a, b, c, d));
      const high = Math.floor(Math.max(a, b, c, d));
      for (let band = low; band <= high; band++) {
        if (!bands.has(band)) bands.set(band, []);
        bands.get(band).push(cell);
      }
    }
  }
  const first = new Int32Array(values.length * 2).fill(-1);
  const second = new Int32Array(first.length).fill(-1);
  return { stride, values, bands, dx: width / columns, dy: height / rows, first, second, crossings: [] };
}

// Top, right, bottom and left intersections of the marching square are 0..3.
const connections = [
  [], [3, 0], [0, 1], [3, 1], [1, 2], [], [0, 2], [3, 2],
  [2, 3], [0, 2], [], [1, 2], [3, 1], [0, 1], [3, 0], [],
];
const aroundFirstDiagonal = [0, 1, 2, 3];
const aroundSecondDiagonal = [3, 0, 1, 2];

// An intersection belongs to a grid edge. Neighbouring cells share its ID,
// so a whole contour can be stroked in one pass with smooth joins.
function connect(mesh, edge, neighbour) {
  if (mesh.first[edge] === -1) {
    mesh.crossings.push(edge);
    mesh.first[edge] = neighbour;
  } else {
    mesh.second[edge] = neighbour;
  }
}

function trace(ctx, mesh, start, level) {
  const { stride, values, first, second, dx, dy } = mesh;
  let edge = start;
  let previous = -1;
  while (edge >= 0 && first[edge] >= 0) {
    const node = edge >> 1;
    const vertical = edge & 1;
    const fraction = (level - values[node]) / (values[node + (vertical ? stride : 1)] - values[node]);
    const x = (node % stride + (vertical ? 0 : fraction)) * dx;
    const y = (Math.floor(node / stride) + (vertical ? fraction : 0)) * dy;
    if (previous === -1) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    const next = first[edge] === previous ? second[edge] : first[edge];
    first[edge] = -2;
    previous = edge;
    edge = next;
  }
  if (edge === start) ctx.closePath();
}

function contour(ctx, mesh, cells, level, ids) {
  const { values, stride, crossings, first, second } = mesh;
  for (const cell of cells) {
    const a = values[cell], b = values[cell + 1], c = values[cell + stride + 1], d = values[cell + stride];
    const mask = Number(a >= level) + 2 * (b >= level) + 4 * (c >= level) + 8 * (d >= level);
    if (mask === 0 || mask === 15) continue;
    ids[0] = 2 * cell;
    ids[1] = 2 * (cell + 1) + 1;
    ids[2] = 2 * (cell + stride);
    ids[3] = 2 * cell + 1;
    let edges = connections[mask];
    if (mask === 5 || mask === 10) {
      // Resolve a saddle by the sign of the bilinear height determinant.
      edges = (a - level) * (c - level) > (b - level) * (d - level) ? aroundFirstDiagonal : aroundSecondDiagonal;
    }
    for (let i = 0; i < edges.length; i += 2) {
      const from = ids[edges[i]], to = ids[edges[i + 1]];
      connect(mesh, from, to);
      connect(mesh, to, from);
    }
  }
  ctx.beginPath();
  // Open paths start at the viewport boundary. The rest are closed rings.
  for (const edge of crossings) {
    if (first[edge] >= 0 && second[edge] === -1) trace(ctx, mesh, edge, level);
  }
  for (const edge of crossings) {
    if (first[edge] >= 0) trace(ctx, mesh, edge, level);
  }
  ctx.stroke();
  for (const edge of crossings) {
    first[edge] = -1;
    second[edge] = -1;
  }
  crossings.length = 0;
}

function phase(time, offset) {
  // Both rhythms always travel forwards, even at the softest part of the breath.
  return (0.5 + time / 4 + 0.088 * (Math.sin(time * Math.PI / 2 + offset) - Math.sin(offset))
    + 0.045 * Math.sin(time * Math.PI / 4)) % 1;
}

export function paintTerrain(ctx, mesh, width, height, options, time) {
  ctx.globalAlpha = 1;
  ctx.fillStyle = options.backgroundColor;
  ctx.fillRect(0, 0, width, height);
  ctx.lineWidth = Math.min(1.9, Math.max(0.9, 0.64 + 0.36 * Math.sqrt(width * height / (fieldWidth * fieldHeight))));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const ridge = phase(time, 0);
  const basin = phase(time, 1.7);
  const ids = new Int32Array(4);
  for (const [band, cells] of mesh.bands) {
    const progress = band >= 0 ? ridge : basin;
    const level = band >= 0 ? band + progress : band + 1 - progress;
    const birth = Math.min(1, progress / 0.37);
    ctx.globalAlpha = band === 0 || band === -1 ? birth * birth * (3 - 2 * birth) : 1;
    ctx.strokeStyle = band >= 0 ? options.ridgeColor : options.basinColor;
    contour(ctx, mesh, cells, level, ids);
  }
  ctx.globalAlpha = 1;
}
