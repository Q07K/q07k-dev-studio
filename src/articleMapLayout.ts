import type { Article } from "./topics";

export const cardWidth = 204,
  cardHeight = 124;
const columnGap = 66,
  rowGap = 46,
  margin = 24,
  laneGap = 14;
type Card = {
  id: string;
  index: number;
  rank: number;
  row: number;
  x: number;
  y: number;
};
type Edge = { from: Card; to: Card; side: -1 | 0 | 1; lane: number };

// Rank by the longest path. Break a cycle for placement only; every real
// edge keeps its direction, including links that go back to an earlier rank.
export function articleMapLayout(plans: Article[]) {
  const cards = plans.map((p, index): Card => ({
    id: p.id,
    index,
    rank: 0,
    row: 0,
    x: 0,
    y: 0,
  }));
  const byId = new Map(cards.map((c) => [c.id, c]));
  const edges: Edge[] = [];
  const outgoing = cards.map(() => [] as Edge[]),
    incoming = cards.map(() => [] as Edge[]);
  for (const from of cards) {
    for (const link of plans[from.index].links) {
      const to = byId.get(link.target);
      if (!to || from === to) continue;
      const edge: Edge = { from, to, side: 0, lane: 0 };
      outgoing[from.index].push(edge);
      incoming[to.index].push(edge);
      edges.push(edge);
    }
  }
  const pending = new Set(
    cards.filter(
      (c) => outgoing[c.index].length + incoming[c.index].length > 0,
    ),
  );
  const isolated = cards.filter((c) => !pending.has(c));
  const degree = incoming.map((list) => list.length);
  const queue = [...pending].filter((c) => !degree[c.index]);
  let cursor = 0;
  while (pending.size) {
    const next =
      queue[cursor] ??
      [...pending].reduce((a, b) =>
        degree[a.index] <= degree[b.index] ? a : b,
      );
    if (cursor < queue.length) cursor++;
    pending.delete(next);
    for (const { to } of outgoing[next.index]) {
      if (!pending.has(to)) continue;
      to.rank = Math.max(to.rank, next.rank + 1);
      if (--degree[to.index] === 0) queue.push(to);
    }
  }
  const columns = edges.length
    ? Math.max(...cards.map((c) => c.rank)) + 1
    : Math.min(3, Math.max(1, cards.length));
  const heights = Array<number>(columns).fill(0);
  for (const c of cards) {
    if (incoming[c.index].length || outgoing[c.index].length)
      c.row = heights[c.rank]++;
  }
  const rows = Math.max(0, ...heights);
  const span = (count: number) =>
    Math.max(0, count * (cardHeight + rowGap) - rowGap);
  const innerHeight = span(rows);
  for (const c of cards)
    c.y =
      (innerHeight - span(heights[c.rank])) / 2 + c.row * (cardHeight + rowGap);
  // Separate long paths into top/bottom lanes, clear of intermediate cards.
  let top = 0,
    bottom = 0;
  for (const edge of edges) {
    if (edge.to.rank === edge.from.rank + 1) continue;
    const sum = edge.from.y + edge.to.y + cardHeight;
    const above = sum === innerHeight ? top <= bottom : sum < innerHeight;
    edge.side = above ? -1 : 1;
    edge.lane = above ? top++ : bottom++;
  }
  const inset = (n: number) => (n ? 36 + (n - 1) * laneGap : 0);
  const contentY = margin + inset(top);
  const isolatedY =
    contentY + innerHeight + inset(bottom) + (edges.length ? rowGap : 0);
  isolated.forEach((c, i) => {
    c.rank = i % columns;
    c.y =
      isolatedY - contentY + Math.floor(i / columns) * (cardHeight + rowGap);
  });
  for (const c of cards) {
    c.x = margin + c.rank * (cardWidth + columnGap);
    c.y += contentY;
  }
  const width = margin * 2 + columns * (cardWidth + columnGap) - columnGap;
  const height =
    margin +
    (isolated.length
      ? isolatedY + span(Math.ceil(isolated.length / columns))
      : contentY + innerHeight + inset(bottom));
  function ports(list: Edge[], end: "from" | "to") {
    const sorted = [...list].sort(
      (a, b) => a.side - b.side || a[end].y - b[end].y,
    );
    const gap = Math.min(25, (cardHeight - 26) / Math.max(1, list.length - 1));
    return new Map(
      sorted.map((e, i) => [
        e,
        cardHeight / 2 + (i - (sorted.length - 1) / 2) * gap,
      ]),
    );
  }
  const starts = outgoing.map((list) => ports(list, "to")),
    ends = incoming.map((list) => ports(list, "from"));
  const paths = edges.map((e) => {
    const { from, to, side, lane } = e;
    const x = from.x + cardWidth,
      y = from.y + starts[from.index].get(e)!;
    const u = to.x - 3,
      v = to.y + ends[to.index].get(e)!;
    let path: string;
    if (!side) {
      const cx = (x + u) / 2;
      path =
        "M" +
        x +
        " " +
        y +
        " C" +
        cx +
        " " +
        y +
        " " +
        cx +
        " " +
        v +
        " " +
        u +
        " " +
        v;
    } else {
      const laneY =
        side < 0
          ? contentY - 36 - lane * laneGap
          : contentY + innerHeight + 36 + lane * laneGap;
      const a = x + 18 + (lane % 3) * 2,
        b = u - 15 - (lane % 3) * 2,
        r = 10,
        dir = Math.sign(b - a);
      path = [
        "M",
        x,
        y,
        "Q",
        a,
        y,
        a,
        y + side * 15,
        "L",
        a,
        laneY - side * r,
        "Q",
        a,
        laneY,
        a + dir * r,
        laneY,
        "H",
        b - dir * r,
        "Q",
        b,
        laneY,
        b,
        laneY - side * r,
        "L",
        b,
        v + side * 15,
        "Q",
        b,
        v,
        u,
        v,
      ].join(" ");
    }
    return { source: from.id, target: to.id, path };
  });
  return { cards, paths, width, height };
}
