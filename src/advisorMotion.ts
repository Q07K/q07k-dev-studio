// Units are CSS pixels and seconds. Frequency and damping are per unit mass.
export const motionProfiles = [
  {
    name: "정밀 추적",
    omega: 66,
    damping: 0.9,
    lag: 5,
    stretch: 0.22,
    taper: 0.12,
    bend: 0.06,
  },
  {
    name: "물방울",
    omega: 19,
    damping: 0.34,
    lag: 17,
    stretch: 0.82,
    taper: 0.83,
    bend: 0.82,
  },
  {
    name: "젤리",
    omega: 32,
    damping: 0.28,
    lag: 15,
    stretch: 0.51,
    taper: 0.05,
    bend: 0.18,
  },
  {
    name: "긴 꼬리",
    omega: 24,
    damping: 0.42,
    lag: 22,
    stretch: 1.02,
    taper: 0.76,
    bend: 0.78,
  },
  {
    name: "묵직한 관성",
    omega: 18,
    damping: 0.39,
    lag: 24,
    stretch: 0.36,
    taper: 0.26,
    bend: 0.25,
  },
];
export type Profile = (typeof motionProfiles)[number];

const links = 7;
const point = (x: number, y: number) => ({ x, y, vx: 0, vy: 0 });
export function newDrop(x: number, y: number) {
  return {
    ...point(x, y),
    tx: x,
    ty: y,
    impact: 0,
    // Two components of the traceless deformation tensor.
    strain: point(0, 0),
    pressureX: 0,
    pressureY: 0,
    nodes: Array.from({ length: links + 1 }, () => point(x, y)),
    fx: new Float64Array(links + 1),
    fy: new Float64Array(links + 1),
  };
}
type Drop = ReturnType<typeof newDrop>;

// The contact point drives a chain of equal masses. Springs transmit
// tension in both directions. Dashpots dissipate relative motion, while
// drag against the environment damps translation of the whole drop.
export function advanceDrop(
  d: Drop,
  p: Profile,
  x: number,
  y: number,
  elapsed: number,
  driftX = 0,
  driftY = 0,
) {
  const dt = Math.min(0.1, Math.max(0, elapsed));
  if (!dt) return;
  const n = Math.ceil(dt * 900),
    h = dt / n;
  const { nodes, fx, fy } = d;
  const head = nodes[0];
  const vx = (x - d.tx) / dt,
    vy = (y - d.ty) / dt;
  // Lowest fixed/free mode of a chain with one pinned endpoint.
  const eigen = 2 * Math.sin(Math.PI / (4 * links + 2));
  const k = (p.omega / eigen) ** 2;
  const viscosity = (0.78 - 0.38 * p.bend) * Math.sqrt(k);
  const drag = Math.max(1, 2 * p.omega * p.damping - viscosity * eigen * eigen);
  const limit = 5 + p.lag * 0.55;
  for (let step = 1; step <= n; step++) {
    head.x = d.tx + ((x - d.tx) * step) / n;
    head.y = d.ty + ((y - d.ty) * step) / n;
    head.vx = vx;
    head.vy = vy;
    fx.fill(0);
    fy.fill(0);
    for (let i = 1; i <= links; i++) {
      const a = nodes[i - 1],
        b = nodes[i];
      const dx = a.x - b.x,
        dy = a.y - b.y;
      const stiffness =
        k * (1 + (0.35 * (dx * dx + dy * dy)) / (limit * limit));
      const sx = stiffness * dx + viscosity * (a.vx - b.vx);
      const sy = stiffness * dy + viscosity * (a.vy - b.vy);
      fx[i] += sx;
      fy[i] += sy;
      fx[i - 1] -= sx;
      fy[i - 1] -= sy;
    }
    for (let i = 1; i <= links; i++) {
      const b = nodes[i];
      // In free flight the whole body carries the release momentum.
      // Internal damping acts on motion relative to that moving frame.
      const rx = b.vx - driftX,
        ry = b.vy - driftY;
      const resistance =
        drag + Math.min(45, Math.hypot(rx, ry) * 0.029 * p.bend);
      b.vx += (fx[i] - resistance * rx) * h;
      b.vy += (fy[i] - resistance * ry) * h;
      b.x += b.vx * h;
      b.y += b.vy * h;
      // Keep the sheet connected on coalesced events and pointer jumps.
      const a = nodes[i - 1],
        dx = b.x - a.x,
        dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      if (length > limit) {
        const nx = dx / length,
          ny = dy / length;
        b.x = a.x + limit * nx;
        b.y = a.y + limit * ny;
        const out = Math.max(0, (b.vx - a.vx) * nx + (b.vy - a.vy) * ny);
        b.vx -= nx * out;
        b.vy -= ny * out;
      }
    }
    // A change in directional stress excites the lowest surface mode.
    // It survives a stop and relaxes independently of the centre of mass.
    const mid = nodes[3],
      q = d.strain;
    const norm = mid.vx ** 2 + mid.vy ** 2 + 520 ** 2;
    const px = (mid.vx ** 2 - mid.vy ** 2) / norm,
      py = (2 * mid.vx * mid.vy) / norm;
    const frequency = 21 + p.omega * 0.48,
      loss = 2 * frequency * p.damping;
    q.vx += 7.5 * (px - d.pressureX) - h * (frequency ** 2 * q.x + loss * q.vx);
    q.vy += 7.5 * (py - d.pressureY) - h * (frequency ** 2 * q.y + loss * q.vy);
    q.x += q.vx * h;
    q.y += q.vy * h;
    d.pressureX = px;
    d.pressureY = py;
  }
  d.tx = x;
  d.ty = y;
  d.x = nodes[3].x;
  d.y = nodes[3].y;
  d.vx = nodes[3].vx;
  d.vy = nodes[3].vy;
  d.impact *= Math.exp(-dt * 9);
}

