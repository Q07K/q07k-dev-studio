import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addQuestion,
  chatHistory,
  initialStudy,
  passage,
  locate,
  position,
  resumeAt,
  outstanding,
} from "../src/study.ts";
import {
  draftText,
  empty,
  loadJournal,
  parseDraft,
  publication,
} from "../src/model.ts";

const body =
  "청크 크기를 비교했다.\n\n긴 문맥이 필요한 경우\n\n판단을 보류한다.";
const start = body.indexOf("긴 문맥");
const source = passage(body, start, body.indexOf("\n", start));
const draft = { id: "test", title: "비교 기록", time: 8, body, refs: [] };

test("an exact quotation follows moves, never guesses for duplicates or deleted text", () => {
  assert.equal(locate(source.text + "\n다른 글", source), 0);
  assert.equal(locate(body + "\n" + source.text, source), -1);
  assert.equal(locate(body.replace(source.text, "짧은 문맥"), source), -1);
  const ambiguous = passage("중복\n중복", 0, 2);
  assert.equal(locate("중복", ambiguous), -1);
  assert.equal(source.text, "긴 문맥이 필요한 경우");
});

test("a private branch can be closed with two unanswered questions and resumed", () => {
  const goal = "비교할 조건 정하기";
  const step1 = addQuestion(
    {
      ...initialStudy,
      goal,
      pending: { source, text: "512가 유리할까?", reason: "동료 의견 확인" },
    },
    "a",
    1,
  );
  const step2 = addQuestion(
    {
      ...step1,
      pending: {
        source,
        parent: "a",
        text: "앞뒤 청크로 보완할까?",
        reason: "대안 탐색",
      },
    },
    "b",
    2,
  );
  const study = {
    ...step2,
    position: position(body, start + 2),
    finishedAt: 3,
  };
  const saved = loadJournal(
    JSON.stringify({ ...empty(), studies: { test: study } }),
  ).studies.test;
  assert.deepEqual(
    outstanding(saved).map((q) => q.id),
    ["a", "b"],
  );
  assert.equal(saved.questions[1].parent, "a");
  assert.equal(saved.questions[0].reason, "동료 의견 확인");
  assert.equal(saved.questions[1].goal, goal);
  assert.equal(resumeAt(body, saved.position), start + 2);
  assert.equal(saved.position.excerpt, source.text);
  saved.questions[0].answer = "내 실험이 필요하다.";
  saved.questions[0].answeredAt = 4;
  assert.deepEqual(
    outstanding(saved).map((q) => q.id),
    ["b"],
  );
  assert.equal(step1.questions[0].answer, "");
  assert.equal(saved.pending, undefined);
  assert.equal(
    addQuestion(
      { ...saved, pending: { text: " ", source, reason: "" } },
      "c",
      5,
    ).questions.length,
    2,
  );
});

test("resume respects UTF-16 offsets and relocates a moved paragraph", () => {
  const lines = "🔍 실험 내용 ".repeat(32);
  const cursor = position(lines, 70);
  assert.equal(resumeAt(lines, cursor), 70);
  assert.equal(resumeAt("앞부분\n" + body, position(body, start)), start + 4);
  assert.equal(resumeAt("바뀐 문서", cursor), 0);
  assert.equal(
    position(body + "\n\n", body.length + 2).excerpt,
    "판단을 보류한다.",
  );
});

test("legacy journals and public files stay independent of study fields", () => {
  assert.deepEqual(loadJournal(JSON.stringify(empty())), empty());
  const study = {
    ...initialStudy,
    goal: "비공개 목표",
    message: "입력 중",
    chat: [{ id: "q", question: "질문", answer: "비공개 답변" }],
    pending: { text: "비공개 질문", source, reason: "test" },
  };
  const withPrivateFields = {
    ...draft,
    study,
    position: position(body, start),
  };
  assert.equal(draftText(withPrivateFields), draftText(draft));
  assert.deepEqual(publication(withPrivateFields), publication(draft));
  assert.deepEqual(
    parseDraft({ name: "test.md", text: draftText(withPrivateFields) }),
    draft,
  );
});

test("chat sends only six answered pairs and no other journal fields", () => {
  const pairs = Array.from({ length: 7 }, (_, i) => ({
    id: String(i),
    question: String(i),
    answer: "답",
    goal: "비공개",
  }));
  const history = chatHistory([
    ...pairs,
    { id: "8", question: "실패", error: "오류" },
  ]);
  assert.equal(history.length, 6);
  assert.deepEqual(history[0], { question: "1", answer: "답" });
  assert.deepEqual(
    chatHistory([{ ...pairs[0], answer: "🔍".repeat(5000) }])[0].answer,
    "🔍".repeat(4000),
  );
});
