import { useLayoutEffect, useRef, useState } from "react";
import { clamp, type Rect } from "./edgeMenu";
import { inkRegions } from "./desktopLiquid";
import { advanceBezel, disturb, newBezel, surfaceDepth } from "./liquidBezel";

function spring(x: number) {
  return { x, v: 0 };
}

function advance(
  s: ReturnType<typeof spring>,
  target: number,
  k: number,
  damping: number,
  dt: number,
) {
  s.v += (k * (target - s.x) - damping * s.v) * dt;
  s.x += s.v * dt;
}

function createMotion(value: number) {
  return {
    depth: spring(value),
    span: spring(value),
    stretch: spring(value),
    // The shape is drawn in local coordinates, then rotated to the active edge.
    pool: newBezel(320, 120),
  };
}
type Motion = ReturnType<typeof createMotion>;
type Notice = {
  motion: Motion;
  box: Rect;
  edge: number;
  depth: number;
  span: number;
  flat: number;
};

export function useReplyNotice(
  active: boolean,
  edge: number,
  x: number,
  y: number,
) {
  const current = useRef<Motion | null>(null);
  const [frame, setFrame] = useState<{ motion: Motion }>();
  useLayoutEffect(() => {
    if (!active && !current.current) return;
    const target = Number(active);
    const motion = (current.current ??= createMotion(0));
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    let last = performance.now(),
      time = 0,
      id = 0;
    disturb(motion.pool, 2, 160, 0, 610, 0, active ? 0.7 : -0.53);
    function tick(now: number) {
      const elapsed = clamp((now - last) / 1000, 0, 0.05);
      last = now;
      time += elapsed;
      if (reduced || time >= 1.05) {
        current.current = active ? createMotion(1) : null;
        setFrame(current.current ? { motion: current.current } : undefined);
        return;
      }
      for (let t = elapsed; t > 0; t -= 1 / 240) {
        const dt = Math.min(t, 1 / 240);
        advance(motion.depth, target, 360, 22, dt);
        advance(motion.span, target, 275, 20, dt);
        advance(motion.stretch, target, 265, 20, dt);
      }
      advanceBezel(motion.pool, elapsed);
      setFrame({ motion });
      id = requestAnimationFrame(tick);
    }
    tick(last);
    return () => cancelAnimationFrame(id);
  }, [active]);
  if (!frame) return;
  const { motion } = frame;
  const q = Math.max(0, motion.span.x);
  const p = motion.depth.x;
  let depth = clamp((6 + 24 * p) * (1 + 0.35 * (p - q)), 4, 39);
  let span = 28 + 42 * q;
  const flat = 1 + (edge < 2 ? 27 : 23) * q;
  let box: Rect;
  if (edge < 0) {
    // Keep the projected area equal to the original 54px circle.
    const r = 27 - 12.5 * Math.max(0, motion.stretch.x);
    depth = 2 * r;
    span = r + (Math.PI * (27 * 27 - r * r)) / (4 * r);
    box = [x - span, y - r, x + span, y + r];
  } else if (edge < 2) {
    box = [
      x - (edge === 1 ? depth : 0),
      y - span,
      x + (edge === 0 ? depth : 0),
      y + span,
    ];
  } else {
    box = [
      x - span,
      y - (edge === 3 ? depth : 0),
      x + span,
      y + (edge === 2 ? depth : 0),
    ];
  }
  return { motion, box, edge, depth, span, flat };
}

export function paintReplyNotice(
  canvas: HTMLCanvasElement,
  notice: Notice,
  ratio: number,
) {
  const { motion, box, edge, depth, span, flat } = notice;
  const [l, t, r, b] = box;
  const w = r - l,
    h = b - t;
  const scale = Math.max(2, Math.min(3, ratio * 2));
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.scale(scale, scale);
  ctx.fillStyle = "#030406";
  ctx.beginPath();
  if (edge < 0) ctx.roundRect(0, 0, w, h, depth / 2);
  else {
    ctx.save();
    ctx.translate(
      edge === 0 ? 0 : edge === 1 ? w : w / 2,
      edge === 2 ? 0 : edge === 3 ? h : h / 2,
    );
    ctx.rotate([-Math.PI / 2, Math.PI / 2, 0, Math.PI][edge]);
    // Tangent shoulders join the bezel. Ripple displacement falls off towards the label.
    ctx.moveTo(-span, 0);
    for (const sign of [-1, 1]) {
      for (let i = 0; i <= 64; i++) {
        const a = sign < 0 ? i / 64 : 1 - i / 64;
        const v = a * a * (3 - 2 * a);
        const offset =
          sign *
          (span + (flat - span) * (v + 1.62 * a * (1 - a) * (1 - 2 * a)));
        const wave = surfaceDepth(motion.pool, 2, 160 + offset);
        ctx.lineTo(offset, clamp(depth * v + wave * (1 - v), 0, depth));
      }
    }
    ctx.lineTo(span, 0);
    ctx.restore();
  }
  ctx.fill();
  const progress =
    edge < 0 ? motion.stretch.x : Math.min(motion.depth.x, motion.span.x);
  ctx.globalAlpha = clamp((progress - 0.62) / 0.34, 0, 1);
  ctx.translate(w / 2, h / 2);
  const vertical = edge === 0 || edge === 1;
  ctx.beginPath();
  ctx.arc(vertical ? 0 : -22, vertical ? -25 : 0, 3.25, 0, 2 * Math.PI);
  ctx.fillStyle = "#63efba";
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "650 13px " + getComputedStyle(canvas).fontFamily;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (vertical)
    ["새", "답", "변"].forEach((letter, i) =>
      ctx.fillText(letter, 0, [-9, 9, 25][i] + 0.6),
    );
  else ctx.fillText("새 답변", 6, 0.6);
  return inkRegions(ctx, box, scale, 28);
}
