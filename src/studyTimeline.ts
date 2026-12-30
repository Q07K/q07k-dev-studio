import { day, type Draft, type Journal } from "./model.ts";
import { growth } from "./learning.ts";

export function rememberNoteDay(
  journal: Journal,
  draft: Draft,
  now = Date.now(),
) {
  const saved = journal.noteDays?.[draft.id];
  const date = day(now);
  if (saved?.at(-1) === date) return journal.noteDays;
  // Preserve the last known dates of a pre-timeline note before replacing them.
  const previous =
    saved ??
    [draft.time, journal.studies?.[draft.id]?.workedAt].flatMap((t) =>
      t ? [day(t)] : [],
    );
  return { ...journal.noteDays, [draft.id]: [...new Set([...previous, date])] };
}

// Calendar arithmetic, not elapsed 24-hour periods (local midnight and DST).
export function shiftDay(date: string, offset: number) {
  const d = new Date(date + "T12:00:00");
  d.setDate(d.getDate() + offset);
  return day(+d);
}

export type RecordPoint = {
  note: string;
  date: string;
  time: number;
  kind: string;
  heading: string;
  lines: [string, string][];
  inquiry?: string;
  branch?: string;
  returning?: boolean;
};

// The journal is rebuilt on navigation. Keep only the event identity in history.
export function recordKey(p: RecordPoint) {
  return JSON.stringify([p.note, p.time, p.kind, p.inquiry, p.branch]);
}

export type TimelinePosition = {
  end: string;
  selected?: string;
  scrollTop: number;
};

