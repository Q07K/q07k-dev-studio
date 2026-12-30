export type Spot = { edge: number; x: number; y: number };
export type Point = { x: number; y: number };
export const home: Spot = { edge: 1, x: 1, y: 0.5 };
export const normals = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
export const clamp = (n: number, low: number, high: number) =>
  Math.max(low, Math.min(high, n));
export function parseSpot(raw: string | null): Spot {
  try {
    const p = JSON.parse(raw ?? "null");
    if (
      p &&
      [-1, 0, 1, 2, 3].includes(p.edge) &&
      [p.x, p.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1)
    )
      return p;
  } catch {
    /* Fall back to the right edge if preferences were damaged. */
  }
  return home;
}
export function locate(p: Spot, w: number, h: number, dragging = false): Point {
  const pad = dragging ? 28 : p.edge < 0 ? 102 : 126;
  const px = Math.min(w / 2, pad),
    py = Math.min(h / 2, pad);
  return {
    x: p.edge === 0 ? 0 : p.edge === 1 ? w : clamp(p.x * w, px, w - px),
    y: p.edge === 2 ? 0 : p.edge === 3 ? h : clamp(p.y * h, py, h - py),
  };
}
// Keep the same offset on the opposite bezel when a saved edge becomes a taskbar.
export function safeSpot(p: Spot, blocked: readonly number[]): Spot {
  if (p.edge < 0 || !blocked.includes(p.edge)) return p;
  const edge = [p.edge ^ 1, 1, 0, 2, 3].find((e) => !blocked.includes(e));
  if (edge === undefined) return { edge: -1, x: 0.5, y: 0.5 };
  const offset = p.edge < 2 ? p.y : p.x;
  return edge < 2
    ? { edge, x: edge, y: offset }
    : { edge, x: offset, y: edge - 2 };
}
export function edgeAt(
  x: number,
  y: number,
  w: number,
  h: number,
  old = -1,
  blocked: readonly number[] = [],
) {
  const gap = [x, w - x, y, h - y].map((n, i) =>
      blocked.includes(i) ? Infinity : n,
    ),
    d = Math.min(...gap);
  return old >= 0 && gap[old] < 68 && gap[old] < d + 16
    ? old
    : d <= 57
      ? gap.indexOf(d)
      : -1;
}
export function buttons(edge: number) {
  const [nx, ny] = normals[edge] ?? [1, 0];
  return Array.from({ length: 5 }, (_, i) => {
    const k = (i - 2) * (edge === 1 || edge === 3 ? -1 : 1);
    const angle =
      edge < 0
        ? -Math.PI / 2 + (i * 2 * Math.PI) / 5
        : Math.atan2(ny, nx) + k * 0.6;
    const r = edge < 0 ? 72 : 96;
    return {
      dx: Math.cos(angle) * r,
      dy: Math.sin(angle) * r,
      lag: edge < 0 ? 0 : Math.abs(k) * 19,
    };
  });
}

// Local x points inward. The mirrored Beziers run tangent to the bezel
// before stretching into a thin neck and a circular tip.
export function tether(pull: number, kick = 0, stretch = 0) {
  const d = Math.max(1.5, 4 + kick * 0.55);
  const rest = [
    0,
    23,
    0,
    19,
    0.07 * d,
    16,
    0.25 * d,
    13,
    0.43 * d,
    10,
    0.68 * d,
    8,
    0.82 * d,
    6,
    0.96 * d,
    4,
    d,
    2,
    d,
    0,
  ];
  const extended = [
    0, 22, 0, 9, 7, 2, 15, 2, 30, 2, 36, 27, 57, 27, 71.91, 27, 84, 14.91, 84,
    0,
  ];
  // Resting dimensions are exactly 56 × 6 CSS pixels on every edge.
  return rest.map((v, i) => {
    const scale = i % 2 ? 28 / 23 : 1.5;
    // Once the neck is taut, let the head follow the pointer up to release.
    const shift = i >= 8 && i % 2 === 0 ? stretch : 0;
    return v * scale * (1 - pull) + (extended[i] + shift) * pull;
  });
}
export type Rect = [number, number, number, number];
export function mask(x: number, y: number, edge: number, open: boolean): Rect {
  if (open) return [x - 129, y - 129, x + 129, y + 129];
  // At rest Windows must not paint or intercept clicks below the 56 × 6 grip.
  const rx = edge === 0 || edge === 1 ? 6 : 28;
  const ry = edge === 2 || edge === 3 ? 6 : 28;
  return [x - rx, y - ry, x + rx, y + ry];
}
export function physical(rect: Rect, ratio: number): Rect {
  return rect.map((n, i) =>
    i < 2 ? Math.floor(n * ratio) : Math.ceil(n * ratio),
  ) as Rect;
}

const samples = 16;
function cubic(a: number, b: number, c: number, d: number, t: number) {
  const u = 1 - t;
  return u * u * u * a + 3 * u * t * (u * b + t * c) + t * t * t * d;
}

