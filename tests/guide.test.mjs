import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  chapters,
  screenGuide,
  editorGuide,
  splitGuide,
} from "../src/guideModel.ts";

test("the built-in guide has all chapters and uses only packaged example images", () => {
  const dir = new URL("../src/guide/", import.meta.url);
  const source = readFileSync(new URL("studio.md", dir), "utf8");
  const pages = splitGuide(source);
  assert.deepEqual(
    pages.map((p) => p.id),
    chapters,
  );
  assert.ok(pages.every((p) => p.title && p.text));
  assert.doesNotMatch(source, /\.siloroot|private\/|file:\/\/|[a-z]:\\/i);
  const files = [...source.matchAll(/!\[.*?\]\((.*?)\)/g)].map(([, s]) => s);
  assert.equal(files.length, 26);
  assert.match(
    pages[2].text,
    /분리한 질문에서 내 기록 가져오기.*bring-note\.png/s,
  );
  assert.match(pages[2].text, /inherited\.png.*이어받은 대화/s);
  assert.match(
    pages[2].text,
    /내 말에서 찾은 질문.*AI 추천 질문.*intent\.png/s,
  );
  assert.match(pages[1].text, /하나의 메시지/);
  assert.match(pages[2].text, /나눠서 바로 묻기/);
  assert.match(
    pages.find((p) => p.id === "reader").text,
    /글 관계도.*map\.png.*본문을 쓴 뒤/s,
  );
  assert.deepEqual(
    files.sort(),
    readdirSync(dir)
      .filter((s) => s.endsWith(".png"))
      .map((s) => "./" + s)
      .sort(),
  );
  assert.match(
    pages.find((p) => p.id === "publish").text,
    /### 주소와 요약.*### 연습은/s,
  );
  assert.equal(
    splitGuide(source.replace(/\r?\n/g, "\r\n"))[1].title,
    "질문을 보내고 바로 공부하기",
  );
});
test("guide follows the current task and distinguishes drafting, returning, and publishing", () => {
  for (const [view, stage, comingBack, count, chapter] of [
    ["home", undefined, false, 0, "start"],
    ["topics", undefined, false, 0, "start"],
    ["topic", "study", false, 0, "study"],
    ["topic", "study", true, 1, "stuck"],
    ["topic", "map", false, 6, "reader"],
    ["topic", "plan", false, 1, "plan"],
    ["topic", "plan", false, 2, "reuse"],
    ["topic", "reader", false, 2, "reader"],
    ["drafts", undefined, false, 0, "resume"],
    ["other", undefined, false, 0, "intro"],
  ])
    assert.equal(screenGuide(view, stage, comingBack, count), chapter);
  assert.equal(editorGuide(false, true, "chat"), "resume");
  assert.equal(editorGuide(true, false, "topic"), "write");
  assert.equal(editorGuide(true, true, "topic"), "stuck");
  assert.equal(editorGuide(true, true, "metadata"), "publish");
  assert.equal(editorGuide(false, true, "metadata"), "publish");
});
