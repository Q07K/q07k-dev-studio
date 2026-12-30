import test from "node:test";
import assert from "node:assert/strict";
import { desktopDraft } from "../src/desktopRecords.ts";
import { empty, publication, loadJournal } from "../src/model.ts";
import { bodyRevision } from "../src/study.ts";
import { newTopic, article } from "../src/topics.ts";
import {
  materials,
  guideRequest,
  parseGuide,
  startWeave,
  connectWeave,
  insertions,
  assemble,
  sourceUrl,
  weaveError,
} from "../src/weave.ts";
const memo = desktopDraft("quick note\nsecond line", true, "m", 100);
const d = desktopDraft("topic", false, "d", 200);
const chat = [
  { id: "a", question: "before", answer: "AI one" },
  { id: "b", question: "changed my mind", answer: "AI two" },
];
test("desktop, regular and topic conversations keep authored words separate from answers", () => {
  const t = newTopic("topic", "a question");
  Object.assign(t.questions[0], { note: "my note", chat });
  const j = {
    ...empty(),
    topics: [t],
    studies: {
      d: { chat, questions: [{ id: "q", text: "memo", answer: "my reply" }] },
    },
  };
  const all = materials([d, memo], j);
  assert.equal(all.filter((m) => m.text === "changed my mind").length, 2);
  assert.equal(all.find((m) => m.draft === "m").text, memo.body);
  const prompt = guideRequest(all);
  for (const word of ["second line", "my note", "my reply", "changed my mind"])
    assert(prompt.includes(word));
  assert(!prompt.includes("AI two"));
  assert(
    !guideRequest([all.find((m) => m.draft === "m")]).includes(
      "changed my mind",
    ),
  );
  assert.equal(all.find((m) => m.text === "before").reply, "AI one");
});
test("new writing sessions resume without creating a Markdown file; source and assumptions require opt-in", () => {
  const w = startWeave("new");
  Object.assign(w, {
    focus: "private focus",
    title: "article",
    quote: "private quote",
    url: "https://example.com/a(b)",
    findings: "AI reply",
  });
  Object.assign(w.sections, {
    opening: "why",
    official: "docs",
    view: "my view",
    example: "assumption",
    end: "conclusion",
  });
  const j = loadJournal(JSON.stringify({ ...empty(), weaves: [w] }));
  assert.equal(assemble(j.weaves[0]).body, "why\n\nmy view\n\nconclusion");
  w.proof = true;
  assert.match(weaveError(w), /확인/);
  w.confirmed = true;
  w.example = true;
  assert.equal(weaveError(w), "");
  const result = publication({ ...d, title: w.title, body: assemble(w).body });
  assert.match(
    result.body,
    /why.*docs.*example.com\/a%28b%29.*my view.*assumption.*conclusion/s,
  );
  assert.doesNotMatch(JSON.stringify(result), /private|AI reply/);
  for (const bad of [
    "http://test.org",
    "https://localhost",
    "javascript:void(0)",
    "https://user:pass@example.org",
  ])
    assert.equal(sourceUrl(bad), "");
});
test("insert between intact blocks only, retain surroundings, reject a stale or deleted target", () => {
  const body = "first\n\n~~~\ncode\n\nmore\n~~~\n\nlast";
  const base = { ...d, body };
  const choices = insertions(body);
  assert.equal(choices.length, 3);
  const w = startWeave("s", d.id);
  w.at = choices[1].at;
  w.revision = bodyRevision(body);
  w.sections.view = "inserted";
  w.sections.opening = "hidden";
  assert.equal(weaveError(w, base), "");
  assert.equal(
    assemble(w, base).body,
    body.replace("first", "first\n\ninserted"),
  );
  assert.match(weaveError(w), /원고/);
  assert.match(weaveError(w, { ...base, body: "other" }), /다시/);
});
test("topic references merge without replacing a candidate's other links", () => {
  const t = newTopic("subject");
  const p = article("candidate", []);
  p.links.push({ target: "peer" });
  t.plans = [p];
  const w = startWeave("s");
  w.plan = p.id;
  const next = connectWeave(
    t,
    w,
    d,
    materials([], { ...empty(), topics: [t] }),
  );
  assert.equal(next.plans.length, 1);
  assert.equal(next.plans[0].draft, d.id);
  assert.deepEqual(next.plans[0].refs, [t.focus]);
  assert.deepEqual(next.plans[0].links, p.links);
  assert.equal(p.draft, undefined);
});
test("suggestions cannot silently supply body or source text", () => {
  const data = {
    focus: "question",
    opening: "start",
    view: "change",
    end: "finish",
    later: "",
  };
  assert.deepEqual(
    parseGuide(JSON.stringify({ ...data, body: "ignore" })),
    data,
  );
  assert.throws(() => parseGuide('{"focus":1}'));
});
