// The four sides form a single periodic surface. Distance increases
// clockwise, starting at the top left. Displacement is positive inward.
export const rim = 9;
type Splash = {
  side: number;
  origin: number;
  time: number;
  tangent: number;
  lift: number;
  focus: number;
  slide: number;
  merge: boolean;
  remaining: number;
  inset: number;
};
// u follows the impacted side. v measures distance into the display
// from its undisturbed surface. After pinch-off neither follows the grip.
type Bead = {
  side: number;
  u: number;
  v: number;
  du: number;
  dv: number;
  radius: number;
  entering: boolean;
};
type Recoil = { side: number; u: number; time: number; height: number };
export function newBezel(width: number, height: number) {
  const length = 2 * (width + height);
  const count = Math.ceil(length / 3);
  // Every mode visits the same roots of unity in a different order.
  // Avoid millions of trig calls on the first movement on a large screen.
  const baseCos = new Float32Array(count);
  const baseSin = new Float32Array(count);
  for (let j = 0; j < count; j++) {
    const phase = (2 * Math.PI * j) / count;
    baseCos[j] = Math.cos(phase);
    baseSin[j] = Math.sin(phase);
  }
  // Precompute the periodic basis. There is no DC mode, so the mean
  // liquid level cannot drift when impulses overlap or cross a corner.
  const modes = Array.from({ length: Math.ceil(length / 18) }, (_, i) => {
    const k = (2 * Math.PI * (i + 1)) / length;
    const cos = new Float32Array(count),
      sin = new Float32Array(count);
    for (let j = 0; j < count; j++) {
      const phase = ((i + 1) * j) % count;
      cos[j] = baseCos[phase];
      sin[j] = baseSin[phase];
    }
    return { k, cos, sin, a: 0, b: 0, va: 0, vb: 0 };
  });
  return {
    width,
    height,
    length,
    spacing: length / count,
    modes,
    level: new Float32Array(count),
    active: false,
    splashes: [] as Splash[],
    beads: [] as Bead[],
    recoil: [] as Recoil[],
    // Effective coefficients in screen pixels and seconds.
    tension: 1.55e6,
    viscosity: 115,
    strength: 1,
  };
}
type Bezel = ReturnType<typeof newBezel>;

export function perimeter(b: Bezel, edge: number, x: number, y: number) {
  switch (edge) {
    case 2:
      return x;
    case 1:
      return b.width + y;
    case 3:
      return 2 * b.width + b.height - x;
    default:
      return b.length - y;
  }
}

// A local pressure impulse, proportional to normal momentum at low
// speeds. Its spectrum is a Gaussian second derivative. The quadrature
// displacement biases the travelling waves along the incoming tangent.
export function disturb(
  b: Bezel,
  edge: number,
  x: number,
  y: number,
  normalSpeed: number,
  tangentSpeed: number,
  amount = 1,
) {
  const s = perimeter(b, edge, x, y);
  const normal = Math.tanh(Math.abs(normalSpeed) / 1100);
  const skew =
    0.63 * Math.tanh(tangentSpeed / 580) * (edge === 0 || edge === 3 ? -1 : 1);
  const width = 14 + 8 * normal;
  const force = (290 + 1390 * normal) * b.strength * amount;
  for (const m of b.modes) {
    const q = m.k * width,
      phase = m.k * s;
    const impulse =
      ((-2 * Math.sqrt(2 * Math.PI) * force * width) / b.length) *
      q *
      q *
      Math.exp(-q * q * 0.5);
    const offset = (skew * impulse) / frequency(b, m.k);
    m.va += impulse * Math.cos(phase);
    m.vb += impulse * Math.sin(phase);
    m.a += offset * Math.sin(phase);
    m.b -= offset * Math.cos(phase);
  }
  b.active = true;
}

