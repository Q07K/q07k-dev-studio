import { createLiquidMotion, type LiquidMotion } from "./advisorLiquid.ts";
import { motionProfiles } from "./advisorMotion.ts";
import { clamp, type Rect, type Point, type Spot } from "./edgeMenu.ts";
import { drawBezel } from "./liquidBezel.ts";

type Tile = { side: number; box: Rect };
type Wake = { u: number; time: number };
export type DesktopPose = {
  motion: LiquidMotion;
  state: ReturnType<LiquidMotion["state"]>;
  tiles: Tile[];
};

export function desktopMotion(
  w: number,
  h: number,
  origin: Point & { edge: number },
  blocked: readonly number[],
) {
  const motion = createLiquidMotion(w, h, motionProfiles[1], origin, {
    blocked,
  });
  const wakes = new Map<number, Wake>();
  let last = performance.now();
  function step(now: number) {
    const dt = clamp((now - last) / 1000, 0, 0.06);
    last = Math.max(last, now);
    motion.tick(dt);
    return pose(now);
  }
  function pose(now: number) {
    const state = motion.state();
    const {
      grip: { x, y },
      edge,
    } = state;
    // The desktop has no permanent simulated border. Only paint the moving
    // grip and short strips near recent impacts on the available bezels.
    const tiles: Tile[] = [];
    const crop = (side: number, l: number, t: number, r: number, b: number) => {
      const box: Rect = [
        Math.max(0, Math.floor(l)),
        Math.max(0, Math.floor(t)),
        Math.min(w, Math.ceil(r)),
        Math.min(h, Math.ceil(b)),
      ];
      if (box[2] > box[0] && box[3] > box[1]) tiles.push({ side, box });
    };
    crop(-1, x - 128, y - 128, x + 128, y + 128);
    if (motion.pool.active) {
      for (const hit of motion.pool.splashes)
        wakes.set(hit.side, { u: hit.origin, time: now });
      for (const tail of motion.pool.recoil)
        wakes.set(tail.side, { u: tail.u, time: now });
      if (edge >= 0) wakes.set(edge, { u: edge < 2 ? y : x, time: now });
      for (const [side, wake] of wakes) {
        if (now - wake.time > 850) {
          wakes.delete(side);
          continue;
        }
        if (blocked.includes(side)) continue;
        const vertical = side < 2,
          len = vertical ? h : w;
        let low = wake.u - 320,
          high = wake.u + 320;
        for (const p of motion.pool.beads)
          if (p.side === side) {
            low = Math.min(low, p.u - 12);
            high = Math.max(high, p.u + 12);
          }
        low = Math.max(32, low);
        high = Math.min(len - 32, high);
        if (vertical)
          crop(side, side === 0 ? 0 : w - 122, low, side === 0 ? 122 : w, high);
        else
          crop(side, low, side === 2 ? 0 : h - 122, high, side === 2 ? 122 : h);
      }
    }
    return { state, tiles, motion };
  }
  function press(time: number) {
    motion.grab(time);
    last = performance.now();
    return motion.state().grip;
  }
  function move(p: Point, time: number) {
    motion.move(p.x, p.y, time);
  }
  function release(time: number) {
    const now = performance.now();
    motion.interact(clamp((now - last) / 1000, 0.001, 0.04));
    last = now;
    motion.release(time);
    return pose(now);
  }
  function spot(): Spot {
    const {
      edge,
      grip: { x, y },
    } = motion.state();
    return { edge, x: x / w, y: y / h };
  }
  return { step, press, move, release, spot };
}
export type DesktopMotion = ReturnType<typeof desktopMotion>;

// Native clipping is also the input mask. Tile only occupied cells during
// free flight instead of intercepting the whole desktop until the drop lands.
export function inkRegions(
  ctx: CanvasRenderingContext2D,
  box: Rect,
  scale: number,
  limit: number,
): Rect[] {
  const [l, t, r, b] = box;
  const { width, height } = ctx.canvas;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const stride = Math.max(2, Math.round(scale * 6));
  const cols = Math.ceil(width / stride),
    rows = Math.ceil(height / stride);
  const ink = new Uint8Array(cols * rows);
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / stride) * cols;
    for (let x = 0; x < width; x++) {
      if (!pixels[(y * width + x) * 4 + 3]) continue;
      const col = Math.floor(x / stride);
      ink[row + col] = 1;
      x = (col + 1) * stride - 1;
    }
  }
  for (let group = 1; ; group *= 2) {
    const rects: Rect[] = [];
    for (let row = 0; row < rows; row += group) {
      let start = -1;
      for (let col = 0; col <= cols; col += group) {
        let filled = false;
        for (let i = row; i < Math.min(rows, row + group) && !filled; i++)
          for (let j = col; j < Math.min(cols, col + group); j++)
            if (ink[i * cols + j]) {
              filled = true;
              break;
            }
        if (filled && start < 0) start = col;
        if (start >= 0 && (!filled || col + group >= cols)) {
          const end = filled ? col + group : col;
          rects.push([
            l + (start * stride) / scale,
            t + (row * stride) / scale,
            Math.min(r, l + (end * stride) / scale),
            Math.min(b, t + ((row + group) * stride) / scale),
          ]);
          start = -1;
        }
      }
    }
    if (rects.length <= limit) return rects;
  }
}

export function paintDesktopMotion(
  pose: DesktopPose,
  canvases: Map<number, HTMLCanvasElement>,
  ratio: number,
  dragging: boolean,
) {
  const scale = Math.max(2, Math.min(3, ratio * 2));
  const rects: Rect[] = [];
  for (const { side, box } of pose.tiles) {
    const canvas = canvases.get(side);
    if (!canvas) continue;
    const [l, t, r, b] = box;
    const width = Math.ceil((r - l) * scale),
      height = Math.ceil((b - t) * scale);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.setTransform(scale, 0, 0, scale, -l * scale, -t * scale);
    ctx.clearRect(l, t, r - l + 1, b - t + 1);
    ctx.fillStyle = "#000";
    if (side < 0) pose.motion.drawBody(ctx);
    else drawBezel(ctx, pose.motion.pool);
    if (!dragging)
      rects.push(
        // Two frames plus the grip must fit the native 64-rectangle limit.
        ...inkRegions(ctx, box, scale, Math.floor(30 / pose.tiles.length)),
      );
  }
  return rects;
}
