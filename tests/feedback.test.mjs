import { test } from "node:test";
import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import { history, isolateHistory, undo, redo } from "@codemirror/commands";
import { documentBlocks, moveBlock } from "../src/blocks.ts";
import {
  draftFeedbackRemaining,
  feedbackParts,
  feedbackPins,
  feedbackProgress,
  groupFeedbackPins,
  linkFeedback,
  pendingLines,
} from "../src/feedback.ts";
import { mathDelimiters } from "../src/math.ts";
import { originAnswer, splitFromTurn } from "../src/learning.ts";
import { trackPassages, undoBlockMoves } from "../src/passageTracking.ts";
import {
  chatHistory,
  locate,
  initialStudy,
  passage,
  questionFlow,
} from "../src/study.ts";

const body = "첫 번째 문장\n\n통계의 기준 시점\n\n마지막 문단";
const answer =
  "요약\n## 1. 도입\n> 첫 번째 문장\n설명\n## 2. 먼저 근거 확인\n> 기준 시점\n설명";
const draft = { body, title: "초안" };
const base = { id: "one", feedbackVersion: 1, question: "피드백", answer };
const edit = (text, turn, changes, userEvent) => {
  const tr = EditorState.create({ doc: text }).update({ changes, userEvent });
  const { chat } = trackPassages({ ...initialStudy, chat: [turn] }, tr);
  return [tr.newDoc.toString(), chat[0]];
};

