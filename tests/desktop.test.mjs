import test from "node:test";
import assert from "node:assert/strict";
import {
  parseSpot,
  home,
  locate,
  edgeAt,
  safeSpot,
  gripBounds,
  gripRaster,
  mask,
  buttons,
  normals,
  physical,
  tether,
} from "../src/edgeMenu.ts";
import { desktopRecords, desktopDraft } from "../src/desktopRecords.ts";

test("the 56 by 6 bezel opens to five separate 44px targets", () => {
  assert.deepEqual(tether(0).slice(0, 2), [0, 28]);
  assert.deepEqual(tether(0).slice(-2), [6, 0]);
  assert.deepEqual(tether(1).slice(-2), [84, 0]);
  assert.deepEqual(tether(1, 0, 12).slice(-2), [96, 0]);
  for (const edge of [-1, 0, 1, 2, 3]) {
    const points = buttons(edge);
    assert.equal(points.length, 5);
    for (const width of [320, 1366])
      for (const f of [0, 0.5, 1]) {
        const { x, y } = locate({ edge, x: f, y: f }, width, 560);
        const [l, t, r, b] = mask(x, y, edge, true);
        for (const { dx, dy } of points) {
          assert.ok(
            x + dx - 22 >= Math.max(l, 0) && x + dx + 22 <= Math.min(r, width),
          );
          assert.ok(
            y + dy - 22 >= Math.max(t, 0) && y + dy + 22 <= Math.min(b, 560),
          );
        }
      }
    points.forEach(({ dx, dy }, i) => {
      for (const other of points.slice(i + 1))
        assert.ok(Math.hypot(dx - other.dx, dy - other.dy) > 47);
      if (edge >= 0)
        assert.ok(dx * normals[edge][0] + dy * normals[edge][1] > 22);
    });
  }
});
test("all edges share the same antialiased pull, snap and recoil", () => {
  for (const ratio of [1, 1.25, 1.5, 1.75, 2, 3, 4, 5]) {
    for (const [pull, kick, stretch] of [
      [0, 0, 0],
      [0.25, 0, 0],
      [1, 0, 13],
      [1, 0, 0],
      [0.55, 0, 0],
      [0, -5, 0],
      [0, 2, 0],
    ]) {
      const frames = normals.map(([nx, ny], edge) =>
        gripRaster(
          nx ? (nx < 0 ? 800 : 0) : 400,
          ny ? (ny < 0 ? 800 : 0) : 400,
          edge,
          ratio,
          pull,
          kick,
          stretch,
        ),
      );
      const [left, right, top, bottom] = frames;
      const { width: w, height: h } = top;
      assert.equal(w, 56 * ratio);
      assert.equal(h, left.width);
      assert.equal(top.strips.length > 0, !pull && !kick);
      let partial = 0;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const a = top.data[(y * w + x) * 4 + 3];
          if (a > 8 && a < 247) partial++;
          assert.equal(a, bottom.data[((h - 1 - y) * w + x) * 4 + 3]);
          assert.equal(a, left.data[(x * h + y) * 4 + 3]);
          assert.equal(a, right.data[(x * h + h - 1 - y) * 4 + 3]);
          assert.equal(a, top.data[(y * w + w - 1 - x) * 4 + 3]);
        }
      assert.ok(partial > 40);
    }
  }
});
test("the free ball keeps the 27px radius and a soft perimeter", () => {
  const frame = gripRaster(123.4, 76.9, -1, 1.25);
  const alpha = frame.data.filter((_, i) => i % 4 === 3);
  const area = alpha.reduce((a, b) => a + b, 0) / 255;
  assert.ok(Math.abs(area - Math.PI * (27 * 1.25) ** 2) < 2);
  assert.ok(alpha.filter((a) => a > 8 && a < 247).length > 350);
  assert.equal(frame.strips.length, 0);
});
test("the grip's accessible click point stays on screen along every edge", () => {
  for (const edge of [0, 1, 2, 3]) {
    const { x, y } = locate({ edge, x: 0.5, y: 0.5 }, 1360, 860);
    const [l, t, r, b] = gripBounds(x, y, edge, 1360, 860);
    assert.ok(l >= 0 && r <= 1360 && t >= 0 && b <= 860);
    assert.ok(l < r && t < b);
  }
});
test("detachment hysteresis, edge placement and physical pixel rounding", () => {
  assert.equal(edgeAt(946, 200, 1000, 700), 1);
  assert.equal(edgeAt(940, 200, 1000, 700), -1);
  assert.equal(edgeAt(940, 200, 1000, 700, 1), 1);
  assert.equal(edgeAt(932, 200, 1000, 700, 1), -1);
  assert.equal(edgeAt(500, 5, 1000, 700), 2);
  assert.equal(edgeAt(500, 695, 1000, 700), 3);
  assert.equal(edgeAt(25, 210, 1000, 700), 0);
  assert.deepEqual(physical([0, 5, 50, 104], 1.25), [0, 6, 63, 130]);
  assert.deepEqual(parseSpot("bad"), home);
  assert.deepEqual(parseSpot('{"edge":5,"x":0,"y":0}'), home);
  assert.deepEqual(mask(960, 270, 1, false), [954, 242, 966, 298]);
});
test("a taskbar never attracts or retains a circle on any side", () => {
  const points = [
    [0, 350],
    [1000, 350],
    [500, 0],
    [500, 700],
  ];
  for (const [edge, [x, y]] of points.entries()) {
    const [dx, dy] = normals[edge];
    for (const gap of [-48, 0, 28, 57, 66]) {
      for (const old of [-1, edge]) {
        assert.equal(
          edgeAt(x + dx * gap, y + dy * gap, 1000, 700, old, [edge]),
          -1,
        );
      }
    }
    for (const [other, [a, b]] of points.entries()) {
      if (other !== edge)
        assert.equal(edgeAt(a, b, 1000, 700, -1, [edge]), other);
    }
  }
  assert.equal(edgeAt(25, 698, 1000, 700, 3, [3]), 0);
  assert.equal(edgeAt(25, 698, 1000, 700, 3, [0, 3]), -1);
});
test("stored positions, reset and keyboard docking use real bezels", () => {
  const free = { edge: -1, x: 0.4, y: 0.9 };
  for (const edge of [0, 1, 2, 3]) {
    const original = { edge, x: 0.35, y: 0.75 };
    const moved = safeSpot(original, [edge]);
    assert.equal(moved.edge, edge ^ 1);
    assert.equal(
      edge < 2 ? moved.y : moved.x,
      edge < 2 ? original.y : original.x,
    );
    assert.equal(safeSpot(moved, [edge]), moved);
    assert.equal(safeSpot(free, [edge]), free);
  }
  assert.deepEqual(safeSpot(home, [1]), { edge: 0, x: 0, y: 0.5 });
  assert.equal(safeSpot(home, [0, 1, 2, 3]).edge, -1);
});
test("folded native region stops at the black grip, including fractional DPI", () => {
  for (const edge of [0, 1, 2, 3]) {
    const { x, y } = locate({ edge, x: 0.5, y: 0.5 }, 1360, 860);
    for (const scale of [1, 1.25, 1.5, 1.75, 2]) {
      const [l, t, r, b] = physical(gripBounds(x, y, edge, 1360, 860), scale);
      const [depth, length] = edge < 2 ? [r - l, b - t] : [b - t, r - l];
      assert.equal(depth, Math.ceil(6 * scale));
      assert.ok(length >= 56 * scale && length <= 56 * scale + 1);
    }
  }
  assert.deepEqual(
    physical(gripBounds(680, 0, 2, 1360, 860), 1.25),
    [815, 0, 885, 8],
  );
});
test("the popover and Studio share threads but list previews exclude full turns", () => {
  const original = desktopDraft("테스트", false, "doc", 100);
  assert.equal(original.body, "");
  const memo = desktopDraft("제목\n본문", true, "memo", 500);
  assert.equal(memo.body, "제목\n본문");
  const drafts = [original, memo],
    notes = [{ id: "external", title: "학습", date: "", body: "본문" }];
  const journal = {
    studies: {
      doc: {
        chat: [
          { id: "1", question: "기본", answer: "완료", time: 300 },
          { id: "2", thread: "peer-a", question: "동료", time: 400 },
        ],
      },
    },
  };
  const find = (term, chats = true) =>
    desktopRecords(drafts, notes, journal, { kind: "find", term, chats });
  assert.deepEqual(
    find("").map((i) => i.thread),
    ["peer-a", "main"],
  );
  assert.equal(find("완료")[0].turns, undefined);
  assert.deepEqual(
    find("본문", false).map((i) => i.id),
    ["memo", "external"],
  );
  const [record] = desktopRecords(drafts, notes, journal, {
    kind: "read",
    target: { id: "doc", thread: "main" },
  });
  assert.deepEqual(
    record.turns.map((t) => t.id),
    ["1"],
  );
  assert.equal(journal.studies.doc.chat.length, 2);
});