// Trace the outer level set of overlapping density kernels. It can curve
// back on itself during a turn without rotating a template or flipping axes.
function contour(d: Drop, p: Profile) {
  const step = 1.5;
  const points = d.nodes.map((b, i) => {
    const scale = 0.47 + p.stretch * 0.82;
    const radius = 26 - (i / links) ** 0.8 * p.taper * 23;
    return { x: (b.x - d.tx) * scale, y: (b.y - d.ty) * scale, radius };
  });
  const xs = points.map((b) => b.x),
    ys = points.map((b) => b.y);
  const l = Math.floor(Math.min(...xs) / step) - 24;
  const t = Math.floor(Math.min(...ys) / step) - 24;
  const width = Math.ceil(Math.max(...xs) / step) - l + 25;
  const height = Math.ceil(Math.max(...ys) / step) - t + 25;
  const field = new Float32Array(width * height);
  const horizontal = new Float32Array(width);
  for (const b of points) {
    for (let j = 0; j < width; j++) {
      const dx = (j + l) * step - b.x;
      horizontal[j] = Math.exp((b.radius * b.radius - dx * dx) / 190);
    }
    for (let i = 0; i < height; i++) {
      const dy = (i + t) * step - b.y;
      if (Math.abs(dy) > 40) continue;
      const vertical = Math.exp((-dy * dy) / 190);
      for (let j = 0; j < width; j++)
        field[i * width + j] += horizontal[j] * vertical;
    }
  }
  // Start on the right of the grab point. Walk crossed cell edges in
  // winding order, with the interior to the right of the oriented curve.
  let col = -l,
    row = -t;
  while (field[row * width + col + 1] >= 1) col++;
  const first = col;
  const lines: number[] = [];
  let entry = 0;
  const offsets = [0, 1, width + 1, width, 0];
  for (let walk = 0; walk < width * height; walk++) {
    const k = row * width + col;
    const a = field[k + offsets[entry]],
      b = field[k + offsets[entry + 1]];
    const f = (1 - a) / (b - a);
    const u = entry === 0 ? f : entry === 1 ? 1 : entry === 2 ? 1 - f : 0;
    const v = entry === 0 ? 0 : entry === 1 ? f : entry === 2 ? 1 : 1 - f;
    lines.push((col + l + u) * step, (row + t + v) * step);
    let exit = (entry + 1) % 4;
    while (field[k + offsets[exit]] >= 1 === field[k + offsets[exit + 1]] >= 1)
      exit = (exit + 1) % 4;
    if (exit === 0) row--;
    else if (exit === 1) col++;
    else if (exit === 2) row++;
    else col--;
    entry = (exit + 2) % 4;
    if (row === -t && col === first && entry === 0) break;
  }
  return lines;
}

