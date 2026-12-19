import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "../src/icons.ts";

test("UI icons share the Lucide grid and inherit the theme and line weight", () => {
  for (const [name, Icon] of Object.entries(icons)) {
    const markup = renderToStaticMarkup(createElement(Icon, { strokeWidth: 1.75 }));
    const root = markup.slice(0, markup.indexOf(">"));
    for (const attr of [
      'viewBox="0 0 24 24"',
      'fill="none"',
      'stroke="currentColor"',
      'stroke-linecap="round"',
      'stroke-linejoin="round"',
      'stroke-width="1.75"',
      'class="lucide ',
    ]) {
      assert.ok(root.includes(attr), name + " missing " + attr);
    }
    assert.doesNotMatch(markup.slice(root.length), /\s(?:stroke|stroke-width|fill)=/, name);
  }
});