// The three Beziers are monotone in depth, even at maximum stretch.
// One intersection gives both ends of an entire supersampled scanline.
function halfSpan(p: number[], depth: number) {
  if (depth >= p[18]) return 0;
  if (depth <= 0) return p[1];
  const i = depth < p[6] ? 0 : depth < p[12] ? 6 : 12;
  let lo = 0,
    hi = 1;
  for (let n = 0; n < 14; n++) {
    const t = (lo + hi) / 2;
    if (cubic(p[i], p[i + 2], p[i + 4], p[i + 6], t) < depth) lo = t;
    else hi = t;
  }
  return cubic(p[i + 1], p[i + 3], p[i + 5], p[i + 7], (lo + hi) / 2);
}

// Local rows run from the bezel toward the tip. Sum horizontal runs using
// their endpoints instead of allocating a 16x bitmap on every pointer move.
export function gripRaster(
  x: number,
  y: number,
  edge: number,
  ratio: number,
  pull = 0,
  kick = 0,
  stretch = 0,
) {
  const ball = edge < 0;
  const [nx, ny] = normals[edge] ?? [0, 1];
  const sign = nx || ny;
  const curve = tether(pull, kick, stretch);
  const center = (nx ? y : x) * ratio;
  const anchor = (nx ? x : y) * ratio;
  const start = ball
    ? Math.floor(anchor - 27 * ratio) - 1
    : Math.floor(sign * anchor);
  // Reserve a transparent row for the filter as the moving tip crosses
  // pixel boundaries. Fade it out before switching to the folded hit mask.
  const motion = Math.min(1, Math.abs(curve[18] - 6) * ratio);
  const end = ball
    ? Math.ceil(anchor + 27 * ratio) + 1
    : Math.ceil(sign * anchor + curve[18] * ratio) + (motion ? 1 : 0);
  const low = Math.floor(center - 28 * ratio);
  const span = Math.ceil(center + 28 * ratio) - low;
  const depth = end - start;
  const width = nx ? depth : span,
    height = nx ? span : depth;
  const origin = sign > 0 ? start : -end;
  const left = nx ? origin : low,
    top = nx ? low : origin;
  const coverage = new Float32Array(span * depth);
  const runs = new Int32Array(span + 2);
  for (let d = 0; d < depth; d++) {
    runs.fill(0);
    for (let s = 0; s < samples; s++) {
      const z = (start + d + (s + 0.5) / samples - sign * anchor) / ratio;
      const r =
        (ball ? Math.sqrt(Math.max(0, 27 * 27 - z * z)) : halfSpan(curve, z)) *
        ratio;
      if (!r) continue;
      const l = Math.round((center - low - r) * samples);
      const h = Math.round((center - low + r) * samples);
      // Integrate the two fractional end pixels and the solid run between.
      const a = Math.floor(l / samples),
        b = Math.floor(h / samples);
      runs[a] += samples - (l % samples);
      runs[a + 1] += l % samples;
      runs[b] -= samples - (h % samples);
      runs[b + 1] -= h % samples;
    }
    let sum = 0;
    for (let j = 0; j < span; j++) {
      sum += runs[j];
      coverage[d * span + j] = (sum * 255) / (samples * samples);
    }
  }
  const data = new Uint8ClampedArray(width * height * 4);
  const strips: Rect[] = [];
  // Keep the same depth filter at rest and in motion. As the sides become
  // vertical, blend across the sides of the neck and the floating circle too.
  const side = 0.15 * (ball ? 1 : Math.min(1, 3 * pull));
  for (let d = 0; d < depth; d++) {
    const row = sign > 0 ? d : depth - 1 - d;
    let lo = span,
      hi = 0;
    for (let j = 0; j < span; j++) {
      const i = d * span + j;
      const a = coverage[i];
      const prev = d > 0 ? coverage[i - span] : a;
      const next = d + 1 < depth ? coverage[i + span] : a;
      const l = j > 0 ? coverage[i - 1] : 0;
      const r = j + 1 < span ? coverage[i + 1] : 0;
      const blend = !ball && motion && d >= depth - 2 ? 0.15 * motion : 0.15;
      const alpha = Math.round(
        a + blend * (prev + next - 2 * a) + side * (l + r - 2 * a),
      );
      if (!alpha) continue;
      data[4 * (nx ? j * width + row : row * width + j) + 3] = alpha;
      lo = Math.min(lo, j);
      hi = j + 1;
    }
    if (hi > lo && !ball && !pull && !kick)
      strips.push(
        nx
          ? [left + row, top + lo, left + row + 1, top + hi]
          : [left + lo, top + row, left + hi, top + row + 1],
      );
  }
  return { left, top, width, height, data, strips };
}

// Keep the button's accessible center inside the display on all four edges.
export function gripBounds(
  x: number,
  y: number,
  edge: number,
  w: number,
  h: number,
): Rect {
  const [l, t, r, b] = mask(x, y, edge, false);
  return [Math.max(0, l), Math.max(0, t), Math.min(w, r), Math.min(h, b)];
}