// Redistribute perimeter samples by arc length, then enforce constant
// projected area about the pinned point. The cursor stays inside the drop.
export function dropOutline(d: Drop, p: Profile, freedom = 1) {
  if (
    freedom === 0 ||
    (Math.hypot(d.strain.x, d.strain.y) < 0.0001 &&
      d.nodes.every((b) => Math.hypot(b.x - d.tx, b.y - d.ty) < 0.005))
  ) {
    const circle: number[] = [];
    for (let i = 0; i < 96; i++)
      circle.push(
        d.tx + 27 * Math.cos((i * Math.PI) / 48),
        d.ty + 27 * Math.sin((i * Math.PI) / 48),
      );
    return circle;
  }
  const lines = contour(d, p);
  lines.push(lines[0], lines[1]);
  const distances = [0];
  let length = 0;
  for (let i = 2; i < lines.length; i += 2) {
    length += Math.hypot(lines[i] - lines[i - 2], lines[i + 1] - lines[i - 1]);
    distances.push(length);
  }
  const out: number[] = [];
  let j = 0;
  for (let i = 0; i < 96; i++) {
    const s = (length * i) / 96;
    while (distances[j + 1] <= s) j++;
    const f = (s - distances[j]) / (distances[j + 1] - distances[j]);
    const a = j * 2;
    out.push(
      lines[a] + f * (lines[a + 2] - lines[a]),
      lines[a + 1] + f * (lines[a + 3] - lines[a + 1]),
    );
  }
  let twiceArea = 0;
  for (let i = 0; i < out.length; i += 2) {
    const k = (i + 2) % out.length;
    twiceArea += out[i] * out[k + 1] - out[k] * out[i + 1];
  }
  const scale = Math.sqrt((96 * 27 * 27 * Math.sin(Math.PI / 48)) / twiceArea);
  const q = d.strain;
  const gain = 1 / Math.max(1, Math.hypot(q.x, q.y) / 0.23);
  const a = gain * q.x,
    b = gain * q.y;
  const unit = scale / Math.sqrt(1 - a * a - b * b);
  for (let i = 0; i < out.length; i += 2) {
    const x = out[i],
      y = out[i + 1];
    const dx = unit * ((1 + a) * x + b * y);
    const dy = unit * (b * x + (1 - a) * y);
    const relaxed =
      freedom === 1
        ? 1
        : freedom + ((1 - freedom) * 27) / Math.max(0.1, Math.hypot(dx, dy));
    out[i] = d.tx + dx * relaxed;
    out[i + 1] = d.ty + dy * relaxed;
  }
  return out;
}

// Half-profile in (normal, tangent) coordinates. Match a radius-27
// circle at first contact, then let the contact patch grow underneath.
// Keeping the upper arc separate from the neck avoids collapsing the
// whole head when the bridge starts to thin.
export function bridgeOutline(
  rest: number[],
  gap: number,
  pull: number,
  opening: number,
  pinch: number,
  pressure: number,
) {
  const submerged = Math.max(0, Math.min(1, 1 - gap / 27));
  const radius = 27 + 5 * pressure + 3 * submerged;
  const height = 27 - 4 * pressure - 7 * submerged;
  const center = Math.max(6, gap);
  const waist = Math.max(0, (center - height) * 0.48);
  const neck = (8 * opening + 17 * Math.sqrt(submerged)) * pinch;
  const foot = neck + 16 + 7 * submerged;
  const contact = Math.max(0, 1 - waist / 6);
  const shoulder = neck + (radius - neck) * 0.5523 * contact;
  const curve = [
    0,
    foot,
    0,
    neck + 5,
    waist * 0.38,
    neck,
    waist,
    neck,
    waist + (center - waist) * 0.13 * (1 - contact),
    shoulder,
    center - (center - waist) * 0.5523,
    radius,
    center,
    radius,
    center + height * 0.5523,
    radius,
    center + height,
    radius * 0.5523,
    center + height,
    0,
  ];
  // A submerged neck would double back across the foot at zero height.
  // Ease into a single flared shoulder with matching control tangents.
  if (gap < 29) {
    const d = center + height;
    const f = Math.min(1, (29 - gap) / 12);
    const blend = f * f * (3 - 2 * f);
    const pressed = [
      0,
      1.72 * radius,
      0,
      1.37 * radius,
      0.1 * d,
      1.24 * radius,
      0.2 * d,
      1.13 * radius,
      0.3 * d,
      1.02 * radius,
      0.43 * d,
      0.97 * radius,
      0.6 * d,
      0.86 * radius,
      0.77 * d,
      0.75 * radius,
      d,
      0.56 * radius,
      d,
      0,
    ];
    for (let i = 0; i < curve.length; i++)
      curve[i] += (pressed[i] - curve[i]) * blend;
  }
  return rest.map((value, i) => value + (curve[i] - value) * pull);
}

// Retraction of the free end of a bridge. The outward half of the
// drop stays pinned to the hand as the filament curls into its back.
export function retractTail(
  points: number[],
  x: number,
  y: number,
  nx: number,
  ny: number,
  age: number,
) {
  if (age >= 0.072) return;
  const t = age / 0.072;
  const tail = 20 * (1 - t) ** 2 * (1 + 2 * t);
  for (let i = 0; i < points.length; i += 2) {
    const dx = points[i] - x,
      dy = points[i + 1] - y;
    const back = Math.max(
      0,
      -(dx * nx + dy * ny) / Math.max(0.1, Math.hypot(dx, dy)),
    );
    const stretch = tail * back ** 7;
    points[i] -= nx * stretch;
    points[i + 1] -= ny * stretch;
  }
}

