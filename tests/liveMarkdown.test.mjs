import test from "node:test";
import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { changeListLevel, orderedLabel } from "../src/listEditing.ts";
import {
  activeFormat,
  liveMarkdown,
  renderMarkdown,
  toggleInline,
} from "../src/liveMarkdown.ts";

function editor(doc, anchor = doc.length, head = anchor) {
  return EditorState.create({
    doc,
    selection: { anchor, head },
    extensions: liveMarkdown,
  });
}
function hidden(state) {
  const parts = [];
  renderMarkdown(state).hidden.between(
    0,
    state.doc.length,
    (from, to, decoration) => {
      parts.push([state.sliceDoc(from, to), decoration.spec.widget?.label]);
    },
  );
  return parts;
}
function blockSpacing(text) {
  const state = editor(text);
  const rows = {};
  renderMarkdown(state).drawing.between(
    0,
    state.doc.length,
    (from, _, decoration) => {
      if (decoration.spec.class === "mdSpaced")
        rows[state.doc.lineAt(from).number] = decoration.spec.attributes.style;
    },
  );
  assert.equal(state.doc.toString(), text);
  return rows;
}
test("heading spacing follows document boundaries and preserves manual blank lines", () => {
  assert.deepEqual(
    blockSpacing("# 첫 줄\n내용\n## 두 번째\n본문\n\n### 세 번째\n\n#### 끝"),
    {
      1: "--block-after:var(--h1-after)",
      3: "--block-before:var(--h2-before);--block-after:var(--h2-after)",
    },
  );
  assert.deepEqual(blockSpacing("앞 문단\n# 제목\n## 소제목"), {
    2: "--block-before:var(--h1-before)",
    3: "--block-before:max(var(--h1-after),var(--h2-before))",
  });
});
test("list rows and multiline quotes have one gap per boundary", () => {
  assert.deepEqual(
    blockSpacing("#### 제목\n- 하나\n- 둘\n> 인용\n> 계속\n\n끝"),
    {
      1: "--block-after:var(--h4-after)",
      3: "--block-before:var(--list-gap)",
      4: "--block-before:var(--quote-gap)",
    },
  );
});
test("headings and list markers render without changing original Markdown", () => {
  const doc = "## 제목\n- a\n- a\n1. a\n1. b\n- [x] 확인";
  const state = editor(doc);
  assert.deepEqual(hidden(state), [
    ["## ", undefined],
    ["- ", "•"],
    ["- ", "•"],
    ["1. ", "1."],
    ["1. ", "2."],
    ["- [x] ", "x"],
  ]);
  assert.equal(state.doc.toString(), doc);
});
test("reopened notes use measured lines for inline markers and keep multiline links atomic", () => {
  const state = editor(
    "# 제목\n- A\n\n> 인용\n\n[링크](\nhttps://example.com)",
  );
  const view = { state };
  const fixed = [],
    dynamic = [],
    atomic = [];
  function collect(set, target) {
    set.between(0, state.doc.length, (from, to, deco) => {
      if (deco.point && from < to) target.push(state.sliceDoc(from, to));
    });
  }
  for (const source of state.facet(EditorView.decorations)) {
    if (typeof source === "function") collect(source(view), dynamic);
    else collect(source, fixed);
  }
  for (const source of state.facet(EditorView.atomicRanges))
    collect(source(view), atomic);
  assert.deepEqual(dynamic, ["# ", "- ", "> ", "["]);
  assert.deepEqual(fixed, ["](\nhttps://example.com)"]);
  assert.deepEqual(atomic.sort(), [...dynamic, ...fixed].sort());
});
function typeAtEnd(state, text, userEvent = "input.type") {
  const from = state.doc.length;
  return state.update({
    changes: { from, insert: text },
    selection: { anchor: from + text.length },
    userEvent,
  }).state;
}
test("a period stays plain until the user types a space", () => {
  for (const prefix of ["", "문장\n"]) {
    const first = typeAtEnd(editor(prefix + "1"), ".");
    assert.deepEqual(hidden(first), []);
    const spaced = typeAtEnd(first, " ");
    assert.deepEqual(hidden(spaced), [["1. ", "1."]]);
    const item = typeAtEnd(spaced, "내용");
    assert.equal(item.doc.toString(), prefix + "1. 내용");
    assert.deepEqual(hidden(item), [["1. ", "1."]]);
  }
});
test("bullets, headings and quotes wait for a space even below a paragraph", () => {
  for (const prefix of ["", "문장\n"]) {
    for (const [marker, label] of [
      ["-", "•"],
      ["+", "•"],
      ["*", "•"],
      ["1)", "1."],
      [">"],
      ["#"],
      ["##"],
      ["###"],
      ["####"],
    ]) {
      const plain = typeAtEnd(editor(prefix), marker);
      assert.deepEqual(hidden(plain), [], prefix + marker);
      assert.deepEqual(hidden(typeAtEnd(plain, "한글")), [], marker);
      const spaced = typeAtEnd(plain, " ");
      assert.deepEqual(hidden(spaced), [[marker + " ", label]], marker);
      const item = typeAtEnd(spaced, "본문");
      assert.deepEqual(hidden(item), [[marker + " ", label]], marker);
      assert.equal(item.doc.toString(), prefix + marker + " 본문");
    }
  }
});
test("hashes beyond H4 stay visible after space, text input and paste", () => {
  for (const hashes of ["#####", "######", "#######"]) {
    const spaced = typeAtEnd(editor(hashes), " ");
    assert.deepEqual(hidden(spaced), []);
    assert.deepEqual(hidden(typeAtEnd(spaced, "본문")), []);
    const paste = typeAtEnd(
      editor(""),
      "앞\n" + hashes + " **본문**\n#### 제목",
      "input.paste",
    );
    assert.deepEqual(
      hidden(paste).map(([s]) => s),
      ["**", "**", "#### "],
    );
  }
});
test("a second marker stays editable until separated from its content", () => {
  for (const [marker, label] of [["-", "•"], [">"], ["##"]]) {
    const state = editor(marker + " 본문\n" + marker);
    const first = [marker + " ", label];
    assert.deepEqual(hidden(state), [first]);
    assert.deepEqual(hidden(typeAtEnd(state, " ")), [first, first]);
  }
});
test("English, Korean composition and paste never add an implicit space", () => {
  for (const [text, event] of [
    ["a", "input.type"],
    ["한", "input.type.compose.start"],
    ["내용", "input.paste"],
  ]) {
    const state = typeAtEnd(editor("1."), text, event);
    assert.equal(state.doc.toString(), "1." + text);
    assert.equal(state.selection.main.head, state.doc.length);
    assert.deepEqual(hidden(state), []);
  }
});
test("subsequent and multi-digit markers also wait for a space", () => {
  const next = editor("1. first\n2.");
  assert.deepEqual(hidden(next), [["1. ", "1."]]);
  assert.deepEqual(hidden(typeAtEnd(next, " ")), [
    ["1. ", "1."],
    ["2. ", "2."],
  ]);
  assert.deepEqual(hidden(editor("12.")), []);
  assert.deepEqual(hidden(editor("12. ")), [["12. ", "12."]]);
});
test("nested list bullets follow structural depth and return to the parent shape", () => {
  const doc = "- A\n  - B\n    - C\n      - D\n  - E\n- F";
  const state = editor(doc);
  assert.deepEqual(
    hidden(state).map(([, label]) => label),
    ["•", "◦", "▪", "•", "◦", "•"],
  );
  assert.deepEqual(
    hidden(editor("1. A\n   - B\n2. C")).map(([, label]) => label),
    ["1.", "◦", "2."],
  );
  assert.equal(state.doc.toString(), doc);
});
test("ordered items share space for the widest displayed number in each list", () => {
  const state = editor("98. a\n1. b\n1. c\n\n본문\n\n999. d\n1. e");
  const widths = [];
  renderMarkdown(state).drawing.between(
    0,
    state.doc.length,
    (_from, _to, decoration) => {
      if (decoration.spec.class?.includes("mdOrdered"))
        widths.push(decoration.spec.attributes.style);
    },
  );
  assert.deepEqual(
    hidden(state).map(([, label]) => label),
    ["98.", "99.", "100.", "999.", "1000."],
  );
  assert.equal(widths.length, 5);
  assert.equal(widths[0], widths[1]);
  assert.equal(widths[1], widths[2]);
  assert.equal(widths[3], widths[4]);
  assert.notEqual(widths[0], widths[3]);
});
function level(state, out = false) {
  return state.update(changeListLevel(state, out)).state;
}
function labels(state) {
  return hidden(state).map(([, label]) => label);
}
test("Tab and Shift+Tab create real Markdown levels and restore numbering", () => {
  const initial = editor("1. 첫째\n2. 둘째");
  const child = level(initial);
  assert.equal(child.doc.toString(), "1. 첫째\n   1. 둘째");
  assert.deepEqual(labels(child), ["1.", "a."]);
  const third = level(typeAtEnd(child, "\n   2. 셋째"));
  assert.deepEqual(labels(third), ["1.", "a.", "i."]);
  assert.deepEqual(labels(level(third, true)), ["1.", "a.", "b."]);
  assert.deepEqual(labels(level(level(third, true), true)), ["1.", "a.", "2."]);
  assert.equal(level(child, true).doc.toString(), initial.doc.toString());
  assert.equal(orderedLabel(27, 1), "aa.");
  assert.equal(orderedLabel(14, 2), "xiv.");
});
test("indentation accounts for the actual width of the parent marker", () => {
  for (const start of [1, 10, 100]) {
    const initial = editor(start + ". 위\n" + (start + 1) + ". ");
    const child = level(initial);
    assert.deepEqual(labels(child), [start + ".", "a."]);
    assert.equal(child.selection.main.head, child.doc.length);
    assert.equal(level(child, true).doc.toString(), initial.doc.toString());
  }
  assert.deepEqual(labels(level(editor("- 위\n1. 아래"))), ["•", "a."]);
  assert.deepEqual(labels(level(editor("- 위\n- 아래"))), ["•", "◦"]);
  assert.equal(level(editor("1. 첫 항목")).doc.toString(), "1. 첫 항목");
  assert.equal(changeListLevel(editor("본문"), false), undefined);
});
test("a moved item keeps its descendants when its marker changes length", () => {
  const doc = "9. 위\n10. 선택\n    1. 하위";
  const nested = level(editor(doc, doc.indexOf("선택")));
  assert.equal(nested.doc.toString(), "9. 위\n   1. 선택\n      1. 하위");
  assert.deepEqual(labels(nested), ["9.", "a.", "i."]);
  assert.equal(level(nested, true).doc.toString(), doc);
});
test("mixed list types align body text at the same structural depth", () => {
  const state = editor(
    "- 위\n  - 가\n  1. 나\n1. 둘\n   - 다\n   1. 라\n2. 셋",
  );
  const starts = [];
  renderMarkdown(state).drawing.between(
    0,
    state.doc.length,
    (_from, _to, decoration) => {
      if (decoration.spec.class?.includes("mdList"))
        starts.push(decoration.spec.attributes.style);
    },
  );
  assert.deepEqual(labels(state), ["•", "◦", "a.", "1.", "◦", "a.", "2."]);
  assert.deepEqual(starts, [
    starts[0],
    starts[1],
    starts[1],
    starts[0],
    starts[1],
    starts[1],
    starts[0],
  ]);
  assert.notEqual(starts[0], starts[1]);
});
test("leave decimal numbers, code, prose and pasted documents unchanged", () => {
  for (const [doc, text] of [
    ["1.", "5"],
    ["버전 1.", "a"],
    ["```\n1.", "a"],
    ["문장\n1.", "a"],
    ["1.", "\n"],
    ["", "1.a"],
  ])
    assert.equal(typeAtEnd(editor(doc), text).doc.toString(), doc + text);
  assert.equal(
    typeAtEnd(editor(""), "1.a\n2.b", "input.paste").doc.toString(),
    "1.a\n2.b",
  );
});
test("quote rules frame consecutive marked lines once, including blank and nested markers", () => {
  const state = editor("> 첫 줄\n> \n> > 마지막\n\n> 단독\n>입력 중");
  const quotes = [];
  renderMarkdown(state).drawing.between(
    0,
    state.doc.length,
    (from, _, deco) => {
      if (deco.spec.class?.includes("mdQuote"))
        quotes.push([state.doc.lineAt(from).number, deco.spec.class]);
    },
  );
  assert.deepEqual(quotes, [
    [1, "mdQuote mdQuoteFirst"],
    [2, "mdQuote"],
    [3, "mdQuote mdQuoteLast"],
    [5, "mdQuote mdQuoteFirst mdQuoteLast"],
  ]);
});
test("inline markup is hidden in prose and literal inside code fences", () => {
  const state = editor(
    "**본문** [출처](https://example.org)\n```md\n- **코드**\n```",
  );
  assert.deepEqual(
    hidden(state).map(([s]) => s),
    ["**", "**", "[", "](https://example.org)", "```", "```"],
  );
});
test("formatting the same selection twice restores text and selection", () => {
  for (const mark of ["**", "*", "~~", "`"]) {
    let state = editor("문장", 0, 2);
    state = state.update(toggleInline(state, mark)).state;
    assert.equal(state.doc.toString(), mark + "문장" + mark);
    assert.equal(activeFormat(state), mark);
    state = state.update(toggleInline(state, mark)).state;
    assert.equal(state.doc.toString(), "문장");
    assert.equal(state.selection.main.from, 0);
    assert.equal(state.selection.main.to, 2);
  }
});
test("format before typing waits for text, then ends after closing delimiter", () => {
  let state = editor("");
  state = state.update(toggleInline(state, "**")).state;
  assert.equal(state.doc.length, 0);
  state = state.update({
    changes: { from: 0, insert: "강조" },
    selection: { anchor: 2 },
    userEvent: "input.type",
  }).state;
  assert.equal(state.doc.toString(), "**강조**");
  assert.equal(state.selection.main.head, 4);
  state = state.update(toggleInline(state, "**")).state;
  assert.equal(state.selection.main.head, 6);
  assert.equal(activeFormat(state), "");
});
test("table separators are hidden but cells remain editable", () => {
  const state = editor("| 열 | 값 |\n| --- | --- |\n| a | b |");
  const cells = [];
  renderMarkdown(state).cells.between(0, state.doc.length, (a, b) => {
    cells.push(state.sliceDoc(a, b).trim());
  });
  assert.deepEqual(cells, ["열", "값", "a", "b"]);
  assert(hidden(state).some(([text]) => text === "| --- | --- |"));
});
