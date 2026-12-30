import {
  advanceDrop,
  advanceFlight,
  bridgeOutline,
  retractTail,
  launch,
  throwVelocity,
  type Sample,
  dropOutline,
  newDrop,
  type Profile,
} from "./advisorMotion.ts";
import { tether, normals, clamp, edgeAt, type Point } from "./edgeMenu.ts";
import {
  advanceBezel,
  disturb,
  impactBezel,
  releaseIntoBezel,
  newBezel,
  pullOff,
  rim,
  surfaceDepth,
} from "./liquidBezel.ts";

// One clock and one set of physics for the desktop grip and motion preview.
// Coordinates are CSS pixels relative to the work area, time is in seconds
// except for pointer timestamps, which come from the browser in milliseconds.
export function createLiquidMotion(
  w: number,
  h: number,
  profile: Profile,
  initial: Point & { edge: number },
  desktop?: { blocked: readonly number[] },
) {
  const pool = newBezel(w, h);
  let { x, y, edge } = initial;
  let drop = newDrop(x, y);
  let clock = 0,
    mode: "idle" | "drag" | "flight" | "settle" = "idle";
  let pull = 0,
    kick = 0,
    from = -1,
    impact = 0,
    extension = 0,
    extensionSpeed = 0;
  let flight = launch(x, y, 0, 0);
  let age = 0,
    drain = 0,
    rootLag = 0,
    detached = 1,
    detachedSide = 0;
  const blocked = desktop?.blocked ?? [];
  const inset = desktop ? 126 : 32;
  const anchor = (v: number, len: number) => {
    const pad = Math.min(inset, len / 2);
    return clamp(v, pad, len - pad);
  };
  let heldHit: ReturnType<typeof impactBezel>;
  let joining: ReturnType<typeof impactBezel>;
  let caught: { hit: NonNullable<typeof joining>; start: number } | undefined;
  let heldSpeed = 0;
  function contact(
    side: number,
    px: number,
    py: number,
    normal: number,
    tangent: number,
    merge = false,
  ) {
    age = 0;
    rootLag = 0;
    const hit = impactBezel(
      pool,
      side,
      side < 2 ? px : anchor(px, w),
      side < 2 ? anchor(py, h) : py,
      normal,
      tangent,
      merge,
    );
    if (hit && desktop) hit.inset = inset;
    if (merge) joining = hit;
    heldHit = mode === "drag" ? hit : undefined;
    heldSpeed = normal;
  }
  const history: Sample[] = [];
  const note = (time: number) => {
    const prev = history[history.length - 1];
    if (prev && prev.x === x && prev.y === y) return;
    history.push({ x, y, time });
    while (history.length > 2 && time - history[0].time > 100) history.shift();
  };
  let locked = false;
  const gap = (e: number) => [x, w - x, y, h - y][e];
  const travel = (side: number) => (side < 2 ? y : x);
  const limit = (side: number) => (side < 2 ? h : w);
  const anchored = (side: number) => anchor(travel(side), limit(side));
  const smooth = (n: number) => {
    const v = clamp(n, 0, 1);
    return v * v * (3 - 2 * v);
  };
  function drawBody(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.beginPath();
    if (edge < 0) {
      const compression = clamp(flight.compression, -0.1, 0.28);
      const sx = flight.normal === 0 ? 1 - compression : 1 / (1 - compression);
      ctx.translate(x, y);
      ctx.scale(sx, 1 / sx);
      ctx.translate(-x, -y);
      // Relax the inertial contour into the contact radius over the last
      // few pixels. Restore it gradually after a bridge snaps.
      const distance = Math.min(x, y, w - x, h - y);
      const freedom = smooth((distance - 29) / 19) * smooth(detached / 0.066);
      const points = dropOutline(drop, profile, freedom);
      const [tailX, tailY] = normals[detachedSide];
      retractTail(points, x, y, tailX, tailY, detached);
      for (let i = 0; i < points.length; i += 2)
        ctx.lineTo(points[i], points[i + 1]);
    } else if (!joining?.merge || age >= 0.1) {
      const [nx, ny] = normals[edge];
      const center = anchored(edge);
      const wave = surfaceDepth(pool, edge, center);
      const skew = nx - ny;
      const depth = gap(edge);
      const pinch = clamp(((locked ? 68 : 57) - depth) / 24, 0, 1) ** (2 / 3);
      const opening = Math.sqrt(Math.min(1, age / 0.095));
      const p = bridgeOutline(
        tether(0, kick),
        depth - wave,
        pull,
        opening,
        pinch,
        drop.impact * smooth(age / 0.035),
      );
      const track = anchor(center + rootLag * pull, limit(edge));
      const lag = (track - center) * skew;
      ctx.translate(
        nx ? (nx > 0 ? wave : w - wave) : center,
        ny ? (ny > 0 ? wave : h - wave) : center,
      );
      ctx.rotate(Math.atan2(ny, nx));
      const join = -rim - wave;
      ctx.moveTo(join, lag - p[1]);
      // Warp the curve itself, not individual control points. At a given
      // height both flanks have identical shear. The maximum slope of
      // smoothstep is 1.5, so the second warp preserves depth ordering.
      const follow = 0.72 * p[18];
      for (const sign of [-1, 1]) {
        const steps = 20;
        for (let j = 0; j <= 3 * steps; j++) {
          const a = (sign < 0 ? j : 3 * steps - j) / steps;
          const k = Math.min(2, Math.floor(a));
          const t = a - k,
            s = 1 - t;
          const sample = (i: number) =>
            s ** 3 * p[i] +
            3 * s * s * t * p[i + 2] +
            3 * s * t * t * p[i + 4] +
            t ** 3 * p[i + 6];
          const d = sample(6 * k);
          const offset =
            sign * sample(6 * k + 1) + lag * (1 - smooth(d / follow));
          const delta = surfaceDepth(pool, edge, center + skew * offset) - wave;
          const weight = 1 - smooth(d / Math.max(follow, 1.6 * delta));
          ctx.lineTo(d + weight * delta, offset);
        }
      }
      ctx.lineTo(join, lag + p[1]);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  function stop() {
    mode = "idle";
    if (edge < 0) drop = newDrop(x, y);
    else {
      pull = kick = drop.impact = 0;
    }
  }
  function interact(dt: number) {
    advanceDrop(drop, profile, x, y, dt);
    if (locked && (desktop ? gap(from) >= 68 : gap(from) > 68)) locked = false;
    const closest = [0, 1, 2, 3].reduce((a, b) => (gap(a) < gap(b) ? a : b));
    // Suppress rapid edge switching when a drag crosses the corner diagonal.
    const nearest = edge >= 0 && gap(edge) <= gap(closest) + 8 ? edge : closest;
    const next = locked
      ? from
      : desktop
        ? edgeAt(x, y, w, h, edge, blocked)
        : gap(nearest) <= (nearest === edge ? 57 : 29)
          ? nearest
          : -1;
    if (caught) {
      const { hit, start } = caught;
      const travel = Math.hypot(gap(hit.side), anchored(hit.side) - start);
      // Transfer the merging lobe to the grip only as the hand moves.
      // Never inflate the old lobe again on a change of direction.
      hit.remaining = Math.min(hit.remaining, 1 - smooth(travel / 44));
      if (next !== hit.side) hit.remaining = 0;
      if (!hit.remaining || hit.time >= 0.19) caught = undefined;
    }
    if (edge >= 0 && next === -1) {
      const [nx, ny] = normals[edge];
      pullOff(
        pool,
        edge,
        anchor(anchored(edge) + rootLag, limit(edge)),
        nx * drop.vx + ny * drop.vy,
        edge < 2 ? drop.vy : drop.vx,
      );
      detached = 0;
      detachedSide = edge;
      heldHit = undefined;
    }
    if (next >= 0) {
      const [nx, ny] = normals[next];
      const incoming =
        next !== edge && history.length
          ? throwVelocity(history, history[history.length - 1].time)
          : drop;
      const speed = Math.max(
        0,
        -nx * drop.vx - ny * drop.vy,
        -nx * incoming.vx - ny * incoming.vy,
      );
      const hit = Math.tanh(speed / 1150);
      const tangent = next < 2 ? incoming.vy : incoming.vx;
      if (next !== edge) {
        contact(next, x, y, speed, tangent);
        drop.impact = hit;
      } else if (Math.abs(tangent) > 20) {
        disturb(
          pool,
          next,
          x,
          y,
          Math.abs(tangent) * 0.3,
          tangent,
          dt * Math.min(5, Math.abs(tangent) / 90),
        );
      }
      rootLag +=
        (-15 * Math.tanh(tangent / 500) - rootLag) * (1 - Math.exp(-dt * 32));
      impact = Math.max(impact * Math.exp(-dt * 4), hit);
      pull = locked ? 1 - (1 - clamp(gap(next) / 56, 0, 1)) ** 1.55 : 1;
    } else impact = 0;
    edge = next;
  }
  function settle() {
    extension = pull;
    extensionSpeed = -impact * 5;
    drain = 0;
    clock = 0;
    mode = "settle";
  }
  function release(time: number, cancelled = false) {
    if (cancelled) history.length = 0;
    const { vx, vy } = throwVelocity(history, time);
    if (heldHit && heldHit.side === edge && history.length) {
      releaseIntoBezel(heldHit, heldSpeed, anchored(edge));
      joining = heldHit;
    }
    heldHit = undefined;
    history.length = 0;
    if (edge < 0 && Math.hypot(vx, vy) > 1) {
      flight = launch(x, y, vx, vy);
      mode = "flight";
      clock = 0;
    } else {
      // A finger sliding on the rim still has tangential momentum at lift-off.
      if (edge >= 0) {
        flight = launch(x, y, 0, 0);
        flight.edge = edge;
        const tangent = edge < 2 ? vy : vx;
        flight.slip = 620 * Math.tanh(tangent / 1150);
      }
      settle();
    }
  }
  function fly(dt: number) {
    const count = Math.ceil(dt * 120);
    for (let i = 0; i < count; i++) {
      const hdt = dt / count;
      advanceFlight(flight, w, h, hdt, contact, blocked);
      x = flight.x;
      y = flight.y;
      advanceDrop(drop, profile, x, y, hdt, flight.vx, flight.vy);
      if (flight.edge >= 0) {
        edge = flight.edge;
        impact = drop.impact = flight.impact;
        pull = 0.64 + 0.1 * impact;
        settle();
        break;
      }
      if (!flight.vx && !flight.vy) {
        settle();
        break;
      }
    }
  }
  function tick(dt: number, scripted?: () => void) {
    if (dt <= 0) return;
    clock += dt;
    age += dt;
    detached += dt;
    advanceBezel(pool, dt);
    if (scripted) scripted();
    else if (mode === "drag") {
      interact(dt);
    } else if (mode === "flight") {
      fly(dt);
    } else if (mode === "settle") {
      rootLag *= Math.exp(-dt * 28);
      advanceFlight(flight, w, h, dt);
      if (flight.edge >= 0) {
        x = flight.x;
        y = flight.y;
      }
      if (desktop && edge < 0) {
        const relax = 1 - Math.exp(-22 * dt);
        const px = Math.min(102, w / 2),
          py = Math.min(102, h / 2);
        x += (clamp(x, px, w - px) - x) * relax;
        y += (clamp(y, py, h - py) - y) * relax;
      }
      advanceDrop(drop, profile, x, y, dt);
      if (edge >= 0) {
        const previous = pull;
        const n = Math.ceil(dt * 360);
        for (let i = 0; i < n; i++) {
          extensionSpeed += ((-820 * extension - 26 * extensionSpeed) * dt) / n;
          extension += (extensionSpeed * dt) / n;
        }
        pull = Math.max(0, extension);
        kick = Math.min(0, extension) * 22;
        // The merging lobe feeds a second, smaller crest into the film.
        const inflow = Math.max(0, previous - pull);
        if (inflow > 0 && drain < 1) {
          disturb(
            pool,
            edge,
            x,
            y,
            220 + impact * 420,
            flight.slip,
            -inflow * 0.85,
          );
          drain += inflow;
        }
      }
      const freeAtRest = desktop && edge < 0 && !pool.active;
      if (clock > (freeAtRest ? 0.3 : 0.85)) {
        pull = kick = 0;
        mode = "idle";
        drop = newDrop(x, y);
      }
    }
  }
  function grab(time: number) {
    // A new gesture catches the current drop. Keep the wave train
    // and the trajectories of any drops already in the air.
    if (joining) {
      if (joining.merge && joining.time < 0.19 && edge === joining.side)
        caught = { hit: joining, start: anchored(edge) };
      if (joining.time < 0.128) joining.focus = 0;
      joining = undefined;
    }
    from = edge;
    locked = from >= 0;
    if (locked) {
      age = 1;
      const u = anchored(from);
      x = from < 2 ? (from === 0 ? 0 : w) : u;
      y = from < 2 ? u : from === 2 ? 0 : h;
      drop = newDrop(x, y);
      pull = 0;
    }
    flight = launch(x, y, 0, 0);
    history.length = 0;
    impact = kick = rootLag = clock = 0;
    mode = "drag";
    note(time);
  }
  function move(px: number, py: number, time: number) {
    x = clamp(
      px,
      blocked.includes(0) ? 27 : 0,
      blocked.includes(1) ? w - 27 : w,
    );
    y = clamp(
      py,
      blocked.includes(2) ? 27 : 0,
      blocked.includes(3) ? h - 27 : h,
    );
    note(time);
  }
  function state() {
    const u = edge < 0 ? 0 : anchored(edge);
    const grip =
      edge < 0
        ? { x, y }
        : edge < 2
          ? { x: edge === 0 ? 0 : w, y: u }
          : { x: u, y: edge === 2 ? 0 : h };
    return { x, y, edge, mode, clock, age, grip, locked };
  }
  return { pool, state, drawBody, grab, move, interact, release, tick, stop };
}
export type LiquidMotion = ReturnType<typeof createLiquidMotion>;
