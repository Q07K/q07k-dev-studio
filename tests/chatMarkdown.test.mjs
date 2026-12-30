import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import gfm from "remark-gfm";
import { EditorState } from "@codemirror/state";
import { chatFormatting, renderMarkdown } from "../src/liveMarkdown.ts";
import { chatMarkdown } from "../src/chatMarkdown.ts";

function render(text) {
  return renderToStaticMarkup(
    createElement(ReactMarkdown, { remarkPlugins: [gfm] }, chatMarkdown(text)),
  );
}

test("Korean particles stay outside bold spans in the composer and messages", () => {
  const text =
    "네, **컬럼(Column Storage)**가 핵심이고 **읽는 방식**도 중요해요.";
  const state = EditorState.create({ doc: text, extensions: chatFormatting });
  const bold = [];
  renderMarkdown(state).drawing.between(0, text.length, (from, to, mark) => {
    if (mark.spec.class === "mdBold") bold.push(state.sliceDoc(from, to));
  });
  assert.deepEqual(bold, ["컬럼(Column Storage)", "읽는 방식"]);
  assert.equal(state.doc.toString(), text);
  assert.equal(
    render(text),
    "<p>네, <strong>컬럼(Column Storage)</strong>가 핵심이고 <strong>읽는 방식</strong>도 중요해요.</p>",
  );
});

test("chat formatting leaves literal examples and incomplete responses alone", () => {
  for (const text of [
    "`**컬럼(Column Storage)**가`",
    "```md\n**컬럼(Column Storage)**가\n```",
    "\\*\\*컬럼(Column Storage)**가",
    "**컬럼(Column Storage)*",
    "(**컬럼**)",
  ])
    assert.equal(chatMarkdown(text), text);
});

test("multiple list items retain formatting around links, code and punctuation", () => {
  const html = render(
    "- **첫째(예시)**는 `a`\n- **둘째(예시)**는 [자료](https://example.com)",
  );
  assert.match(html, /<li><strong>첫째\(예시\)<\/strong>는 <code>a<\/code>/);
  assert.match(html, /<li><strong>둘째\(예시\)<\/strong>는 <a href=/);
});
