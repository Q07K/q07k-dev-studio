import { motionProfiles, type Profile } from "./advisorMotion.ts";
import { createLiquidMotion, type LiquidMotion } from "./advisorLiquid.ts";
import { clamp } from "./edgeMenu.ts";
import { drawBezel, rim } from "./liquidBezel.ts";

// The sample and manual drag share the same spring, contact and release path.
export function mountMotion(host: HTMLElement, index: number) {
  const canvas = host.querySelector("canvas")!;
  const ctx = canvas.getContext("2d")!;
  const handle = host.querySelector<HTMLButtonElement>(".motion-handle")!;
  const play = host.querySelector<HTMLButtonElement>(".motion-play");
  const dock = host.querySelector<HTMLButtonElement>(".motion-dock")!;
  const peel = host.querySelector<HTMLButtonElement>(".motion-peel")!;
  const toss = host.querySelector<HTMLButtonElement>(".motion-toss")!;
  const slow = host.querySelector<HTMLButtonElement>(".motion-slow")!;
  const profile: Profile = { ...motionProfiles[index] };
  let w = 0,
    h = 0,
    x = 0,
    y = 0,
    ratio = 1,
    pointer = -1,
    ox = 0,
    oy = 0;
  let frame = 0,
    last = 0,
    clock = 0,
    mode = "idle",
    startX = 0,
    startY = 0,
    approach = 0;
  let motion: LiquidMotion;
  const playing = () =>
    mode === "demo" || mode === "flick" || mode === "dock" || mode === "peel";
  const controls = (which = "") => {
    if (play) play.textContent = which === "demo" ? "정지" : "급회전";
    dock.textContent = which === "dock" ? "정지" : "살짝 밀기";
    peel.textContent = which === "peel" ? "정지" : "떼기";
    toss.textContent = which === "flick" ? "정지" : "던지기";
  };
  const smooth = (n: number) => {
    const v = clamp(n, 0, 1);
    return v * v * (3 - 2 * v);
  };
  function draw() {
    ctx.setTransform(ratio, 0, 0, ratio, rim * ratio, rim * ratio);
    ctx.clearRect(-rim, -rim, w + 2 * rim, h + 2 * rim);
    ctx.fillStyle = "#000";
    drawBezel(ctx, motion.pool);
    motion.drawBody(ctx);
    const { x, y, edge, mode } = motion.state();
    if (playing()) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.33);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 19);
      ctx.lineTo(5, 14);
      ctx.lineTo(8, 21);
      ctx.lineTo(11, 20);
      ctx.lineTo(8, 13);
      ctx.lineTo(15, 13);
      ctx.closePath();
      ctx.strokeStyle = "#171e2c";
      ctx.lineWidth = 2.5;
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.restore();
    }
    handle.style.left = rim + clamp(x, 0, w) + "px";
    handle.style.top = rim + clamp(y, 0, h) + "px";
    if (edge >= 0 && (mode === "idle" || mode === "settle")) {
      handle.style.left =
        rim + (edge < 2 ? (edge === 0 ? 0 : w) : clamp(x, 32, w - 32)) + "px";
      handle.style.top =
        rim + (edge >= 2 ? (edge === 2 ? 0 : h) : clamp(y, 32, h - 32)) + "px";
    }
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    mode = "idle";
    pointer = -1;
    controls();
    motion.stop();
    draw();
  }
  function release(time: number, cancelled = false) {
    pointer = -1;
    controls();
    motion.release(time, cancelled);
    mode = motion.state().mode;
  }
  const pushTime = () => 0.18 * Math.min(1, w / 660) ** 0.7;
  function sample(t: number) {
    if (t < approach) {
      const phase = smooth(t / approach);
      x = startX + (w / 2 - startX) * phase;
      y = startY + (h / 2 - startY) * phase;
      return;
    }
    t -= approach;
    if (mode === "peel") {
      // Hold against the right edge, then pull diagonally across the
      // break distance. The actual drag solver decides when it separates.
      const press = smooth(t / 0.64);
      const away = smooth((t - 0.92) / 0.15);
      const travel = Math.min(164, w * 0.56, h * 0.5);
      x = w / 2 + (w / 2 - 16) * press - travel * away;
      y = h * (0.5 - 0.19 * press) + travel * away;
    } else if (mode === "dock") {
      const u = smooth(t / 1.15);
      x = w * (0.5 + 0.2 * u);
      y = h / 2 + (13 - h / 2) * u;
    } else if (mode === "flick") {
      const load = smooth(t / 0.57),
        push = clamp((t - 0.57) / pushTime(), 0, 1) ** 2;
      x = w * (0.5 - 0.23 * load + 0.33 * push);
      y = h * (0.5 + 0.14 * load - 0.12 * push * Math.min(1, w / (1.65 * h)));
    } else {
      // Continuous input through a U-turn, then a reversal and sudden stop.
      const r = Math.min(86, h * 0.2, w * 0.16);
      const theta = Math.PI * clamp((t - 0.78) / 0.32, 0, 1);
      const sweep = clamp((t - 1.1) / 0.31, 0, 1);
      const launch = clamp((t - 1.88) / 0.27, 0, 1);
      x =
        w *
        (0.5 -
          0.27 * smooth(t / 0.42) +
          0.44 * clamp((t - 0.42) / 0.36, 0, 1) ** 1.65 -
          0.43 * sweep +
          0.5 * launch ** 2);
      x += r * Math.sin(theta);
      y = h * 0.5 - r * smooth(t / 0.42) * Math.cos(theta) - r * launch;
    }
  }
  function tick(now: number) {
    frame = 0;
    const dt =
      clamp((now - last) / 1000, 0, 0.06) *
      (mode !== "drag" && slow.getAttribute("aria-pressed") === "true"
        ? 0.42
        : 1);
    last = now;
    clock += dt;
    motion.tick(
      dt,
      playing()
        ? () => {
            const duration =
              mode === "demo"
                ? 2.34
                : mode === "dock"
                  ? 1.15
                  : mode === "peel"
                    ? 1.2
                    : 0.57 + pushTime();
            const end = approach + duration;
            const a = clock - dt,
              b = Math.min(clock, end);
            const count = Math.ceil((b - a) * 180);
            for (let i = 1; i <= count; i++) {
              const t = a + ((b - a) * i) / count;
              sample(t);
              motion.move(x, y, t * 1000);
              motion.interact((b - a) / count);
            }
            if (clock >= end) release(end * 1000);
          }
        : undefined,
    );
    if (!playing()) mode = motion.state().mode;
    draw();
    if (mode !== "idle" || motion.pool.active)
      frame = requestAnimationFrame(tick);
  }
  function begin(next: string) {
    cancelAnimationFrame(frame);
    clock = 0;
    last = performance.now();
    mode = next;
    frame = requestAnimationFrame(tick);
  }
  function demo(which = "demo") {
    if (pointer >= 0) return;
    if (mode === which) {
      stop();
      if (motion.pool.active) begin("idle");
      return;
    }
    motion.grab(0);
    ({ x, y } = motion.state());
    startX = x;
    startY = y;
    const distance = Math.hypot(startX - w / 2, startY - h / 2);
    approach = distance > 1 ? clamp(distance / 620, 0.24, 0.57) : 0;
    controls(which);
    begin(which);
  }
  if (play) play.onclick = () => demo();
  dock.onclick = () => demo("dock");
  peel.onclick = () => demo("peel");
  toss.onclick = () => demo("flick");
  slow.onclick = () =>
    slow.setAttribute(
      "aria-pressed",
      String(slow.getAttribute("aria-pressed") !== "true"),
    );
  function point(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left - rim, y: e.clientY - rect.top - rim };
  }
  handle.onpointerdown = (e) => {
    if (e.button !== 0 || pointer >= 0) return;
    e.preventDefault();
    const pos = point(e);
    pointer = e.pointerId;
    handle.setPointerCapture(pointer);
    motion.grab(e.timeStamp);
    ({ x, y } = motion.state());
    ox = x - pos.x;
    oy = y - pos.y;
    controls();
    begin("drag");
  };
  handle.onpointermove = (e) => {
    if (pointer !== e.pointerId) return;
    const moves = e.getCoalescedEvents?.() ?? [];
    for (const event of moves.length ? moves : [e]) {
      const pos = point(event);
      x = clamp(pos.x + ox, 0, w);
      y = clamp(pos.y + oy, 0, h);
      motion.move(x, y, event.timeStamp);
    }
  };
  handle.onpointerup =
    handle.onpointercancel =
    handle.onlostpointercapture =
      (e) => {
        if (e.pointerId !== pointer) return;
        const now = performance.now();
        motion.interact(clamp((now - last) / 1000, 0.001, 0.04));
        last = now;
        release(e.timeStamp, e.type !== "pointerup");
      };
  handle.onclick = (e) => {
    if (!e.detail) demo();
  };
  function resize() {
    if (
      canvas.clientWidth < 2 * rim + 64 ||
      canvas.clientHeight < 2 * rim + 64
    ) {
      cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    w = canvas.clientWidth - 2 * rim;
    h = canvas.clientHeight - 2 * rim;
    motion = createLiquidMotion(w, h, profile, {
      x: w / 2,
      y: h / 2,
      edge: -1,
    });
    ratio = Math.max(2, Math.min(3, devicePixelRatio * 2));
    canvas.width = Math.round((w + 2 * rim) * ratio);
    canvas.height = Math.round((h + 2 * rim) * ratio);
    stop();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  return {
    profile,
    draw,
    dispose() {
      observer.disconnect();
      cancelAnimationFrame(frame);
    },
  };
}
