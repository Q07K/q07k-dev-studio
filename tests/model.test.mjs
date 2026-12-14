import { test } from "node:test";
import assert from "node:assert/strict";
import {
  draftText,
  publication,
  publicationChange,
  publicationResult,
  parseDraft,
  library,
  prompts,
  empty,
  loadJournal,
  SaveQueue,
  promptKey,
} from "../src/model.ts";

test("blog metadata survives reopening, only public fields leave Studio", () => {
  const draft = {
    id: "test",
    title: "테스트",
    time: 1,
    refs: ["private/notes.md"],
    body: "본문",
    blog: {
      slug: "cache",
      description: " 요약 ",
      topics: " 캐시, HTTP ,캐시,",
      thumbnail: "a.png",
      images: ["a.png", "unused.png"],
      published: { slug: "cache", sha: "a".repeat(40) },
    },
  };
  const restored = parseDraft({ name: "test.md", text: draftText(draft) });
  assert.deepEqual(restored, draft);
  assert.deepEqual(publication(restored), {
    id: "test",
    title: "테스트",
    body: "본문",
    slug: "cache",
    description: "요약",
    topics: ["캐시", "HTTP"],
    thumbnail: "a.png",
  });
});

test("publication management separates public paths from unpublished draft content", () => {
  const published = { slug: "old", sha: "a".repeat(40) };
  const draft = {
    id: "x",
    title: "변경한 제목",
    body: "비공개 편집 중",
    refs: ["내 노트"],
    time: 1,
    blog: {
      published,
      slug: "different",
      topics: "HTTP",
      description: "새 요약",
      images: [],
    },
  };
  const reopen = () => parseDraft({ name: "x.md", text: draftText(draft) });
  assert.throws(() => publicationChange(draft, "create", ""));
  const update = publicationChange(draft, "update", "");
  assert.equal(update.post.slug, "old");
  assert.equal(update.post.body, draft.body);
  const move = publicationChange(draft, "move", " new ");
  assert.deepEqual(move, { kind: "move", published, slug: "new" });
  Object.assign(draft.blog, publicationResult(move, "b".repeat(40)));
  const moved = reopen();
  assert.equal(moved.body, draft.body);
  assert.equal(moved.blog.slug, "new");
  const remove = publicationChange(moved, "remove", "");
  assert.deepEqual(remove, {
    kind: "remove",
    published: { slug: "new", sha: "b".repeat(40) },
  });
  Object.assign(draft.blog, publicationResult(remove, "c".repeat(40)));
  const removed = reopen();
  assert.equal(removed.blog.published, undefined);
  assert.deepEqual(removed.blog.removed, { slug: "new", sha: "c".repeat(40) });
  assert.deepEqual(removed.refs, draft.refs);
  assert.throws(() => publicationChange(removed, "remove", ""));
  const create = publicationChange(removed, "create", "");
  Object.assign(draft.blog, publicationResult(create, "d".repeat(40)));
  assert.equal(reopen().blog.removed, undefined);
  assert.equal(reopen().blog.published.sha, "d".repeat(40));
});

