import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canRecord,
  snapshot,
  changes,
  reviewRequest,
} from "../src/versions.ts";
import {
  citationPosition,
  initialStudy,
  revisitTitle,
  revisitTurns,
  threadOptions,
} from "../src/study.ts";
import { draftText, publication, empty, loadJournal } from "../src/model.ts";

const draft = {
  id: "note",
  title: "학습",
  body: "첫 설명\n\n두 번째 문장",
  time: 1,
  refs: [],
};

test("private versions round trip without changing the draft or public post", () => {
  const prior = snapshot(draft, "  비공개 판단  ");
  const current = { ...draft, body: "고친 설명" };
  assert.equal(canRecord(draft, prior), false);
  assert.equal(canRecord({ ...draft, body: "  " }), false);
  assert.equal(canRecord(current, prior), true);
  assert.equal(canRecord({ ...draft, title: "변경" }, prior), true);
  const journal = loadJournal(
    JSON.stringify({
      ...empty(),
      studies: { note: { ...initialStudy, versions: [prior] } },
    }),
  );
  assert.equal(journal.studies.note.versions[0].body, draft.body);
  assert.equal(prior.reason, "비공개 판단");
  for (const text of [
    draftText(current),
    JSON.stringify(publication(current)),
  ]) {
    assert.doesNotMatch(text, /비공개 판단|첫 설명|versions/);
  }
  assert.equal(loadJournal(JSON.stringify(empty())).studies, undefined);
});

test("the review quotes only the selected saved text and finds the passage after a move", () => {
  const saved = snapshot(draft, "비공개");
  const { citation, question, fits } = reviewRequest(saved, 1, 0, 4);
  assert(fits);
  assert.match(question, /첫 설명/);
  assert.doesNotMatch(question, /비공개|두 번째|학습/);
  assert.equal(citationPosition("이동\n" + draft.body, citation), 3);
  assert.equal(citationPosition("이제 다른 문장", citation), -1);
  assert.equal(citationPosition("첫 설명 첫 설명", citation), -1);
  assert.equal(reviewRequest(saved, 1, 4, 6), undefined);
  assert.equal(
    reviewRequest({ ...saved, body: "글".repeat(4000) }, 1, 0, 4000).fits,
    false,
  );
});

test("only explicit bookmarks appear on home and review bookmarks show the actual question", () => {
  const turn = {
    id: "a",
    thread: "x",
    question: "> 문장\n\n검토",
    answer: "어떤 조건인가요?",
    reviewVersion: 1,
  };
  assert.deepEqual(revisitTurns({ ...initialStudy, chat: [turn] }), []);
  const study = {
    ...initialStudy,
    chat: [
      { ...turn, revisit: true },
      {
        id: "b",
        revisit: true,
        question: "> 인용\n\n일반 질문",
        answer: "답변",
      },
    ],
  };
  assert.deepEqual(revisitTurns(study).map(revisitTitle), [
    "일반 질문",
    "어떤 조건인가요?",
  ]);
  assert.equal(new Map(threadOptions(study)).get("x"), "v1 · 어떤 조건인가요?");
  assert.equal(study.chat[0].id, "a");
});

test("comparison separates changed lines and preserves repeated paragraphs and blank lines", () => {
  assert.deepEqual(changes("a\nb\na\nd", "a\nc\na\ne"), [
    { removed: ["b"], added: ["c"] },
    { removed: ["d"], added: ["e"] },
  ]);
  assert.deepEqual(changes("a\nb", "a\n\nb"), [{ removed: [], added: [""] }]);
  assert.deepEqual(changes("a\nb", "a"), [{ removed: ["b"], added: [] }]);
  assert.deepEqual(changes("a", "a"), []);
  const large = changes("a\n".repeat(800), "b\n".repeat(800));
  assert.equal(large[0].added.length, 800);
  assert.equal(large[0].removed.length, 800);
});