test("prioritizes the actionable section, keeps original Markdown and does not split fenced headings", () => {
  const parts = feedbackParts(answer + "\n```md\n## 제목 예시\n```");
  assert.equal(parts.first, 1);
  assert.equal(parts.intro, "요약");
  assert.equal(parts.parts.length, 2);
  assert.match(parts.parts[1].body, /## 제목 예시/);
  assert.equal(feedbackParts("짧은 의견").parts[0].body, "짧은 의견");
  const linked = linkFeedback(base, [draft]);
  assert.deepEqual(chatHistory([linked]), [
    { question: base.question, answer },
  ]);
  assert.equal(questionFlow(body, [linked])[0].text, "");
  assert.equal(linkFeedback(linked, [draft]), linked);
});

test("a separate note keeps only the selected feedback item, even after reordering and reopening", () => {
  const turn = {
    ...base,
    reason: "답변 전체의 이유",
    answer: answer + "\n별도 탐구 제안 — 시점 검증\n## 도입\n다른 도입",
  };
  const { first, order } = feedbackProgress(turn.answer);
  assert.deepEqual(order, [1, 0, 2]);
  const priority = splitFromTurn(turn, first);
  assert.equal(priority.question, "먼저 근거 확인");
  assert.equal(priority.reason, "시점 검증");
  const saved = JSON.parse(
    JSON.stringify({ ...priority, question: "새 질문" }),
  );
  const reopened = { ...turn, feedbackDone: [first] };
  assert.equal(
    originAnswer(saved, [reopened]),
    "먼저 근거 확인\n\n> 기준 시점\n설명\n별도 탐구 제안 — 시점 검증",
  );
  const zero = splitFromTurn(turn, 0);
  assert.equal(zero.question, "도입");
  assert.equal(zero.reason, undefined);
  assert.equal(originAnswer(zero, [turn]), "도입\n\n> 첫 번째 문장\n설명");
  assert.equal(
    originAnswer(splitFromTurn(turn, 2), [turn]),
    "도입\n\n다른 도입",
  );
  assert.equal(originAnswer(saved, []), undefined);
  assert.equal(
    originAnswer(saved, [{ ...turn, answer: "짧은 의견" }]),
    undefined,
  );
  assert.equal(originAnswer({ ...saved, feedbackPart: 4 }, [turn]), undefined);
  assert.equal(chatHistory([turn])[0].answer, turn.answer);
});

test("existing notes, plain feedback and ordinary replies retain the full answer", () => {
  assert.equal(originAnswer({ turn: base.id }, [base]), answer);
  const plain = { ...base, answer: "짧은 의견" };
  assert.equal(feedbackParts(plain.answer).hasHeadings, false);
  assert.equal(splitFromTurn(plain).question, plain.question);
  const chat = {
    id: "chat",
    question: "질문",
    answer: "답변\n별도 탐구 제안 — 이유",
  };
  const split = splitFromTurn(chat);
  assert.equal(split.reason, "이유");
  assert.equal(originAnswer(split, [chat]), chat.answer);
});

test("links unique quotes in the reviewed snapshot and preserves section IDs on reload", () => {
  const linked = linkFeedback(base, [draft]);
  assert.deepEqual(
    feedbackPins(linked, body).map((p) => [p.at, p.part]),
    [
      [0, 0],
      [body.indexOf("기준 시점"), 1],
    ],
  );
  const restored = JSON.parse(JSON.stringify({ ...linked, feedbackDone: [1] }));
  assert.deepEqual(
    feedbackPins(restored, body).map((p) => p.part),
    [0],
  );
  assert.equal(feedbackPins(linked, body + "!").length, 0);
});

test("draft and reply counts distinguish no feedback, pending requests and completed reviews", () => {
  const other = [
    { id: "chat", question: "일반 질문", answer: "일반 답변" },
    { ...base, id: "pending", answer: undefined },
    { ...base, id: "error", answer: undefined, error: "중단" },
  ];
  assert.equal(draftFeedbackRemaining(other), undefined);
  const next = { ...base, id: "two", thread: "other", answer: "한 가지 제안" };
  assert.deepEqual(feedbackProgress(answer).remaining, [1, 0]);
  assert.equal(draftFeedbackRemaining([...other, base, next]), 3);
  const partial = { ...base, feedbackDone: [1, 1, 7] };
  assert.deepEqual(
    feedbackProgress(answer, partial.feedbackDone).remaining,
    [0],
  );
  assert.equal(draftFeedbackRemaining([partial, next]), 2);
  const done = [
    { ...base, feedbackDone: [0, 1] },
    { ...next, feedbackDone: [0] },
  ];
  assert.equal(draftFeedbackRemaining(JSON.parse(JSON.stringify(done))), 0);
  assert.equal(draftFeedbackRemaining([done[0], next]), 1);
});

test("count each review item once regardless of the number of live links", () => {
  const linked = linkFeedback(
    {
      ...base,
      answer:
        "## 문단 배치\n> 첫 번째 문장\n> 마지막 문단\n두 문장을 비교하세요.",
    },
    [draft],
  );
  assert.equal(feedbackPins(linked, body).length, 2);
  assert.equal(draftFeedbackRemaining([linked]), 1);
  const [empty, detached] = edit(body, linked, { from: 0, to: body.length });
  assert.equal(feedbackPins(detached, empty).length, 0);
  const unlinked = linkFeedback(
    { ...base, id: "unlinked", answer: "## 전체 구성\n목차를 살펴보세요." },
    [draft],
  );
  assert.equal(draftFeedbackRemaining([detached, unlinked]), 2);
  assert.equal(
    draftFeedbackRemaining([{ ...detached, feedbackDone: [0] }, unlinked]),
    1,
  );
});

test("new feedback keeps unresolved items from previous replies and threads", () => {
  const old = linkFeedback(base, [draft]);
  const pending = { ...base, id: "pending", answer: undefined };
  const failed = { ...pending, id: "failed", error: "중단" };
  const newer = linkFeedback(
    {
      ...base,
      id: "new",
      thread: "other",
      answer:
        "## 근거\n> 기준 시점\n근거를 적어 주세요.\n## 예시\n> 기준 시점\n예시를 추가하세요.",
    },
    [draft],
  );
  const choices = (...turns) =>
    groupFeedbackPins(body, turns).map((group) =>
      group.choices.map(({ turn, part }) => [turn.id, part]),
    );
  assert.deepEqual(choices(old, pending, failed), [[["one", 0]], [["one", 1]]]);
  assert.deepEqual(choices(old, newer), [
    [["one", 0]],
    [
      ["new", 0],
      ["new", 1],
      ["one", 1],
    ],
  ]);
  const checked = { ...newer, feedbackDone: [0, 1] };
  assert.deepEqual(choices(old, checked), choices(old));
  assert.deepEqual(choices({ ...old, feedbackDone: [0, 1] }, checked), []);
  assert.deepEqual(choices(old, { ...checked, feedbackDone: [0] })[1], [
    ["new", 1],
    ["one", 1],
  ]);
});

test("the same revised range shares one pin after reload, while different lines stay separate", () => {
  const [changed, old] = edit(body, linkFeedback(base, [draft]), {
    from: 0,
    to: "첫 번째 문장".length,
    insert: "새로운 도입",
  });
  const newer = linkFeedback(
    {
      ...base,
      id: "two",
      feedbackVersion: 2,
      answer: "## 시작\n> 새로운 도입\n첫 문장을 구체화하세요.",
    },
    [draft, { ...draft, body: changed }],
  );
  const restored = JSON.parse(JSON.stringify([old, newer]));
  const [first, second] = groupFeedbackPins(changed, restored);
  assert.equal(first.choices.length, 2);
  assert.equal(first.text, "새로운 도입");
  assert.equal(second.choices.length, 1);
  assert.equal(groupFeedbackPins(changed + "!", restored).length, 0);

  const repeated = "같은 문장\n같은 문장";
  const pins = groupFeedbackPins(repeated, [
    {
      ...base,
      feedbackLinks: [
        { part: 0, source: passage(repeated, 0, 5) },
        { part: 0, source: passage(repeated, 0, 5) },
        { part: 1, source: passage(repeated, 6, 11) },
        { part: 1, source: passage(repeated, 0, 3) },
      ],
    },
  ]);
  assert.deepEqual(
    pins.map((p) => [p.at, p.text, p.choices.length]),
    [
      [0, "같은 문장", 2],
      [6, "같은 문장", 1],
    ],
  );
});

test("a numbered heading has one button for different quote boundaries and keeps both targets", () => {
  const title = "AI의 등장은 이 문제를 어떻게 변화시켰을까?";
  const heading = "4. " + title;
  const text = "앞 문단\n" + heading + "\n다음 문단";
  const review = (id, quote) =>
    linkFeedback(
      { ...base, id, answer: "## 제목 검토\n> " + quote + "\n설명" },
      [{ body: text }],
    );
  const full = review("full", heading);
  const inner = review("inner", title.slice(0, -1));
  const grouped = groupFeedbackPins(text, [full, inner]);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].text, heading);
  assert.deepEqual(
    grouped[0].choices.map((p) => [p.turn.id, p.at, p.text]),
    [
      ["inner", text.indexOf(title), title.slice(0, -1)],
      ["full", text.indexOf(heading), heading],
    ],
  );
  assert.equal(
    groupFeedbackPins(text, [{ ...full, feedbackDone: [0] }, inner])[0].choices
      .length,
    1,
  );
  const tr = EditorState.create({ doc: text }).update({
    changes: { from: text.indexOf(title), insert: "\n" },
  });
  const study = trackPassages({ ...initialStudy, chat: [full, inner] }, tr);
  assert.equal(groupFeedbackPins(tr.newDoc.toString(), study.chat).length, 2);
});