export type Sample = { x: number; y: number; time: number };

// Weighted regression in seconds. A stationary hold must erase a previous
// flick, including when the input device emits no events during the hold.
export function throwVelocity(samples: Sample[], now: number) {
  const zero = { vx: 0, vy: 0 };
  if (samples.length < 2) return zero;
  const latest = samples[samples.length - 1];
  const pause = Math.max(0, now - latest.time);
  if (pause >= 75) return zero;
  let weight = 0,
    t = 0,
    x = 0,
    y = 0,
    tt = 0,
    tx = 0,
    ty = 0;
  for (let i = samples.length - 1; i >= 0; i--) {
    const a = samples[i],
      dt = (a.time - latest.time) / 1000;
    if (dt < -0.078) break;
    const w = Math.exp(dt * 32);
    weight += w;
    t += dt * w;
    x += a.x * w;
    y += a.y * w;
    tt += dt * dt * w;
    tx += dt * a.x * w;
    ty += dt * a.y * w;
  }
  const variance = weight * tt - t * t;
  if (variance < 1e-8) return zero;
  const vx = (weight * tx - t * x) / variance,
    vy = (weight * ty - t * y) / variance;
  const speed = Math.hypot(vx, vy);
  const gain = Math.min(1, (75 - pause) / 55) * Math.min(1, 3800 / speed);
  if (speed * gain <= 105) return zero;
  const scale = gain * Math.min(1, (speed * gain - 105) / 130);
  return { vx: vx * scale, vy: vy * scale };
}

export function launch(x: number, y: number, vx: number, vy: number) {
  return {
    x,
    y,
    vx,
    vy,
    edge: -1,
    slip: 0,
    impact: 0,
    normal: 0,
    compression: 0,
    rate: 0,
  };
}
export type Flight = ReturnType<typeof launch>;

// No gravity on the desktop plane. Viscous drag and dry friction dissipate
// momentum. At a wall split the impulse into normal and tangential parts.
export function advanceFlight(
  f: Flight,
  width: number,
  height: number,
  dt: number,
  onContact?: (
    edge: number,
    x: number,
    y: number,
    normal: number,
    tangent: number,
    joins: boolean,
  ) => void,
  blocked: readonly number[] = [],
) {
  const n = Math.max(1, Math.ceil(dt * 360)),
    h = dt / n;
  for (let i = 0; i < n; i++) {
    f.rate += (-1900 * f.compression - 32 * f.rate) * h;
    f.compression += h * f.rate;
    if (f.edge >= 0) {
      const travel = (f.slip * (1 - Math.exp(-10 * h))) / 10;
      if (f.edge < 2) f.y = Math.min(height - 32, Math.max(32, f.y + travel));
      else f.x = Math.min(width - 32, Math.max(32, f.x + travel));
      f.slip *= Math.exp(-10 * h);
      continue;
    }
    const speed = Math.hypot(f.vx, f.vy);
    if (speed < 1) {
      f.vx = f.vy = 0;
      continue;
    }
    const slower = Math.max(0, (speed + 32) * Math.exp(-3.2 * h) - 32);
    f.x += (h * f.vx * (1 + slower / speed)) / 2;
    f.y += (h * f.vy * (1 + slower / speed)) / 2;
    f.vx *= slower / speed;
    f.vy *= slower / speed;
    for (let edge = 0; edge < 4; edge++) {
      const horizontal = edge < 2;
      const key = horizontal ? "x" : "y",
        v = horizontal ? "vx" : "vy",
        t = horizontal ? "vy" : "vx";
      const sign = edge % 2 === 0 ? 1 : -1;
      const bound = sign > 0 ? 27 : (horizontal ? width : height) - 27;
      if ((f[key] - bound) * sign > 0 || f[v] * sign >= 0) continue;
      f[key] = bound;
      const hit = Math.abs(f[v]);
      const available = !blocked.includes(edge);
      const joins = available && Math.abs(f[t]) < Math.max(540, 0.65 * hit);
      if (available) onContact?.(edge, f.x, f.y, hit, f[t], joins);
      f.normal = horizontal ? 0 : 1;
      f.impact = Math.tanh(hit / 1050);
      f.rate = 18 * f.impact;
      // Interaction choice: a direct hit joins the reservoir, while a
      // fast grazing throw can skip off it. Not a real-fluid phase boundary.
      if (joins) {
        f.edge = edge;
        f.slip = f[t] * 0.76;
        f.vx = f.vy = 0;
        break;
      }
      f[v] *= -0.56;
      f[t] *= 0.91;
    }
  }
}
