import { test } from "node:test";
import assert from "node:assert/strict";
import { empty, day, loadJournal, draftText } from "../src/model.ts";
import {
  recordKey,
  rememberNoteDay,
  shiftDay,
  timelineData,
  timelineWeek,
} from "../src/studyTimeline.ts";

const time = (n) => +new Date(2026, 11, n, 13);
const draft = (id, n) => ({
  id,
  title: id,
  body: "본문",
  time: time(n),
  refs: [],
});
const week = (drafts, j) => timelineWeek(timelineData(drafts, j), "2026-12-22");

test("a history key survives journal reload and distinguishes simultaneous questions", () => {
  const d = draft("a", 22);
  const j = empty();
  j.studies = {
    a: {
      questions: ["first", "second"].map((id) => ({
        id,
        text: "공통 제목",
        time: time(20),
        reason: "",
        source: { text: "구절" },
      })),
    },
  };
  const before = timelineData([d], j).records.filter((p) => p.kind === "질문");
  const key = recordKey(before[1]);
  const restored = timelineData(
    [{ ...d, title: "수정" }],
    loadJournal(JSON.stringify(j)),
  );
  assert.deepEqual(
    restored.records.filter((p) => recordKey(p) === key).map((p) => p.inquiry),
    ["second"],
  );
  assert.ok(!key.includes("공통 제목"));
});

test("editing the same note preserves prior days without duplicate saves or public metadata", () => {
  const d = draft("a", 16),
    j = empty();
  j.studies = { a: { workedAt: time(17) } };
  j.noteDays = rememberNoteDay(j, d, time(19));
  assert.equal(rememberNoteDay(j, d, time(19)), j.noteDays);
  j.noteDays = rememberNoteDay(j, d, time(22));
  const saved = loadJournal(JSON.stringify(j));
  assert.deepEqual(
    saved.noteDays.a,
    [16, 17, 19, 22].map((n) => day(time(n))),
  );
  const view = week([d], saved);
  assert.deepEqual(
    view.rows[0].segments.map((s) => [s.first, s.last]),
    [
      [0, 1],
      [3, 3],
      [6, 6],
    ],
  );
  assert.equal(view.active.size, 4);
  assert.equal(draftText({ ...d, noteDays: j.noteDays }), draftText(d));
});

test("a judgment is a separate marker and all records on that date stay selectable", () => {
  const d = draft("a", 22);
  const view = week([d], {
    studies: {
      a: {
        milestones: [{ kind: "판단 변화", time: time(21), text: "바뀐 이유" }],
        resume: { question: "다음 질문", time: time(21), turn: "c" },
        chat: [
          {
            id: "c",
            time: time(20),
            question: "왜?",
            citations: [{ text: "처음", peerClaim: true }],
            reflection: { time: time(21), text: "다시" },
          },
        ],
      },
    },
  });
  const parts = view.rows[0].segments;
  assert.deepEqual(
    parts.map((p) => p.marker),
    [false, true, false],
  );
  assert.equal(parts[1].points.length, 3);
  assert.ok(
    parts[1].points.some((p) => p.lines[0][1] === "처음" && p.inquiry === "c"),
  );
  assert.equal(parts[0].points[0].inquiry, "c");
});

test("origin and return use explicit dates, stay adjacent, and retain the parent conversation", () => {
  const docs = [draft("a", 16), draft("b", 18), draft("c", 20)];
  const origin = {
    time: time(18),
    parent: "a",
    turn: "source",
    question: "이유",
    reason: "동기",
  };
  const j = { studies: { b: { origin } } };
  const before = timelineData(docs, j);
  assert.ok(!before.records.some((p) => p.returning));
  origin.returned = time(21);
  origin.conclusion = "내 판단";
  const view = week(docs, j);
  assert.deepEqual(
    view.rows.map((r) => r.id),
    ["a", "b", "c"],
  );
  const returned = view.rows[0].segments.at(-1).points[0];
  assert.deepEqual(
    [returned.note, returned.inquiry, returned.date, returned.lines[0][1]],
    ["a", "source", "2026-12-21", "내 판단"],
  );
  assert.ok(!view.active.has("2026-12-19"));
  assert.deepEqual(
    week([docs[1]], j).rows.map((r) => r.id),
    ["b"],
  );
  assert.equal(week([docs[0]], j).active.size, 1);
});

test("old and missing data do not assign global activity or untimed chat to invented dates", () => {
  const j = {
    ...empty(),
    days: { "2026-12-19": ["원고 작성"] },
    studies: { a: { chat: [{ id: "c", question: "이전 대화" }] } },
  };
  assert.deepEqual(week([], j).rows, []);
  assert.equal(week([draft("a", 1)], j).active.size, 0);
  const d = draft("a", 16);
  j.studies.a.questions = [
    {
      id: "question",
      text: "질문",
      time: time(17),
      answeredAt: time(18),
      answer: "답변",
      reason: "이유",
    },
  ];
  j.studies.a.versions = [{ title: "v1", time: time(20), body: "내용" }];
  const view = week([d], j);
  assert.deepEqual(
    [...view.active].sort(),
    [16, 17, 18, 20].map((n) => day(time(n))),
  );
  assert.equal(view.rows[0].segments[0].points[0].inquiry, "question");
  assert.equal(view.rows[0].segments[1].points[0].kind, "노트 버전");
});

test("local calendar weeks work at year, leap day and DST boundaries", () => {
  assert.equal(shiftDay("2027-01-01", -1), "2026-12-31");
  assert.equal(shiftDay("2024-03-01", -1), "2024-02-29");
  assert.equal(shiftDay("2026-03-11", -7), "2026-03-04");
  assert.equal(shiftDay("2026-11-01", 1), "2026-11-02");
});
