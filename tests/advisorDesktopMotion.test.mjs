import test from "node:test";
import assert from "node:assert/strict";
import { desktopMotion } from "../src/desktopLiquid.ts";
import { locate } from "../src/edgeMenu.ts";

// Same grip, collision rules and frame scheduler as the Windows overlay.
const w = 920,
  h = 640;
function rig(t, edge, blocked = [], depth = 340) {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const pos = (d, offset = 0) =>
    edge < 2
      ? { x: edge === 0 ? d : w - d, y: h / 2 + offset }
      : { x: w / 2 + offset, y: edge === 2 ? d : h - d };
  const run = desktopMotion(
    w,
    h,
    { ...pos(depth), edge: depth === 0 ? edge : -1 },
    blocked,
  );
  const step = (ms = 8) => run.step((now += ms));
  function move(d, ms = 8, offset = 0) {
    now += ms;
    run.move(pos(d, offset), now);
    return step(0);
  }
  const press = () => run.press(now);
  const release = () => run.release(now);
  function toss() {
    press();
    for (const d of [324, 308, 292, 276, 260, 244, 228]) move(d);
    return release();
  }
  function until(mode) {
    for (let i = 0; i < 300; i++) {
      const p = step(10);
      if (p.state.mode === mode) return p;
    }
    assert.fail("did not reach " + mode);
  }
  return { step, run, press, move, release, pos, toss, until };
}

for (const side of [0, 1, 2, 3]) {
  test("a flick coasts, wets and settles on bezel " + side, (t) => {
    const { run, step, pos, toss, until } = rig(t, side);
    const launch = toss();
    assert.equal(launch.state.mode, "flight");
    const coast = step(40);
    const a = launch.state.grip,
      b = coast.state.grip;
    assert.ok(Math.hypot(b.x - a.x, b.y - a.y) > 60);
    assert.equal(coast.state.edge, -1);
    const hit = until("settle");
    assert.equal(hit.state.edge, side);
    assert.ok(hit.tiles.some((tile) => tile.side === side));
    assert.ok(hit.motion.pool.splashes.some((s) => s.merge && s.side === side));
    until("idle");
    assert.deepEqual(locate(run.spot(), w, h), pos(0));
  });
  test("taskbar side " + side + " rebounds without wetting or docking", (t) => {
    const { run, step, toss } = rig(t, side, [side]);
    toss();
    let wasNear = false,
      bounced = false;
    for (let i = 0; i < 200; i++) {
      const p = step(12);
      const { x, y, edge } = p.state;
      const distance = [x, w - x, y, h - y][side];
      assert.ok(distance >= 27 - 1e-6);
      if (distance < 38) wasNear = true;
      if (wasNear && distance > 65) bounced = true;
      assert.equal(edge, -1);
      assert.equal(p.motion.pool.splashes.length, 0);
      assert.ok(p.tiles.every((t) => t.side !== side));
    }
    assert.ok(bounced);
    assert.equal(run.spot().edge, -1);
  });
}
test("a pause places the peeled drop, and a slow return restores its grip", (t) => {
  const { press, move, step, release, until, run, pos } = rig(t, 2, [], 0);
  press();
  assert.equal(move(67).state.edge, 2);
  assert.equal(move(68).state.edge, -1);
  move(285);
  step(50);
  step(50);
  assert.equal(release().state.mode, "settle");
  until("idle");
  assert.deepEqual(locate(run.spot(), w, h), pos(285));
  press();
  assert.equal(move(58).state.edge, -1);
  assert.equal(move(57).state.edge, 2);
  move(18);
  release();
  until("idle");
  assert.equal(run.spot().edge, 2);
});
test("catching the drop in flight cancels its old momentum", (t) => {
  const { toss, step, press, release, until } = rig(t, 2);
  toss();
  const p = step(30);
  assert.deepEqual(press(), p.state.grip);
  step(40);
  assert.equal(release().state.mode, "settle");
  assert.deepEqual(until("idle").state.grip, p.state.grip);
});
test("catching the impact preserves its lobe until a pull takes over", (t) => {
  const { toss, step, press, move, until } = rig(t, 2);
  toss();
  until("settle");
  const p = step(20);
  const hit = p.motion.pool.splashes.find((h) => h.merge);
  assert.ok(hit);
  press();
  step(8);
  assert.equal(hit.remaining, 1);
  move(21);
  assert.ok(hit.remaining > 0 && hit.remaining < 1);
  assert.equal(move(75).state.edge, -1);
  assert.equal(hit.remaining, 0);
});