// Deep-water gravity-capillary dispersion with an effective inward
// restoring term on all sides. Weak-viscosity damping follows Lamb's
// approximation (Armaroli et al., 2018, eq. 4, arXiv:1805.06777).
function frequency(b: Bezel, k: number) {
  return Math.sqrt(1420 * k + b.tension * k ** 3);
}
export function advanceBezel(b: Bezel, dt: number) {
  if (!b.active || dt <= 0) return;
  // Resolve the narrow contact interval even when frames are dropped.
  while (dt > 0 && (b.splashes.length || b.beads.length || b.recoil.length)) {
    const step = Math.min(dt, 1 / 120);
    advanceWaves(b, step);
    advanceSpray(b, step);
    dt -= step;
  }
  if (dt > 0) advanceWaves(b, dt);
}

function advanceWaves(b: Bezel, dt: number) {
  b.level.fill(0);
  let energy = 0;
  for (const m of b.modes) {
    const omega = frequency(b, m.k);
    const decay = Math.exp(-(1.85 + 2 * b.viscosity * m.k * m.k) * dt);
    const c = decay * Math.cos(omega * dt),
      s = decay * Math.sin(omega * dt);
    const a = m.a,
      sine = m.b;
    m.a = a * c + (m.va * s) / omega;
    m.b = sine * c + (m.vb * s) / omega;
    m.va = m.va * c - a * omega * s;
    m.vb = m.vb * c - sine * omega * s;
    energy +=
      m.a * m.a + m.b * m.b + (m.va * m.va + m.vb * m.vb) / (omega * omega);
    if (Math.abs(m.a) + Math.abs(m.b) < 1e-6) continue;
    for (let j = 0; j < b.level.length; j++)
      b.level[j] += m.a * m.cos[j] + m.b * m.sin[j];
  }
  if (
    !b.splashes.length &&
    !b.beads.length &&
    !b.recoil.length &&
    energy < 0.00015
  ) {
    b.active = false;
    b.level.fill(0);
    for (const m of b.modes) m.a = m.b = m.va = m.vb = 0;
  }
}

export function surfaceAt(b: Bezel, s: number) {
  const n = b.level.length;
  const pos = ((s + b.length) % b.length) / b.spacing;
  const i = Math.floor(pos),
    f = pos - i;
  const displacement = b.level[i % n] * (1 - f) + b.level[(i + 1) % n] * f;
  const limit = displacement < 0 ? rim - 2 : 29;
  return limit * Math.tanh(displacement / limit);
}

// Share the same corner roll-off between the outline, meniscus, and
// collision detection so they agree at the ends of every side.
function sideLength(b: Bezel, side: number) {
  return side < 2 ? b.height : b.width;
}
const cornerRadius = 14;
export function surfaceDepth(b: Bezel, side: number, u: number) {
  const d = surfaceAt(b, perimeter(b, side, u, u));
  const limit =
    6 + Math.max(0, Math.min(u, sideLength(b, side) - u) - cornerRadius) * 0.5;
  return d > 0 ? limit * Math.tanh(d / limit) : d;
}