test("edits while waiting keep valid links, including an earlier inserted copy", () => {
  const pending = {
    ...base,
    answer: undefined,
    feedbackLines: pendingLines(body),
  };
  const [changed, tracked] = edit(body, pending, {
    from: 0,
    insert: "기준 시점\n",
  });
  const linked = linkFeedback({ ...tracked, answer }, [draft]);
  assert.equal(linked.feedbackLines, undefined);
  assert.equal(
    locate(changed, linked.feedbackLinks[1].source),
    changed.lastIndexOf("기준 시점"),
  );
  const [deleted, next] = edit(changed, linked, {
    from: changed.lastIndexOf("기준 시점"),
    to: changed.lastIndexOf("기준 시점") + 5,
  });
  assert.equal(locate(deleted, next.feedbackLinks[1].source), -1);
  assert.equal(next.feedbackLinks[1].source.anchor, null);
  const pins = feedbackPins(next, deleted);
  assert.equal(pins.length, 2);
  assert.equal(pins[1].at, deleted.indexOf("통계의"));
});

test("edits preserve the reviewed quote and follow the revised text across reload and check toggles", () => {
  const start = body.indexOf("기준 시점");
  const [changed, turn] = edit(body, linkFeedback(base, [draft]), {
    from: start + 3,
    to: start + 5,
    insert: "날짜",
  });
  assert.equal(turn.feedbackLinks[1].source.text, "기준 시점");
  assert.equal(turn.feedbackDone, undefined);
  assert.equal(feedbackPins(turn, changed)[1].text, "기준 날짜");
  const checked = { ...turn, feedbackDone: [1] };
  const [written, next] = edit(changed, checked, {
    from: changed.indexOf("통계의"),
    to: start + 5,
    insert: "집계한 기간을 명시한다.",
  });
  const restored = JSON.parse(JSON.stringify(next));
  assert.equal(feedbackPins(restored, written).length, 1);
  restored.feedbackDone = [];
  const pin = feedbackPins(restored, written)[1];
  assert.equal(pin.at, written.indexOf("집계한"));
  assert.equal(pin.text, "집계한 기간을 명시한다.");
  assert.equal(feedbackPins(restored, written + "!").length, 0);
  assert.equal(restored.answer, answer);
});

test("removing a paragraph drops only its pin and does not pick a surviving copy", () => {
  const [changed, turn] = edit(body, linkFeedback(base, [draft]), {
    from: 0,
    to: "첫 번째 문장".length,
    insert: "수정한 문장",
  });
  const [copied, copy] = edit(changed, turn, {
    from: 0,
    insert: "수정한 문장\n\n",
  });
  assert.equal(
    feedbackPins(copy, copied)[0].at,
    copied.lastIndexOf("수정한 문장"),
  );
  const [removed, next] = edit(copied, copy, {
    from: copied.lastIndexOf("수정한 문장"),
    to: copied.indexOf("통계의"),
  });
  assert.deepEqual(
    feedbackPins(next, removed).map((p) => p.part),
    [1],
  );
  assert.equal(next.feedbackLinks[0].source.text, "첫 번째 문장");
  assert.equal(next.feedbackDone, undefined);
  assert.equal(next.answer, answer);
  const [empty, cleared] = edit(body, linkFeedback(base, [draft]), {
    from: 0,
    to: "첫 번째 문장".length,
  });
  assert.deepEqual(
    feedbackPins(cleared, empty).map((p) => p.part),
    [1],
  );
});

