import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EditorState } from "@codemirror/state";
import { history, undo, redo } from "@codemirror/commands";
import { documentBlocks, moveBlock } from "../src/blocks.ts";
import {
  SaveQueue,
  draftText,
  empty,
  loadJournal,
  parseDraft,
} from "../src/model.ts";
import { trackPassages, undoBlockMoves } from "../src/passageTracking.ts";
import {
  addQuestion,
  citationPosition,
  citePassage,
  initialStudy,
  locate,
  passage,
  questionFlow,
  quotedMessage,
} from "../src/study.ts";

const text = "결제 완료";
function note(body = text, start = 0) {
  const source = passage(body, start, start + text.length);
  const citations = [citePassage(body, source)];
  const pending = { source, text: "메모", reason: "이유" };
  const study = addQuestion({ ...initialStudy, pending }, "memo", 1);
  return {
    body,
    study: {
      ...study,
      pending: { ...pending, parent: "memo" },
      chat: [
        {
          id: "q",
          question: quotedMessage(text, "질문"),
          answer: "답변",
          citations,
        },
      ],
      quote: text,
      citations,
      threadDrafts: { other: { quote: text, citations } },
    },
  };
}
function edit({ body, study }, changes) {
  const tr = EditorState.create({ doc: body }).update({ changes });
  return { body: tr.newDoc.toString(), study: trackPassages(study, tr) };
}
function check({ body, study }, at) {
  for (const q of [study.pending, ...study.questions]) {
    assert.equal(q.source.text, text);
    assert.equal(locate(body, q.source), at);
  }
  for (const item of [study, study.threadDrafts.other, study.chat[0]]) {
    assert.equal(item.citations[0].text, text);
    assert.equal(citationPosition(body, item.citations[0]), at);
  }
  const [group] = questionFlow(body, study.chat);
  assert.equal(group.at, at);
  assert.equal(group.items[0].prompt, "질문");
  assert.equal(group.items[0].turn.answer, "답변");
}

async function reopen({ body, study }, dir) {
  const queue = new SaveQueue(
    [],
    async (name, data) => {
      await writeFile(join(dir, name), data);
      return "saved";
    },
    () => {},
  );
  queue.put("note.md", draftText({ body, title: "제목", refs: [], time: 1 }));
  queue.put(
    "studio.json",
    JSON.stringify({ ...empty(), studies: { note: study } }),
  );
  assert.equal(await queue.flush(), true);
  const raw = await readFile(join(dir, "note.md"), "utf8");
  assert.doesNotMatch(raw, /anchor|메모|질문|답변/);
  const draft = parseDraft({ name: "note.md", text: raw });
  const journal = loadJournal(await readFile(join(dir, "studio.json"), "utf8"));
  return { body: draft.body, study: journal.studies.note };
}

for (const front of [true, false]) {
  for (const original of [true, false]) {
    test(
      "copy " +
        (front ? "before" : "after") +
        ", edit " +
        (original ? "original" : "copy") +
        " and reopen",
      async (t) => {
        const dir = await mkdtemp(join(tmpdir(), "studio-passage-"));
        t.after(() => rm(dir, { recursive: true, force: true }));
        const dup = edit(
          note(),
          front
            ? { from: 0, insert: text + "\n" }
            : { from: 5, insert: "\n" + text },
        );
        const start = front ? 6 : 0;
        check(dup, start);
        const saved = await reopen(dup, dir);
        check(saved, start);
        const at = original ? start : 6 - start;
        const changed = edit(saved, {
          from: at + 3,
          to: at + 5,
          insert: "취소",
        });
        assert.equal(
          changed.body,
          at ? "결제 완료\n결제 취소" : "결제 취소\n결제 완료",
        );
        const expected = original ? -1 : start;
        check(changed, expected);
        const opened = await reopen(changed, dir);
        check(opened, expected);
        check(
          edit(opened, { from: at + 3, to: at + 5, insert: "완료" }),
          expected,
        );
        check(saved, start);
      },
    );
  }
}

test("a different order cannot inherit the question, even after deletion or a stale save", () => {
  const initial = note("주문 상태: 결제 완료", 7);
  const both = edit(initial, {
    from: initial.body.length,
    insert: "\n다른 주문 상태: 결제 완료",
  });
  check(both, 7);
  check(edit(both, { from: 10, to: 12, insert: "취소" }), -1);
  check(edit(both, { from: 0, to: initial.body.length + 1 }), -1);
  check({ ...initial, body: "주문 상태: 결제 완료\n주문 상태: 결제 취소" }, -1);
  const deleted = edit(note(), { from: 0, to: 5 });
  check(edit(deleted, { from: 0, insert: text }), -1);
});

test("exclude boundary inserts and follow the selected occurrence in UTF-16", () => {
  const initial = note(text + "\n" + text, 6);
  const result = edit(initial, [
    { from: 6, insert: "🔍 " },
    { from: 11, insert: "!" },
  ]);
  check(result, 9);
  check(edit(result, { from: 0, to: 6 }), 3);
  check(edit(result, { from: 10, insert: "수정" }), -1);
});

test("explicit block moves, undo and redo retain the selected duplicate", () => {
  const initial = note(text + "\n다른 줄\n" + text);
  let state = EditorState.create({
    doc: initial.body,
    extensions: [history(), undoBlockMoves],
  });
  let study = initial.study;
  function dispatch(tr) {
    study = trackPassages(study, tr);
    state = tr.state;
  }
  dispatch(
    state.update(moveBlock(state.doc, documentBlocks(state.doc), 0, 2, 0)),
  );
  const current = () => ({ body: state.doc.toString(), study });
  check(current(), state.doc.length - 5);
  assert(undo({ state, dispatch }));
  check(current(), 0);
  assert(redo({ state, dispatch }));
  check(current(), state.doc.length - 5);
});

test("legacy quotes need matching saved context and must not search for the sole survivor", () => {
  const source = { text, start: 0, ambiguous: false };
  const c = { source, text, before: "", after: "" };
  assert.equal(locate(text, source), -1);
  assert.equal(citationPosition(text, c), 0);
  assert.equal(citationPosition(text + "\n결제 취소", c), -1);
  assert.equal(citationPosition("결제 취소\n" + text, c), -1);
  assert.equal(citationPosition(text, { ...c, sourceTurn: "answer" }), -1);
  const [legacy] = questionFlow(text, [
    { id: "v05", question: quotedMessage(text, "질문") },
  ]);
  assert.equal(legacy.at, -1);
  assert.equal(legacy.text, text);
  const study = { ...initialStudy, citations: [c] };
  const moved = edit({ body: text, study }, { from: 0, insert: "새 줄\n" });
  assert.equal(citationPosition(moved.body, moved.study.citations[0]), 4);
});