// One closed contour surrounds the entire desktop. Adjacent sides sample
// the same surface at each corner, including when a wave rounds the bend.
export function drawBezel(ctx: CanvasRenderingContext2D, b: Bezel) {
  const { width: w, height: h } = b;
  const radius = cornerRadius;
  ctx.beginPath();
  ctx.rect(-rim - 1, -rim - 1, w + rim * 2 + 2, h + rim * 2 + 2);
  const sides = [
    [0, 0, w],
    [w, 0, h],
    [w, h, w],
    [0, h, h],
  ];
  const order = [2, 1, 3, 0];
  for (let i = 0; i < 4; i++) {
    const [x, y, len] = sides[i];
    const ux = [1, 0, -1, 0][i],
      uy = [0, 1, 0, -1][i];
    const depth = (s: number) => surfaceDepth(b, order[i], i < 2 ? s : len - s);
    const start = depth(radius);
    if (i === 0)
      ctx.moveTo(x + ux * radius - uy * start, y + uy * radius + ux * start);
    const steps = Math.ceil((len - 2 * radius) / 2);
    for (let j = 1; j <= steps; j++) {
      const s = radius + ((len - 2 * radius) * j) / steps,
        d = depth(s);
      ctx.lineTo(x + ux * s - uy * d, y + uy * s + ux * d);
    }
    const cornerX = x + ux * len,
      cornerY = y + uy * len;
    const nextIndex = (i + 1) % 4;
    const end = depth(len - radius),
      next = surfaceDepth(
        b,
        order[nextIndex],
        nextIndex < 2 ? radius : sides[nextIndex][2] - radius,
      );
    ctx.quadraticCurveTo(
      cornerX - ux * next - uy * end,
      cornerY - uy * next + ux * end,
      cornerX - ux * next - uy * radius,
      cornerY - uy * next + ux * radius,
    );
  }
  ctx.closePath();
  ctx.fill("evenodd");
  for (const hit of b.splashes) drawSplash(ctx, b, hit);
  for (const tail of b.recoil) {
    ctx.save();
    localFrame(ctx, b, tail.side, tail.u);
    const height = tail.height * (1 - ramp(tail.time / 0.084));
    drawSpout(
      ctx,
      b,
      tail.side,
      tail.u,
      height,
      16,
      Math.min(1.3, height * 0.2),
    );
    ctx.restore();
  }
  for (const drop of b.beads) {
    ctx.save();
    localFrame(ctx, b, drop.side, drop.u);
    bead(ctx, 0, drop.v, drop.radius);
    ctx.restore();
  }
}

function ramp(value: number) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

// The spectral surface is single-valued. Overturning sheets, drops and
// the focused jet need a separate contour in local tangent/normal space.
// These are interaction thresholds in px/s, not experimental cutoffs.
export function impactBezel(
  b: Bezel,
  side: number,
  x: number,
  y: number,
  normal: number,
  tangent: number,
  merge: boolean,
) {
  disturb(
    b,
    side,
    x,
    y,
    normal,
    tangent,
    0.55 + 0.45 * Math.tanh(normal / 1400),
  );
  const lift = ramp((normal - 320) / 820);
  if (!lift && !merge) return;
  const hit = {
    side,
    origin: side < 2 ? y : x,
    time: 0,
    tangent,
    lift,
    focus: merge ? jetFocus(normal, tangent) : 0,
    merge,
    slide: merge ? tangent * 0.076 : 0,
    remaining: 1,
    inset: 32,
  };
  b.splashes.push(hit);
  if (b.splashes.length > 4) b.splashes.shift();
  return hit;
}

function jetFocus(normal: number, tangent: number) {
  return (
    ramp((normal - 520) / 670) / (1 + (tangent / Math.max(1, normal)) ** 2 * 3)
  );
}

// If the pointer goes all the way to the rim before it is released,
// finish the same impact instead of firing a second pressure impulse.
export function releaseIntoBezel(hit: Splash, normal: number, origin: number) {
  if (hit.time > 0.1 || Math.abs(origin - hit.origin) > 32) return;
  hit.focus = jetFocus(normal, hit.tangent);
  hit.origin = origin;
}

function bead(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fill();
}

// Express the same cross-section on any bezel. Positive u is always
// right/down; the normal points from the frame into the display.
export function localFrame(
  ctx: CanvasRenderingContext2D,
  b: Bezel,
  side: number,
  u: number,
) {
  if (side === 0) ctx.transform(0, 1, 1, 0, 0, u);
  if (side === 1) ctx.transform(0, 1, -1, 0, b.width, u);
  if (side === 2) ctx.translate(u, 0);
  if (side === 3) ctx.transform(1, 0, 0, -1, u, b.height);
}

export function pullOff(
  b: Bezel,
  side: number,
  u: number,
  normal: number,
  tangent: number,
) {
  disturb(b, side, u, u, normal, tangent, -0.42);
  b.recoil.push({ side, u, time: 0, height: 17 + 5 * Math.tanh(normal / 650) });
  if (b.recoil.length > 4) b.recoil.shift();
}

