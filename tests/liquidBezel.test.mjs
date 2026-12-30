import test from "node:test";
import assert from "node:assert/strict";
import {
  newBezel,
  drawBezel,
  impactBezel,
  pullOff,
  releaseIntoBezel,
  disturb,
  advanceBezel,
  perimeter,
  surfaceAt,
  surfaceDepth,
} from "../src/liquidBezel.ts";

test("only a direct energetic merge produces a delayed tip and detached bead", () => {
  const b = newBezel(680, 380);
  impactBezel(b, 2, 340, 0, 120, 0, false);
  assert.equal(b.splashes.length, 0);
  impactBezel(b, 2, 340, 0, 1300, 1200, false);
  assert.ok(b.splashes[0].lift > 0 && b.splashes[0].focus === 0);
  impactBezel(b, 2, 340, 0, 1300, 0, true);
  assert.ok(b.splashes[1].focus === 1);
  advanceBezel(b, 0.065);
  assert.ok(
    b.beads.length > 2 &&
      b.beads.every((p) => Math.abs(p.u - 340) > 30 && p.radius < 3),
  );
  advanceBezel(b, 0.175);
  const tip = b.beads.find((p) => p.radius > 4);
  assert.ok(tip && tip.u === 340 && tip.dv > 0);
  // Simultaneous impacts move the local surface below the resting rim.
  const height = tip.v - surfaceDepth(b, tip.side, tip.u);
  assert.ok(height > 58 && height < 62);
  const radius = tip.radius;
  advanceBezel(b, 0.11);
  assert.ok(tip.dv < 0 && tip.radius === radius && !tip.entering);
  advanceBezel(b, 0.14);
  assert.ok(tip.entering && b.beads.length === 0);
  assert.ok(b.active && b.splashes.length === 0);
});

test("a detached bead carries lateral momentum and lands once on the moving surface", () => {
  const run = (hz, side) => {
    const b = newBezel(680, 380);
    impactBezel(b, side, 340, 190, 1460, 290, true);
    advanceBezel(b, 0.24);
    const bead = b.beads.find((p) => p.radius > 4);
    assert.ok(bead && bead.du > 0);
    const start = bead.u;
    for (let i = 0; i < hz / 2; i++) advanceBezel(b, 1 / hz);
    assert.ok(!b.beads.length && bead.entering && bead.u > start + 6);
    return bead.u;
  };
  for (let edge = 0; edge < 4; edge++)
    assert.ok(Math.abs(run(30, edge) - run(144, edge)) < 1.2);
});

test("a short held impact may focus once, but delayed release cannot replay the splash", () => {
  const b = newBezel(680, 380);
  const hit = impactBezel(b, 1, 680, 170, 1400, -30, false);
  assert.equal(hit.focus, 0);
  advanceBezel(b, 0.04);
  releaseIntoBezel(hit, 1400, 167);
  assert.ok(hit.focus > 0.95);
  advanceBezel(b, 0.3);
  const late = impactBezel(b, 1, 680, 170, 1400, -30, false);
  advanceBezel(b, 0.14);
  releaseIntoBezel(late, 1400, 170);
  assert.equal(late.focus, 0);
  advanceBezel(b, 6);
  assert.ok(!b.active && !b.beads.length);
});

test("pinch-off retracts at the old anchor and leaves a fading surface wave", () => {
  const b = newBezel(680, 380);
  pullOff(b, 2, 260, 500, 120);
  advanceBezel(b, 0.04);
  assert.equal(b.recoil[0].u, 260);
  assert.ok(surfaceAt(b, 260) > 0);
  advanceBezel(b, 0.05);
  assert.ok(!b.recoil.length && b.active);
  advanceBezel(b, 6);
  assert.ok(!b.active);
});

test("both sides of the recoil follow a sloping wave and close inside the rim", () => {
  for (const edge of [0, 1, 2, 3])
    for (const direction of [-1, 1]) {
      const b = newBezel(664, 350);
      const center = 175;
      pullOff(b, edge, center, 1600, direction * 1600);
      advanceBezel(b, 0.024);
      // Capture the last path in the recoil's local tangent/normal frame.
      const path = [];
      const add = (u, v) => path.push([u, v]);
      drawBezel(
        {
          beginPath() {
            path.length = 0;
          },
          moveTo: add,
          lineTo: add,
          rect() {},
          save() {},
          restore() {},
          translate() {},
          transform() {},
          bezierCurveTo() {},
          quadraticCurveTo() {},
          arc() {},
          closePath() {},
          fill() {},
        },
        b,
      );
      const depth = (u) => surfaceDepth(b, edge, center + u);
      assert.ok(Math.abs(depth(16) - depth(-16)) > 10);
      for (const sign of [-1, 1]) {
        const root = path.filter(([u]) => u * sign >= 12);
        assert.ok(root.some(([u, v]) => v <= -7 && v < depth(u)));
        assert.ok(root.some(([u, v]) => Math.abs(v - depth(u)) <= 1.01));
      }
    }
});

test("repeated contact bounds the number of sheets and never leaves a stale drop", () => {
  const b = newBezel(270, 282);
  for (let j = 0; j < 18; j++) impactBezel(b, j % 4, 54, 82, j * 90, 0, true);
  assert.ok(
    b.splashes.length <= 4 && b.splashes.every((s) => Number.isFinite(s.focus)),
  );
  advanceBezel(b, 7);
  assert.equal(b.splashes.length, 0);
  assert.equal(b.active, false);
});
function impact(v, t = 0) {
  const b = newBezel(680, 380);
  disturb(b, 2, 340, 0, v, t);
  advanceBezel(b, 0.1);
  return b;
}
test("stronger impacts depress the centre, displacing more liquid into both crests", () => {
  const weak = impact(130),
    strong = impact(1400);
  assert.ok(surfaceAt(strong, 340) < surfaceAt(weak, 340));
  assert.ok(surfaceAt(strong, 400) > surfaceAt(weak, 400) * 2);
  assert.ok(Math.abs(surfaceAt(strong, 400) - surfaceAt(strong, 280)) < 0.05);
  assert.ok(Math.abs(strong.level.reduce((a, b) => a + b, 0)) < 0.001);
});
test("directional momentum changes the higher crest on all four sides", () => {
  for (let edge = 0; edge < 4; edge++) {
    const b = newBezel(680, 380);
    disturb(b, edge, 340, 190, 1400, 800);
    advanceBezel(b, 0.1);
    const sample = (d) => surfaceAt(b, perimeter(b, edge, 340 + d, 190 + d));
    assert.ok(sample(60) > sample(-60) * 1.5);
  }
});
test("one surface transmits ripples across a corner, superposes hits and settles", () => {
  const b = newBezel(680, 380);
  disturb(b, 2, 645, 0, 1300, 300);
  advanceBezel(b, 0.17);
  assert.ok(surfaceAt(b, perimeter(b, 1, 680, 50)) > 10);
  disturb(b, 0, 0, 200, 900, -470);
  advanceBezel(b, 0.4);
  assert.ok(b.active);
  advanceBezel(b, 6);
  assert.ok(!b.active && b.level.every((v) => v === 0));
});
test("capillary modes disperse, damp and are independent of frame rate", () => {
  const a = impact(1000),
    b = impact(1000);
  advanceBezel(a, 0.4);
  for (let i = 0; i < 48; i++) advanceBezel(b, 1 / 120);
  assert.ok(a.level.every((v, i) => Math.abs(v - b.level[i]) < 1e-4));
  const energy = (m) => Math.hypot(m.a, m.b);
  assert.ok(energy(a.modes[60]) < energy(a.modes[15]));
});
