import test from "node:test";
import assert from "node:assert/strict";
import { mountMotion } from "../src/advisorMotionPreview.ts";
import { bridgeOutline } from "../src/advisorMotion.ts";
import {
  advanceBezel,
  drawBezel,
  impactBezel,
  newBezel,
  surfaceDepth,
} from "../src/liquidBezel.ts";

// Record paths in the same local frame as the renderer, before pixel rounding.
function recorder() {
  const fills = [];
  let path = [];
  const ctx = {
    clearRect() {
      fills.length = 0;
    },
    beginPath() {
      path = [];
    },
    moveTo(x, y) {
      path.push([x, y]);
    },
    lineTo(x, y) {
      path.push([x, y]);
    },
    arc(x, y, r, start, end) {
      path.push([x, y, r, start, end]);
    },
    fill() {
      fills.push(path);
    },
    closePath() {},
    rect() {},
    save() {},
    restore() {},
    translate() {},
    transform() {},
    setTransform() {},
    scale() {},
    rotate() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
  };
  return { ctx, fills };
}

test("a lifted sheet has one rounded end connected to both flanks", () => {
  for (const [speed, slip, ms] of [
    [1250, -1125, 16],
    [1150, 500, 76],
    [920, -828, 132],
    [2400, -100, 136],
  ]) {
    const pool = newBezel(664, 350);
    impactBezel(pool, 2, 332, 0, speed, slip, false);
    advanceBezel(pool, ms / 1000);
    const { ctx, fills } = recorder();
    drawBezel(ctx, { ...pool, beads: [] });
    assert.equal(fills.length, 3);
    for (const path of fills.slice(1)) {
      const i = path.findIndex((p) => p.length === 5);
      assert.ok(i > 0 && i < path.length - 1);
      const [x, y, r, start, end] = path[i];
      assert.equal(start - end, Math.PI);
      for (const side of [-1, 1]) {
        const [u, v] = path[i + side];
        assert.ok(Math.hypot(u - (x + side * r), v - y) < 1e-6);
      }
    }
  }
});

test("both feet are submerged and a receding impact cannot leave an overhang", () => {
  for (const side of [0, 1, 2, 3])
    for (const slip of [-945, 945]) {
      const pool = newBezel(664, 350);
      const hit = impactBezel(pool, side, 332, 175, 2100, slip, true);
      for (let ms = 4; ms < 190; ms += 4) {
        advanceBezel(pool, 0.004);
        if (ms < 56) continue;
        const { ctx, fills } = recorder();
        drawBezel(ctx, pool);
        const body = fills[1];
        const u = hit.origin + hit.slide * (1 - Math.exp(-10 * hit.time));
        for (const [x, y] of [body[1], body.at(-2)])
          assert.ok(y <= surfaceDepth(pool, side, u + x));
        if (ms >= 124) {
          for (let i = 1; i < body.length; i++)
            assert.ok(body[i][0] >= body[i - 1][0] - 1e-6);
        }
      }
    }
});

test("the compressed shoulder narrows continuously on the way to the crown", () => {
  for (const gap of [-7, 0, 6, 12, 17])
    for (const pressure of [0, 0.5, 1]) {
      const p = bridgeOutline(Array(20).fill(0), gap, 1, 1, 1, pressure);
      for (let i = 2; i < p.length; i += 2) {
        assert.ok(p[i] >= p[i - 2]);
        assert.ok(p[i + 1] <= p[i - 1]);
      }
    }
});

test("catching a merging drop keeps the same crown on the next frame", (t) => {
  let now = 0,
    frame;
  t.mock.method(performance, "now", () => now);
  const globals = {
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    requestAnimationFrame: (f) => {
      frame = f;
      return 1;
    },
    cancelAnimationFrame: () => {
      frame = undefined;
    },
    devicePixelRatio: 1,
  };
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old);
      else delete globalThis[key];
    });
    globalThis[key] = value;
  }
  function height(regrab) {
    const { ctx, fills } = recorder();
    const handle = { style: {}, setPointerCapture() {} };
    const canvas = {
      clientWidth: 686,
      clientHeight: 370,
      getContext: () => ctx,
      getBoundingClientRect: () => ({ left: 0, top: 0 }),
    };
    const motion = mountMotion(
      {
        querySelector: (key) => {
          if (key === "canvas") return canvas;
          if (key === ".motion-handle") return handle;
          return { getAttribute: () => "false" };
        },
      },
      1,
    );
    const step = (ms) => frame((now += ms));
    function point(type, y) {
      handle["on" + type]({
        type,
        button: 0,
        pointerId: 1,
        clientX: 343,
        clientY: y,
        timeStamp: now,
        preventDefault() {},
      });
    }
    point("pointerdown", 185);
    for (let i = 1; i <= 7; i++) {
      step(112 / 2.3 / 7);
      point("pointermove", 185 - (112 * i) / 7);
    }
    point("pointerup", 73);
    for (let i = 0; i < 20 && fills.length < 3; i++) step(4);
    for (let i = 0; i < 5; i++) step(4);
    if (regrab) point("pointerdown", 23);
    step(1000 / 60);
    const peak = Math.max(...fills[1].map((p) => p[1]));
    motion.dispose();
    return peak;
  }
  const control = height(false);
  assert.ok(control > 40 && control < 45);
  assert.ok(Math.abs(height(true) - control) < 0.1);
});