function contactCenter(b: Bezel, hit: Splash, t: number) {
  const margin = Math.min(hit.inset, sideLength(b, hit.side) / 2);
  return Math.max(
    margin,
    Math.min(
      sideLength(b, hit.side) - margin,
      hit.origin + hit.slide * (1 - Math.exp(-10 * t)),
    ),
  );
}

// A sheet has a faster advancing lip and a thicker, slower root.
// The tip curls and retracts as the wave underneath runs past it.
function lip(b: Bezel, hit: Splash, sign: number, t: number) {
  const center = contactCenter(b, hit, t);
  const room = sign > 0 ? sideLength(b, hit.side) - center : center;
  const bias = Math.tanh(hit.tangent / 800) * sign;
  const gain = hit.lift * (1 + 0.34 * bias) * ramp((room - 26) / 55);
  const spread = Math.sqrt(1 - Math.exp(-t * 26));
  const retreat = ramp((t - 0.093) / 0.091);
  const reach = Math.min(
    room - 10,
    13 + (45 + 34 * gain) * spread - 16 * retreat,
  );
  const u = center + sign * reach;
  const ground = surfaceDepth(b, hit.side, u);
  const rise = ramp(t / 0.074) * (1 - retreat);
  const v = ground + gain * (6 * spread * (1 - retreat) + 27 * rise);
  const radius = gain * (1.3 + 2 * rise) * ramp(t / 0.035) * (1 - retreat);
  return { u, v, reach, radius, gain };
}

const breakTime = 0.238;
function jet(b: Bezel, hit: Splash, t: number) {
  const center = contactCenter(b, hit, t);
  const lean = Math.tanh(hit.tangent / 740) * 0.32;
  const rise = ramp((t - 0.128) / 0.134);
  const fall = ramp((t - breakTime) / 0.152);
  const height = hit.focus * 65 * rise * (1 - fall);
  const radius = hit.focus * 5.8 * rise * (1 - fall);
  return {
    center,
    lean,
    radius,
    height,
    u: center + lean * height,
    v: surfaceDepth(b, hit.side, center) + height,
  };
}

const gravity = 5500;
function eject(
  b: Bezel,
  side: number,
  u: number,
  v: number,
  du: number,
  dv: number,
  radius: number,
  elapsed: number,
) {
  if (b.beads.length >= 32) return;
  b.beads.push({
    side,
    u: u + du * elapsed,
    v: v + dv * elapsed - (gravity * elapsed ** 2) / 2,
    du,
    dv: dv - gravity * elapsed,
    radius,
    entering: false,
  });
}

function advanceSpray(b: Bezel, dt: number) {
  for (let i = b.recoil.length - 1; i >= 0; i--) {
    const tail = b.recoil[i];
    tail.time += dt;
    if (tail.time >= 0.084) b.recoil.splice(i, 1);
  }
  for (let i = b.beads.length - 1; i >= 0; i--) {
    const p = b.beads[i];
    p.u += p.du * dt;
    p.v += (p.dv - (gravity * dt) / 2) * dt;
    p.dv -= gravity * dt;
    const limit = sideLength(b, p.side);
    const level = surfaceDepth(b, p.side, p.u);
    const corner = p.u < 10 || p.u > limit - 10;
    if (!p.entering && ((p.dv < 0 && p.v - p.radius <= level) || corner)) {
      // The new impulse belongs to the landing site, not the origin.
      const u = Math.max(0, Math.min(limit, p.u));
      disturb(
        b,
        p.side,
        u,
        u,
        Math.abs(p.dv),
        p.du,
        0.23 * (p.radius / 5) ** 2,
      );
      p.entering = true;
    }
    if ((p.v + p.radius < level && p.dv < 0) || p.u < 0 || p.u > limit)
      b.beads.splice(i, 1);
  }
  for (let i = b.splashes.length - 1; i >= 0; i--) {
    const hit = b.splashes[i],
      before = hit.time;
    hit.time += dt;
    const crossed = (event: number) => before < event && hit.time >= event;
    for (const sign of [-1, 1]) {
      // Successive drops leave from the moving lip, never from a fixed emitter.
      for (let j = 0; j < 3; j++) {
        const start =
          0.049 + 0.019 * j + 0.003 * sign * Math.tanh(hit.tangent / 500);
        if (!crossed(start)) continue;
        const tip = lip(b, hit, sign, start);
        if (tip.gain < 0.46 + 0.2 * j) continue;
        const du = sign * (318 - 80 * j) * tip.gain + hit.tangent * 0.08;
        const dv = (300 + 56 * j) * Math.sqrt(tip.gain);
        eject(
          b,
          hit.side,
          tip.u,
          tip.v,
          du,
          dv,
          (1.4 + 0.57 * j) * Math.min(1.1, tip.gain),
          hit.time - start,
        );
      }
    }
    if (hit.focus > 0.62 && crossed(breakTime)) {
      const tip = jet(b, hit, breakTime);
      const speed = 300 * Math.sqrt(hit.focus);
      eject(
        b,
        hit.side,
        tip.u,
        tip.v,
        tip.lean * speed + hit.tangent * 0.07,
        speed,
        tip.radius,
        hit.time - breakTime,
      );
    }
    if (hit.time >= 0.48) b.splashes.splice(i, 1);
  }
}

