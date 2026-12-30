import test from "node:test";
import assert from "node:assert/strict";
import {
  advanceDrop,
  bridgeOutline,
  retractTail,
  advanceFlight,
  launch,
  throwVelocity,
  dropOutline,
  motionProfiles,
  newDrop,
} from "../src/advisorMotion.ts";

test("opening the bridge preserves the head and thinning the neck does not shrink it", () => {
  const base = Array(20).fill(0);
  const contact = bridgeOutline(base, 29, 1, 0, 1, 0);
  const open = bridgeOutline(base, 29, 1, 1, 1, 0);
  assert.equal(contact[18], 56);
  assert.ok(open[7] > contact[7]);
  assert.deepEqual(contact.slice(12), open.slice(12));
  for (const pinch of [1, 0.5, 0.01, 0]) {
    const p = bridgeOutline(base, 68, 1, 1, pinch, 0);
    assert.ok(p[7] === 8 * pinch && p[13] === 27 && p[18] === 95);
  }
});

test("the end of the filament retracts into the free drop without moving the front", () => {
  const top = (time) => {
    const outline = [0, -27, 0, 27, 27, 0];
    retractTail(outline, 0, 0, 0, 1, time);
    assert.deepEqual(outline.slice(2), [0, 27, 27, 0]);
    return outline[1];
  };
  assert.ok(top(0) < top(0.03) && top(0.03) < top(0.06));
  assert.equal(top(0.072), -27);
});

test("the last stroke determines the throw and a paused hand cancels it", () => {
  const history = [0, 10, 20, 30, 40, 50].map((time) => ({
    time,
    x: 10 + time * 1.2,
    y: 90 - time * 0.8,
  }));
  const { vx, vy } = throwVelocity(history, 50);
  assert.ok(Math.abs(vx - 1200) < 1e-6 && Math.abs(vy + 800) < 1e-6);
  assert.deepEqual(throwVelocity(history, 140), { vx: 0, vy: 0 });
  assert.deepEqual(
    throwVelocity(
      history.map((s) => ({ ...s, x: s.time / 12, y: 0 })),
      50,
    ),
    { vx: 0, vy: 0 },
  );
  assert.ok(
    throwVelocity(
      [...history, { time: 70, x: 30, y: 80 }, { time: 85, x: 8, y: 91 }],
      85,
    ).vx < 0,
  );
});
test("throwing faster travels farther and settles consistently across refresh rates", () => {
  function distance(speed, hz) {
    const f = launch(200, 220, speed, 0);
    for (let i = 0; i < hz * 3; i++) advanceFlight(f, 2200, 440, 1 / hz);
    assert.equal(f.vx, 0);
    assert.equal(f.y, 220);
    return f.x - 200;
  }
  assert.ok(distance(1200, 60) > 2 * distance(550, 60));
  assert.ok(Math.abs(distance(1100, 30) - distance(1100, 144)) < 0.1);
});
test("grazing throws skip, direct hits merge, slow contacts slide", () => {
  const f = launch(400, 30, 1150, -900);
  advanceFlight(f, 800, 400, 0.01);
  assert.ok(f.vx > 0 && f.vy > 0 && Math.hypot(f.vx, f.vy) < 1600);
  assert.equal(f.edge, -1);
  const direct = launch(400, 30, 380, -1600);
  const hits = [];
  advanceFlight(direct, 800, 400, 0.01, (...values) => hits.push(values));
  assert.equal(direct.edge, 2);
  assert.equal(hits.length, 1);
  assert.ok(hits[0][3] > 1500 && hits[0][4] > 350);
  const soft = launch(400, 30, 380, -310);
  advanceFlight(soft, 800, 400, 0.03);
  assert.equal(soft.edge, 2);
  assert.equal(soft.y, 27);
  assert.ok(soft.slip > 0);
  const x = soft.x;
  advanceFlight(soft, 800, 400, 1);
  assert.ok(soft.x > x && soft.slip < 0.1);
});
test("the tail keeps its heading through a corner, then swings past the stationary hand", () => {
  const d = newDrop(0, 0),
    p = motionProfiles[1];
  for (let i = 1; i <= 90; i++) advanceDrop(d, p, i * 6, 0, 1 / 180);
  for (let i = 1; i <= 5; i++) advanceDrop(d, p, 540, i * 6, 1 / 180);
  const [front, near, , , , , far, tip] = d.nodes;
  assert.ok(Math.abs(front.y - near.y) > Math.abs(front.x - near.x));
  assert.ok(Math.abs(tip.x - far.x) > Math.abs(tip.y - far.y));
  for (let i = 6; i <= 20; i++) advanceDrop(d, p, 540, i * 6, 1 / 180);
  let overshoot = 0;
  for (let i = 0; i < 180; i++) {
    advanceDrop(d, p, 540, 120, 1 / 180);
    overshoot = Math.max(overshoot, tip.y - 120);
  }
  assert.ok(overshoot > 3 && Math.abs(tip.y - 120) < 0.5);
});

function area(points) {
  let sum = 0;
  for (let i = 0; i < points.length; i += 2) {
    const j = (i + 2) % points.length;
    sum += points[i] * points[j + 1] - points[j] * points[i + 1];
  }
  return sum / 2;
}
for (const profile of motionProfiles) {
  test(
    profile.name + " stretches, turns and returns to rest at constant area",
    () => {
      const d = newDrop(0, 0);
      const initial = area(dropOutline(d, profile));
      for (const [x, y] of [
        [60, 0],
        [120, 0],
        [170, 50],
        [50, 60],
        [60, -40],
      ]) {
        advanceDrop(d, profile, x, y, 1 / 60);
        const points = dropOutline(d, profile);
        assert.ok(points.every(Number.isFinite));
        assert.ok(Math.abs(area(points) / initial - 1) < 0.001);
        if (x === 60 && !y) assert.ok(points[0] - points[96] > 56);
      }
      for (let i = 0; i < 100; i++) advanceDrop(d, profile, 60, -40, 1 / 60);
      assert.ok(Math.hypot(d.x - 60, d.y + 40) < 0.01);
      const rest = dropOutline(d, profile);
      for (let i = 0; i < rest.length; i += 2) {
        assert.ok(
          Math.abs(Math.hypot(rest[i] - 60, rest[i + 1] + 40) - 27) < 0.01,
        );
      }
    },
  );
}