test("typing over a cleared line keeps the pin, removing the line breaks the link", () => {
  const linked = linkFeedback(base, [draft]);
  const [blank, cleared] = edit(body, linked, {
    from: 0,
    to: "첫 번째 문장".length,
  });
  const [first, started] = edit(
    blank,
    cleared,
    { from: 0, insert: "새" },
    "input.type.compose",
  );
  const [written, next] = edit(
    first,
    started,
    { from: 1, insert: " 문장" },
    "input.type",
  );
  assert.equal(feedbackPins(next, written)[0].text, "새 문장");
  const [shorter, removed] = edit(
    blank,
    cleared,
    { from: 0, to: 1 },
    "delete.forward",
  );
  const [other, inserted] = edit(
    shorter,
    removed,
    { from: 0, insert: "다른 문장" },
    "input.type",
  );
  assert.deepEqual(
    feedbackPins(inserted, other).map((p) => p.part),
    [1],
  );
});

test("rewriting and moving a block keep pins through undo and redo", () => {
  let state = EditorState.create({
    doc: body,
    extensions: [history(), undoBlockMoves],
  });
  let study = { ...initialStudy, chat: [linkFeedback(base, [draft])] };
  function dispatch(tr) {
    study = trackPassages(study, tr);
    state = tr.state;
  }
  function check(text, at) {
    const pin = feedbackPins(study.chat[0], state.doc.toString())[0];
    assert.equal(pin.at, at);
    assert.equal(pin.text, text);
  }
  const rewrite = "바뀐 문장";
  dispatch(
    state.update({
      changes: { from: 0, to: "첫 번째 문장".length, insert: rewrite },
    }),
  );
  check(rewrite, 0);
  dispatch(
    state.update({
      ...moveBlock(state.doc, documentBlocks(state.doc), 0, 2, 0),
      annotations: isolateHistory.of("full"),
    }),
  );
  check(rewrite, state.doc.length - rewrite.length);
  assert(undo({ state, dispatch }));
  check(rewrite, 0);
  assert(undo({ state, dispatch }));
  check("첫 번째 문장", 0);
  assert(redo({ state, dispatch }));
  check(rewrite, 0);
});

test("a reply arriving after a rewrite keeps the old quote and the new paragraph", () => {
  const [changed, tracked] = edit(
    body,
    { ...base, feedbackLines: pendingLines(body) },
    {
      from: 0,
      to: "첫 번째 문장".length,
      insert: "새로운 도입 문단",
    },
  );
  const linked = linkFeedback(tracked, [draft]);
  assert.equal(feedbackPins(linked, changed)[0].text, "새로운 도입 문단");
  assert.equal(linked.feedbackLinks[0].source.text, "첫 번째 문장");
});

test("refuses ambiguous and invented quotes, never hunts for a similar passage", () => {
  const linked = linkFeedback(
    { ...base, answer: "## 판단\n> 기준 시점\n> 없는 구절" },
    [{ body: body + "기준 시점" }],
  );
  assert.deepEqual(linked.feedbackLinks, []);
  const [changed, tracked] = edit(
    body,
    { ...base, feedbackLines: pendingLines(body) },
    { from: 0, to: body.length, insert: "기준 시점" },
  );
  assert.equal(feedbackPins(linkFeedback(tracked, [draft]), changed).length, 0);
});

test("legacy inline quotes take precedence over an unrelated table label", () => {
  const text = body + "\nOverall TPS\t설명";
  const linked = linkFeedback(
    {
      ...base,
      answer: "## 관련 수치\n“기준 시점”과 Overall TPS\n## 처리량\nOverall TPS",
    },
    [{ body: text }],
  );
  assert.deepEqual(
    feedbackPins(linked, text).map((p) => p.text),
    ["기준 시점", "Overall TPS"],
  );
});

test("TeX delimiters render as Markdown math without touching code", () => {
  const code = "`\\(x\\)`\n```tex\n\\[x\\]\n```";
  assert.equal(mathDelimiters(code), code);
  assert.equal(mathDelimiters("값 \\( x \\)"), "값 $x$");
  assert.equal(
    mathDelimiters("\\[\n\\frac{시간}{토큰}\n\\]").trim(),
    "$$\n\\frac{시간}{토큰}\n$$",
  );
});