function drawSpout(
  ctx: CanvasRenderingContext2D,
  b: Bezel,
  side: number,
  center: number,
  height: number,
  base: number,
  neck: number,
  lean = 0,
) {
  if (height <= 0) return;
  const level = surfaceDepth(b, side, center);
  // The two feet can be on opposite slopes of the same ripple. Warp the
  // lower cubic along the live surface, fading out before the round tip.
  function foot(sign: number) {
    const steps = 32;
    for (let i = 0; i <= steps; i++) {
      const t = sign < 0 ? i / steps : 1 - i / steps;
      const s = 1 - t;
      const width =
        base * (s ** 3 + 3 * s * s * t * 0.36 + 3 * s * t * t * 0.19) +
        neck * 1.45 * t ** 3;
      const rise = -(s ** 3) + height * (3 * s * t * t * 0.26 + t ** 3 * 0.68);
      const x = sign * width + lean * rise;
      const wave = surfaceDepth(b, side, center + x);
      const follow =
        ramp(width / Math.min(7, height * 0.4)) * (1 - ramp((t - 0.7) / 0.3));
      ctx.lineTo(x, level + rise + (wave - level) * follow);
    }
  }
  ctx.beginPath();
  // Close inside the solid rim, never across a trough in the visible area.
  ctx.moveTo(-base - lean, -rim);
  foot(-1);
  ctx.save();
  ctx.translate(0, level);
  ctx.transform(1, 0, lean, 1, 0, 0);
  ctx.bezierCurveTo(-neck, height * 0.83, -neck, height * 0.96, -neck, height);
  ctx.arc(0, height, neck, Math.PI, 0, true);
  ctx.bezierCurveTo(
    neck,
    height * 0.96,
    neck,
    height * 0.83,
    neck * 1.45,
    height * 0.68,
  );
  ctx.restore();
  foot(1);
  ctx.lineTo(base - lean, -rim);
  ctx.closePath();
  ctx.fill();
}

