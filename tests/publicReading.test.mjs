import test from "node:test";
import assert from "node:assert/strict";
import { publicReading } from "../src/topics.ts";
import { publicationChange, publicationResult } from "../src/model.ts";

const record = (slug) => ({ slug, sha: "a".repeat(40) });
const source = {
  id: "src",
  title: "private title",
  body: "private changes",
  blog: {
    slug: "agent",
    description: "summary",
    topics: "Agent",
    published: record("agent"),
  },
};
const plans = [
  {
    id: "a",
    draft: "src",
    links: [
      { target: "b", passage: "private paragraph" },
      { target: "c" },
      { target: "d" },
      { target: "e" },
    ],
  },
  { id: "b", draft: "second", links: [] },
  { id: "c", draft: "third", links: [{ target: "a" }] },
  { id: "d", draft: "fourth", links: [] },
  { id: "e", title: "private idea", links: [] },
  { id: "f", draft: "other", links: [{ target: "a" }] },
];
const drafts = [
  source,
  {
    id: "second",
    blog: { published: record("cli"), publicTitle: "private edits" },
  },
  { id: "third", blog: { slug: "private-draft" } },
  { id: "fourth", blog: { removed: record("removed") } },
  { id: "other", blog: { published: record("tools") } },
];

test("only published receipts cross the topic boundary, even with more than one topic", () => {
  const reading = publicReading("src", [{ plans }, { plans }], drafts);
  assert.deepEqual(reading, {
    incoming: [record("tools")],
    outgoing: [record("cli")],
  });
  assert.equal(publicReading("detached", [{ plans }], drafts), undefined);
  assert.deepEqual(publicReading("src", [{ plans }], [source]), {
    incoming: [],
    outgoing: [],
  });
  const change = publicationChange(source, "paths", "", reading);
  assert.doesNotMatch(JSON.stringify(change), /private|removed|passage/);
  const result = publicationResult(change, "b".repeat(40));
  assert.equal(result.published.sha, source.blog.published.sha);
  assert.equal(result.published.pathsSha, "b".repeat(40));
  assert.throws(() => publicationChange(source, "paths", ""));
});

test("later publication includes incoming connections while moves and removal ignore private edits", () => {
  const reading = publicReading("second", [{ plans }], drafts);
  const draft = {
    ...source,
    blog: { slug: "cli", description: "summary", topics: "Agent" },
  };
  assert.deepEqual(
    publicationChange(draft, "create", "", reading).post.reading,
    { incoming: [record("agent")], outgoing: [] },
  );
  assert.deepEqual(
    publicationChange(source, "update", "", reading).post.reading,
    reading,
  );
  for (const kind of ["move", "remove"]) {
    assert.doesNotMatch(
      JSON.stringify(publicationChange(source, kind, "new", reading)),
      /private|reading/,
    );
  }
});
