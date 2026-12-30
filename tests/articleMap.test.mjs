import test from "node:test";
import assert from "node:assert/strict";
import {
  articleMapLayout,
  cardWidth,
  cardHeight,
} from "../src/articleMapLayout.ts";
import {
  newTopic,
  article,
  toggleReadingLink,
  patchArticle,
} from "../src/topics.ts";

function sample(edges) {
  const t = newTopic("주제");
  t.plans = edges.map((_, i) => article("글 " + (i + 1), [t.focus]));
  t.plans.forEach((p, i) => {
    p.links = edges[i].map((n) => ({ target: t.plans[n - 1].id }));
  });
  return t;
}
function checkLayout(t) {
  const original = JSON.stringify(t);
  const map = articleMapLayout(t.plans);
  assert.equal(JSON.stringify(t), original);
  assert.equal(map.cards.length, t.plans.length);
  assert.equal(map.paths.length, t.plans.flatMap((p) => p.links).length);
  for (const c of map.cards) {
    assert(
      c.x >= 0 &&
        c.y >= 0 &&
        c.x + cardWidth <= map.width &&
        c.y + cardHeight <= map.height,
    );
    for (const d of map.cards)
      if (c !== d)
        assert(
          Math.abs(c.x - d.x) >= cardWidth || Math.abs(c.y - d.y) >= cardHeight,
        );
  }
  for (const { source, target, path } of map.paths) {
    assert(!/undefined|Infinity|NaN/.test(path));
    assert(
      t.plans
        .find((p) => p.id === source)
        ?.links.some((l) => l.target === target),
    );
  }
  return map;
}
test("the six-article map shows all nine paths and aligns branches without drafts", () => {
  const t = sample([[2, 3, 5], [4, 6], [4, 5], [6], [6], []]);
  const layout = checkLayout(t);
  assert.deepEqual(
    layout.cards.map((c) => c.rank),
    [0, 1, 1, 2, 2, 3],
  );
  assert.equal(layout.paths.length, 9);
  assert(t.plans.every((p) => !p.draft));
});
test("isolated, back-linked and cyclic articles stay selectable and retain direction", () => {
  for (const edges of [
    [],
    [[]],
    [[], [], [], []],
    [[2], [1], []],
    [[2], [3], [1, 4], [3]],
    [[4], [], [2], [3]],
    [[2, 3], [3, 1], [1, 2], []],
  ]) {
    const t = sample(edges);
    assert.deepEqual(checkLayout(t), articleMapLayout(t.plans));
  }
});
test("links are directional and cannot point to self or a missing candidate; undo restores the passage and order", () => {
  const t = sample([[2, 3], [1], []]);
  const [a, b, c] = t.plans;
  a.links[0] = { target: b.id, passage: "선택한 문장", offset: 12 };
  const removed = toggleReadingLink(t, a.id, { target: b.id });
  assert.deepEqual(removed.plans[0].links, [{ target: c.id }]);
  assert.deepEqual(removed.plans[1].links, [{ target: a.id }]);
  const restored = patchArticle(removed, a.id, { links: a.links });
  assert.deepEqual(restored, t);
  const next = toggleReadingLink(t, c.id, { target: b.id });
  assert.deepEqual(next.plans[2].links, [{ target: b.id }]);
  assert.deepEqual(next.plans[0], a);
  assert.equal(toggleReadingLink(t, a.id, { target: a.id }), t);
  assert.equal(toggleReadingLink(t, a.id, { target: "unknown" }), t);
  assert.equal(toggleReadingLink(t, "unknown", { target: b.id }), t);
  assert.equal(next.questions, t.questions);
  assert.equal(next.plan, t.plan);
});
test("unavailable targets do not block the rest of the graph", () => {
  const t = sample([[2], []]);
  t.plans[0].links.push({ target: "removed" });
  assert.equal(articleMapLayout(t.plans).paths.length, 1);
});