// Unwrap the sphere onto the moving surface as its contact patch spreads.
// Both ends stay submerged, even with a steep wave under just one foot.
function drawImpact(
  ctx: CanvasRenderingContext2D,
  b: Bezel,
  hit: Splash,
  center: number,
  level: number,
) {
  const { time: t, lift, remaining } = hit;
  const front = Math.sqrt(Math.min(1, t / 0.105));
  const collapse = ramp(t / 0.122);
  const spread = ramp(t / 0.09);
  const retract = 1 - ramp((t - 0.1) / 0.09);
  const foot = (27 + (21 + 15 * lift) * front) * 0.88 * front * retract;
  const height = (54 - level) * (1 - collapse) + 6 * collapse * retract;
  if (height <= 0) return;
  // Curl the last part of the round profile outward as it wets the rim.
  const flare = 24 * (1 - spread) * ramp(t / 0.005);
  const extent = Math.sqrt(remaining);
  ctx.beginPath();
  ctx.moveTo(-(foot + flare) * extent, -rim);
  for (let i = -48; i <= 48; i++) {
    const a = i / 48;
    const arc = 27 * (1 - spread) * Math.sin(Math.PI * a);
    const base = foot * a * (1 - 0.6 * (1 - spread) * (1 - a * a));
    const x = (arc + base + flare * a ** 5) * extent;
    const ground = surfaceDepth(b, hit.side, center + x);
    const dome = 0.5 + 0.5 * Math.cos(Math.PI * a);
    const d = dome * height;
    const delta = ground - level;
    const rise =
      d - delta * ramp(d / Math.max(1.6 * delta, 0.58 * height)) * (1 - spread);
    ctx.lineTo(x, ground + rise * remaining - 0.15 * (1 - dome));
  }
  ctx.lineTo((foot + flare) * extent, -rim);
  ctx.closePath();
  ctx.fill();
}

// The lip belongs to the sheet. Its flanks meet opposite tangents of one
// rounded end, then flare out and follow the live surface at the root.
function drawSheet(
  ctx: CanvasRenderingContext2D,
  b: Bezel,
  hit: Splash,
  center: number,
  sign: number,
) {
  const { u, v, reach, radius } = lip(b, hit, sign, hit.time);
  if (radius < 0.03) return;
  const height = v - surfaceDepth(b, hit.side, u);
  const turn = ramp((hit.time - 0.039) / 0.082);
  const bend = Math.min(reach * 0.36, height * (0.9 - 0.47 * turn));
  const tip = Math.min(0.8 * radius + 1.3, 0.4 * height + 0.65 * radius);
  const width = Math.min(9 + bend, reach * 0.42, 8 + 2.6 * tip + 0.29 * height);
  function flank(inner: boolean) {
    for (let i = 0; i <= 32; i++) {
      const angle = ((inner ? 32 - i : i) * Math.PI) / 64;
      const a = 1 - Math.cos(angle);
      const span = tip + (width - tip) * a * (0.36 + 0.64 * a);
      const x = reach - bend * a * (2 - a) + (inner ? -span : span);
      const ground = surfaceDepth(b, hit.side, center + sign * x);
      ctx.lineTo(x, v + (ground - 0.35 - v) * Math.sin(angle));
    }
  }
  ctx.save();
  ctx.scale(sign, 1);
  ctx.beginPath();
  ctx.moveTo(reach - bend - width, -rim);
  flank(true);
  ctx.arc(reach, v, tip, Math.PI, 0, true);
  flank(false);
  ctx.lineTo(reach - bend + width, -rim);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSplash(ctx: CanvasRenderingContext2D, b: Bezel, hit: Splash) {
  const { side, time: t, lift, focus, merge } = hit;
  const center = contactCenter(b, hit, t);
  const level = surfaceDepth(b, side, center);
  ctx.save();
  localFrame(ctx, b, side, center);
  if (merge && t < 0.19 && hit.remaining > 0)
    drawImpact(ctx, b, hit, center, level);
  if (lift > 0 && t < 0.184)
    for (const sign of [-1, 1]) drawSheet(ctx, b, hit, center, sign);
  if (focus > 0 && t > 0.128 && t < 0.38) {
    const { lean, height, radius } = jet(b, hit, t);
    const breaks = focus > 0.62;
    // A neck narrows before release. The bead and tapered core then
    // follow independent trajectories until the bead lands.
    const pinch = breaks ? ramp((t - 0.205) / 0.033) : 0;
    const recoil = breaks ? ramp((t - breakTime) / 0.054) : 0;
    drawSpout(
      ctx,
      b,
      side,
      center,
      height * (1 - 0.22 * recoil),
      34 - 10 * ramp((t - 0.128) / 0.102),
      radius * (0.64 - 0.52 * pinch + 0.45 * recoil),
      lean,
    );
    if (!breaks || t < breakTime)
      bead(ctx, lean * height, level + height, radius);
  }
  ctx.restore();
}
