import { test } from "node:test";
import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import {
  documentBlocks,
  applyBlock,
  moveBlock,
  blockIndex,
} from "../src/blocks.ts";
import { draftText, parseDraft, publication } from "../src/model.ts";

function change(text, at, kind, slash = false) {
  const state = EditorState.create({ doc: text });
  return state.update(applyBlock(state.doc, at, kind, slash)).state;
}
function move(text, at, step) {
  const state = EditorState.create({ doc: text });
  const blocks = documentBlocks(state.doc);
  const source = blockIndex(blocks, at);
  const tx = moveBlock(state.doc, blocks, source, source + step, at);
  return tx && state.update(tx).state;
}
test("the chosen line keeps its text when switching between heading, task and text", () => {
  const h = change("앞\n원문\n뒤", 2, "h2");
  assert.equal(h.doc.toString(), "앞\n## 원문\n뒤");
  const task = change(h.doc.toString(), 2, "task");
  assert.equal(task.doc.toString(), "앞\n- [ ] 원문\n\n뒤");
  assert.equal(
    change(task.doc.toString(), 2, "text").doc.toString(),
    "앞\n원문\n\n뒤",
  );
  assert.equal(change("  /", 2, "h4", true).doc.toString(), "  #### ");
  assert.equal(change("내용", 0, "image").selection.main.head, 2);
});
test("block changes preserve literal hashes above the slash menu limit", () => {
  for (const text of ["##### 본문", "###### 본문"]) {
    const { doc } = EditorState.create({ doc: text });
    assert.equal(documentBlocks(doc)[0].kind, "Paragraph");
    assert.equal(change(text, 0, "text").doc.toString(), text);
    assert.equal(change(text, 0, "bullet").doc.toString(), "- " + text);
  }
});
test("unfinished markers keep their own block handles", () => {
  for (const [text, kinds] of [
    ["본문\n-", ["Paragraph", "Paragraph"]],
    ["본문\n- ", ["Paragraph", "BulletList"]],
    ["- 본문\n-", ["BulletList", "Paragraph"]],
    ["본문\n##", ["Paragraph", "Paragraph"]],
  ]) {
    const { doc } = EditorState.create({ doc: text });
    assert.deepEqual(
      documentBlocks(doc).map((block) => block.kind),
      kinds,
    );
  }
});
test("logical lines can cross blank gaps without losing text or caret position", () => {
  const doc = "가나다\n\n나\n\n다";
  const moved = move(doc, 1, 2);
  assert.equal(moved.doc.toString(), "나\n\n다\n\n가나다");
  assert.equal(moved.selection.main.head, 7);
  assert.equal(move(moved.doc.toString(), 7, -2).doc.toString(), doc);
  assert.equal(move(doc, 0, -1), undefined);
});
test("code, tables and indented children stay together, even after moving again", () => {
  const code = "~~~ts\nconst x = 1;\n\n~~~";
  const moved = move("앞\n" + code + "\n뒤", 7, 1);
  assert.equal(moved.doc.toString(), "앞\n뒤\n" + code);
  const table = "| 열 | 값 |\n| --- | --- |\n| 1 | 2 |";
  const first = move("앞\n" + table, 6, -1);
  assert.equal(first.doc.toString(), table + "\n\n앞");
  assert.equal(
    move(first.doc.toString(), 0, 1).doc.toString(),
    "앞\n\n" + table,
  );
  assert.equal(
    move("- 부모\n  - 자식\n- 다음", 7, 1).doc.toString(),
    "- 다음\n- 부모\n  - 자식",
  );
  assert.equal(change(code, 7, "h1").doc.toString(), code + "\n\n# ");
  assert.equal(
    change("원래 글", 0, "table")
      .doc.toString()
      .startsWith("원래 글\n\n| 항목"),
    true,
  );
});
test("draft dates persist through edits, stay private and are unknown for older drafts", () => {
  const d = { id: "n", title: "글", refs: [], time: 200, body: "문장" };
  const reopen = (d) => parseDraft({ name: "n.md", text: draftText(d) });
  assert.equal(reopen(d).created, undefined);
  const edited = reopen({ ...reopen({ ...d, created: 100 }), time: 300 });
  assert.equal(edited.created, 100);
  assert.equal(edited.time, 300);
  assert.deepEqual(publication(edited), publication(d));
});