test("SiloRoot lists only study notes and isolates broken YAML", () => {
  const src = {
    folder: "example/study",
    skipped: 0,
    notes: [
      { name: "README.md", text: "---\ntype: index\n---\n# Index" },
      {
        name: "m.md",
        text: "\ufeff---\r\ntype: study\r\ntags: [백엔드, 구조]\r\nrelated: [study/n.md, study/missing.md]\r\nstatus: 부분\r\n---\r\n# 원리\r\n본문",
      },
      {
        name: "n.md",
        text: "---\ntype: study\ncreated: 2026-11-22\n---\n# 두 번째",
      },
      { name: "bad.md", text: "---\ntype: [\n---\n# error" },
    ],
  };
  const l = library(src),
    m = l.notes.find((n) => n.name === "m.md");
  assert.equal(l.skipped, 1);
  assert.equal(l.notes.length, 2);
  assert.equal(m.status, "부분");
  assert.deepEqual(m.tags, ["백엔드", "구조"]);
  const p = prompts(l.notes).find((p) => p.text.includes("원리"));
  assert.deepEqual(p.refs, ["example/study/m.md", "example/study/n.md"]);
  assert.ok(!p.text.includes("본문"));
  assert.notEqual(promptKey(p), promptKey({ ...p, refs: [] }));
  assert.ok(prompts([]).length > 0);
});
test("Markdown title, Unicode, references and body survive reopen", () => {
  const d = {
    id: "123",
    title: '기록: "one" # @',
    time: 1234,
    refs: ["폴더/a.md", "폴더/b.md"],
    body: "\n# 내 생각\n\n---\n\n한글 *강조*\r\n\u0060\u0060\u0060rs\nfn main(){}\n\u0060\u0060\u0060\n",
  };
  assert.deepEqual(parseDraft({ name: "123.md", text: draftText(d) }), d);
  assert.throws(() => parseDraft({ name: "123.md", text: "broken" }));
});
test("incomplete answers and last draft survive journal round trip", () => {
  const j = {
    ...empty(),
    scratch: { own: "질문 초안" },
    lastDraft: "id",
    writing: true,
  };
  assert.deepEqual(loadJournal(JSON.stringify(j)), j);
  assert.throws(() => loadJournal('{"version":77}'));
});
test("edits while saving are flushed in order with the new revision", async () => {
  let release;
  const writes = [];
  const q = new SaveQueue(
    [],
    async (name, text, rev) => {
      writes.push([name, text, rev]);
      if (!rev)
        await new Promise((done) => {
          release = done;
        });
      return text;
    },
    () => {},
  );
  q.put("studio.json", "a");
  const closing = q.flush();
  q.put("studio.json", "b");
  q.put("studio.json", "c");
  const second = q.flush();
  release();
  assert.ok(await closing);
  assert.ok(await second);
  assert.deepEqual(writes, [
    ["studio.json", "a", null],
    ["studio.json", "c", "a"],
  ]);
});
test("failed save keeps pending content for retry", async () => {
  let failed = true,
    saved = "";
  const queue = new SaveQueue(
    [],
    async (_, text) => {
      if (failed) throw Error("busy");
      saved = text;
      return "ok";
    },
    () => {},
  );
  queue.put("studio.json", "안전하게");
  assert.equal(await queue.flush(), false);
  failed = false;
  assert.equal(await queue.flush(), true);
  assert.equal(saved, "안전하게");
});
test("draft deletion waits for autosave and uses the latest revision", async () => {
  const calls = [];
  let release;
  const q = new SaveQueue(
    [],
    async (_, text) => {
      if (text === "first")
        await new Promise((done) => {
          release = done;
        });
      return text;
    },
    () => {},
  );
  q.put("one.md", "first");
  const saving = q.flush();
  q.put("one.md", "latest");
  const remove = async (...args) => {
    calls.push(args);
  };
  const deleting = q.deleteDraft("one", remove);
  assert.equal(calls.length, 0);
  release();
  await Promise.all([saving, deleting]);
  await assert.rejects(q.deleteDraft("one", remove));
  assert.deepEqual(calls, [["one.md", "latest"]]);
  assert.deepEqual(q.unsaved(), {});
});
test("failed saves block deletion and a failed move can be retried", async () => {
  let fail = true;
  const q = new SaveQueue(
    [],
    async () => {
      if (fail) throw Error("busy");
      return "rev";
    },
    () => {},
  );
  q.put("one.md", "unsaved");
  await assert.rejects(q.deleteDraft("one", assert.fail), /저장하지 못한/);
  assert.deepEqual(q.unsaved(), { "one.md": "unsaved" });
  fail = false;
  await assert.rejects(
    q.deleteDraft("one", async () => {
      throw Error("locked");
    }),
    /locked/,
  );
  await q.deleteDraft("one", async (_, revision) =>
    assert.equal(revision, "rev"),
  );
});
