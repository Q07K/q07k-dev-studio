import { test } from "node:test";
import assert from "node:assert/strict";
import {
  words,
  suggestions,
  publicUrl,
  openBranches,
  growth,
  slashRange,
  imageBlock,
} from "../src/learning.ts";
import {
  empty,
  library,
  loadJournal,
  publication,
  draftText,
  parseDraft,
} from "../src/model.ts";

test("label suggestions reuse existing spellings, require three titles and limit new tags", () => {
  const known = ["FastAPI", "HTTP"];
  assert.deepEqual(words("fastapi, HTTP， http, FASTAPI ", known), known);
  const data = {
    titles: ["a", "b", "c", "d"],
    tags: ["http", "Fastapi", "NEW", "Other"],
    scene: "그림",
  };
  const r = suggestions(JSON.stringify(data), known);
  assert.deepEqual(r.titles, ["a", "b", "c"]);
  assert.deepEqual(r.tags, ["HTTP", "FastAPI", "NEW"]);
  assert.throws(() => suggestions('{"titles":["a","a","b"]}', []));
});
test("only user-selected HTTPS references are eligible", () => {
  for (const url of [
    "file:///secret",
    "https://tauri.localhost",
    "javascript:alert(1)",
    "https://a:b@a.com",
    "http://a.com",
    "https://127.0.0.1",
  ])
    assert.equal(publicUrl(url), "");
  assert.equal(
    publicUrl("https://example.org/docs"),
    "https://example.org/docs",
  );
});
test("slash commands work only at block starts outside fenced code", () => {
  assert.equal(slashRange("/"), 0);
  assert.equal(slashRange("가\n  /"), 4);
  for (const text of ["https://", "~~~js\n/", "text/", "a /"])
    assert.equal(slashRange(text), undefined);
});
test("PNG image block remains valid when pasted labels contain formatting characters", () => {
  const file = "studio-" + "f".repeat(64) + ".png";
  assert.equal(
    imageBlock(file, "[\\]\n"),
    "\n\n![본문 이미지](/assets/" + file + ")\n\n",
  );
  const d = {
    id: "x",
    time: 1,
    title: "",
    body: imageBlock(file, "diagram"),
    refs: [],
  };
  assert.deepEqual(parseDraft({ name: "x.md", text: draftText(d) }), d);
});
test("keyword context omits source body and raw heading when explicit keywords exist", () => {
  const n = library({
    folder: "study",
    skipped: 0,
    notes: [
      {
        name: "example",
        text: "---\ntype: study\nkeywords: [RAG]\nmeaning: 검색 정확도\n---\n# 원본 사례\nprivate",
      },
    ],
  }).notes[0];
  assert.equal(n.title, "RAG");
  assert.equal(n.body, "검색 정확도");
  assert(!JSON.stringify(n).includes("private"));
});
test("branch and progress round-trip, independently of public content", () => {
  const d = { id: "child", title: "글", body: "본문", refs: [], time: 1 };
  const origin = {
    parent: "parent",
    time: 1,
    question: "private",
    reason: "private",
  };
  const j = loadJournal(
    JSON.stringify({
      ...empty(),
      studies: {
        child: {
          origin,
          milestones: [{ kind: "판단 변화", time: 4, text: "private" }],
          sources: [{ url: "https://example.org/private" }],
        },
      },
    }),
  );
  assert.equal(openBranches([d], j)[0].origin.reason, "private");
  assert.equal(growth([d], j).length, 1);
  j.studies.child.origin.returned = 5;
  assert.equal(openBranches([d], j).length, 0);
  assert.equal(openBranches([], j).length, 0);
  assert(
    !JSON.stringify(publication({ ...d, ...j.studies.child })).includes(
      "private",
    ),
  );
});
