import { test } from "node:test";
import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import {
  feedbackParts,
  feedbackPins,
  linkFeedback,
  pendingLines,
} from "../src/feedback.ts";
import { mathDelimiters } from "../src/math.ts";
import { trackPassages } from "../src/passageTracking.ts";
import {
  chatHistory,
  locate,
  initialStudy,
  questionFlow,
} from "../src/study.ts";

const body = "첫 번째 문장\n\n통계의 기준 시점\n\n마지막 문단";
const answer =
  "요약\n## 1. 도입\n> 첫 번째 문장\n설명\n## 2. 먼저 근거 확인\n> 기준 시점\n설명";
const draft = { body, title: "초안" };
const base = { id: "one", feedbackVersion: 1, question: "피드백", answer };
const edit = (text, turn, changes) => {
  const tr = EditorState.create({ doc: text }).update({ changes });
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
  assert.equal(feedbackPins(next, deleted).length, 1);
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