export function timelineData(drafts: Draft[], journal: Journal) {
  const titles = new Map<string, string>();
  const parents = new Map<string, string>();
  const records: RecordPoint[] = [];
  const studies = journal.studies ?? {};
  for (const d of drafts) {
    const s = studies[d.id];
    titles.set(
      d.id,
      d.title.trim() ||
        s?.origin?.question ||
        s?.goal ||
        d.body
          .trim()
          .split("\n", 1)[0]
          ?.replace(/^#+\s*/, "")
          .slice(0, 100) ||
        s?.chat?.find((t) => !t.peerIntro)?.question ||
        "제목 없는 글",
    );
  }
  function add(
    note: string,
    time: number | undefined,
    entry: Omit<RecordPoint, "note" | "date" | "time">,
  ) {
    if (time && Number.isFinite(time))
      records.push({ ...entry, note, time, date: day(time) });
  }
  for (const d of drafts) {
    const id = d.id,
      s = studies[id],
      title = titles.get(id)!;
    const o = s?.origin;
    if (o) {
      const linked = o.parent !== id && titles.has(o.parent);
      if (linked) parents.set(id, o.parent);
      add(id, o.time, {
        kind: "파생 질문",
        heading: o.question,
        branch: id,
        lines: [
          ["갈라진 이유", o.reason],
          ["원래 노트", titles.get(o.parent) ?? "원래 노트를 찾을 수 없어요."],
        ],
      });
      if (linked && o.returned) {
        add(o.parent, o.returned, {
          kind: "본론 복귀",
          heading: o.question,
          branch: id,
          returning: true,
          inquiry: o.turn,
          lines: [
            ["탐구 결과", o.conclusion ?? ""],
            ["본론", titles.get(o.parent)!],
          ],
        });
      }
    }
    for (const q of s?.questions ?? []) {
      add(id, q.time, {
        kind: "질문",
        heading: q.text,
        inquiry: q.id,
        lines: [
          ["질문 이유", q.reason],
          ["구절", q.source?.text],
        ],
      });
      add(id, q.answeredAt, {
        kind: "답변",
        heading: q.text,
        inquiry: q.id,
        lines: [["내 답변", q.answer]],
      });
    }
    for (const t of s?.chat ?? []) {
      if (!t.peerIntro)
        add(id, t.time, {
          kind: "대화",
          heading: t.question,
          inquiry: t.id,
          lines: [
            ["질문 이유", t.reason ?? ""],
            ["관련 구절", t.citations?.[0]?.text ?? ""],
            ["노트", title],
          ],
        });
    }
    for (const v of s?.versions ?? []) {
      add(id, v.time, {
        kind: "노트 버전",
        heading: v.title || title,
        lines: [
          ["저장 이유", v.reason ?? ""],
          ["본문", v.body],
        ],
      });
    }
    if (s?.resume?.question)
      add(id, s.resume.time, {
        kind: "이어갈 질문",
        heading: s.resume.question,
        inquiry: s.resume.turn,
        lines: [["노트", title]],
      });
  }
  for (const m of growth(drafts, journal)) {
    add(m.draft.id, m.time, {
      kind: m.kind,
      heading: titles.get(m.draft.id)!,
      inquiry: m.turn,
      lines: m.before
        ? [
            ["처음 한 말", m.before],
            ["다시 쓴 설명", m.text],
          ]
        : [[m.kind, m.text]],
    });
  }

  // A save, a question and a checkpoint may describe the same activity.
  // Use bare dates only when no more specific entry exists for that note/day.
  const known = new Set(records.map((r) => r.note + "/" + r.date));
  for (const d of drafts) {
    const s = studies[d.id];
    const dates = new Set(journal.noteDays?.[d.id]);
    for (const time of [d.created, d.time, s?.workedAt, s?.finishedAt])
      if (time) dates.add(day(time));
    for (const date of dates) {
      if (known.has(d.id + "/" + date)) continue;
      const lastChat = s?.chat?.findLast((t) => !t.peerIntro);
      records.push({
        note: d.id,
        date,
        time: +new Date(date + "T00:00:00"),
        kind: "노트 활동",
        heading: titles.get(d.id)!,
        lines: [
          ["현재 본문", d.body],
          ["학습 목표", s?.goal ?? ""],
          ["최근 질문", lastChat?.question ?? ""],
        ],
      });
    }
  }
  records.sort((a, b) => b.time - a.time);
  return { titles, parents, records };
}

export type TimelineData = ReturnType<typeof timelineData>;
export type Segment = {
  first: number;
  last: number;
  points: RecordPoint[];
  marker: boolean;
};

export function timelineWeek(data: TimelineData, end: string) {
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(end, i - 6));
  const buckets = new Map<string, Map<string, RecordPoint[]>>();
  const active = new Set<string>();
  for (const p of data.records) {
    if (p.date < days[0] || p.date > end) continue;
    active.add(p.date);
    if (!buckets.has(p.note)) buckets.set(p.note, new Map());
    const dates = buckets.get(p.note)!;
    if (!dates.has(p.date)) dates.set(p.date, []);
    dates.get(p.date)!.push(p);
  }
  // Group by the most recent activity anywhere in the tree. Include a quiet
  // parent as a label, without inventing any dates for it.
  const children = new Map<string, string[]>();
  const roots: string[] = [];
  const seen = new Set<string>();
  function group(id: string) {
    if (seen.has(id)) return;
    seen.add(id);
    const parent = data.parents.get(id);
    if (parent) {
      group(parent);
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent)!.push(id);
    } else roots.push(id);
  }
  for (const id of buckets.keys()) group(id);
  const ordered: { id: string; parent?: string; segments: Segment[] }[] = [];
  seen.clear();
  function visit(id: string) {
    if (seen.has(id)) return;
    seen.add(id);
    const segments: Segment[] = [];
    for (const [i, date] of days.entries()) {
      const points = buckets.get(id)?.get(date);
      if (!points) continue;
      const marker = points.some((p) => p.kind === "판단 변화");
      const prev = segments.at(-1);
      // A change of mind or return to the main note needs its own date.
      if (
        prev &&
        prev.last === i - 1 &&
        !marker &&
        !prev.marker &&
        !points.some((p) => p.branch) &&
        !prev.points.some((p) => p.returning)
      ) {
        prev.last = i;
        prev.points.unshift(...points);
      } else segments.push({ first: i, last: i, points, marker });
    }
    ordered.push({ id, parent: data.parents.get(id), segments });
    children.get(id)?.forEach(visit);
  }
  roots.forEach(visit);
  // An imported journal can have circular parent references.
  for (const id of buckets.keys()) visit(id);
  return { days, rows: ordered, active };
}
