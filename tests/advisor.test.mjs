import { test } from "node:test";
import assert from "node:assert/strict";
import { replyActivities, trackReply } from "../src/advisor.ts";
import { chatHistory } from "../src/study.ts";

const activity = (kind, id, active) => ({ type: "activity", kind, id, active });
const delta = (text, reset = false) => ({ type: "delta", text, reset });

test("prepared sessions only measure the remaining wait after Send", () => {
  const reply = trackReply(4000);
  assert.equal(
    reply.receive({ type: "prepared" }, 4020).status,
    "답변 대기 중",
  );
  reply.receive(delta("본문"), 5300);
  assert.deepEqual(JSON.parse(JSON.stringify(reply.finish(6000, true))), {
    prepared: true,
    readyMs: 20,
    firstTextMs: 1300,
    totalMs: 2000,
  });
});

test("Advisor measures from send, ignoring blank deltas and unrelated timestamps", () => {
  const reply = trackReply(5000);
  assert.equal(reply.snapshot().status, "답변 준비 중");
  reply.receive({ type: "initialized" }, 5200);
  assert.equal(reply.receive({ type: "ready" }, 5400).status, "답변 대기 중");
  reply.receive(delta("  "), 5500);
  assert.equal(reply.receive(delta("첫"), 6100).status, "답변 작성 중");
  assert.equal(reply.receive(delta(" 답변"), 6400).text, "첫 답변");
  assert.equal(reply.receive(delta("다른 본문", true), 7000).text, "다른 본문");
  const timing = reply.finish(7500, true);
  assert.deepEqual(JSON.parse(JSON.stringify(timing)), {
    initializedMs: 200,
    readyMs: 400,
    firstTextMs: 1100,
    totalMs: 2500,
  });
  assert.deepEqual(chatHistory([{ question: "A", answer: "B", timing }]), [
    { question: "A", answer: "B" },
  ]);
});

test("Advisor counts concurrent searches once and resumes the remaining activity", () => {
  const reply = trackReply(0);
  const event = (kind, id, active, time) =>
    reply.receive(activity(kind, id, active), time).status;
  reply.receive({ type: "ready" }, 50);
  assert.equal(event("reasoning", "r", true, 100), "답변 대기 중");
  assert.equal(event("webSearch", "a", true, 200), "답변 대기 중");
  event("webSearch", "b", true, 300);
  assert.equal(event("webSearch", "a", false, 400), "답변 대기 중");
  assert.deepEqual(
    reply.snapshot().entries.map((row) => row.active),
    [true, false, true],
  );
  assert.equal(event("webSearch", "b", false, 500), "답변 대기 중");
  assert.equal(event("reasoning", "r", false, 600), "답변 대기 중");
  assert.deepEqual(
    reply.snapshot().entries.map((row) => row.id),
    ["a", "b"],
  );
  reply.receive(delta("본문"), 650);
  event("webSearch", "c", true, 700);
  assert.equal(event("webSearch", "c", false, 800), "답변 작성 중");
  const timing = reply.finish(1000, true);
  assert.equal(timing.reasoningMs, 500);
  assert.equal(timing.searchMs, 400);
  assert.equal(timing.firstTextMs, 650);
});

test("summary sections stream separately, reconcile with final text and stay out of storage", () => {
  const reply = trackReply(0);
  reply.receive({ type: "ready" }, 10);
  const part = (index, text) =>
    reply.receive({ type: "summary", id: "r", index, text }, 100);
  const first = part(0, "가설");
  part(1, "근거");
  const live = part(0, " 확인");
  assert.equal(first.entries[0].summary, "가설");
  assert.equal(live.entries[0].summary, "가설 확인\n\n근거");
  assert.equal(live.text, "");
  const completed = reply.receive(
    {
      ...activity("reasoning", "r", false),
      summary: ["가설 확인", "근거 비교"],
    },
    150,
  );
  assert.equal(completed.entries[0].summary, "가설 확인\n\n근거 비교");
  part(1, "late");
  reply.receive(
    { ...activity("reasoning", "s", false), summary: ["마지막"] },
    170,
  );
  assert.equal(reply.receive(delta("본문"), 200).text, "본문");
  const timing = reply.finish(260, true);
  assert.equal(timing.firstTextMs, 200);
  assert.deepEqual(
    replyActivities(timing).map((row) => row.summary),
    ["가설 확인\n\n근거 비교", "마지막"],
  );
  assert.equal(replyActivities(JSON.parse(JSON.stringify(timing))), undefined);
  assert.doesNotMatch(JSON.stringify(timing), /가설|근거|마지막/);
});

test("search details update one row per item and cannot leak into a concurrent reply", () => {
  const reply = trackReply(0);
  const other = trackReply(0);
  const web = { type: "search", queries: ["ETag", "Cache-Control"] };
  reply.receive({ ...activity("webSearch", "1", true), web }, 10);
  reply.receive(activity("webSearch", "1", false), 20);
  reply.receive(activity("webSearch", "2", true), 30);
  const page = { type: "openPage", url: "https://example.org/rfc" };
  reply.receive({ ...activity("webSearch", "2", false), web: page }, 40);
  const timing = reply.finish(50, false);
  assert.equal(timing.firstTextMs, undefined);
  assert.equal(timing.searchMs, 20);
  assert.deepEqual(
    replyActivities(timing).map((row) => row.web),
    [web, page],
  );
  assert.doesNotMatch(JSON.stringify(timing), /ETag|example/);
  assert.deepEqual(other.snapshot().entries, []);
  assert.equal(replyActivities(other.finish(60, false)), undefined);
});

test("Advisor keeps requests independent and closes active intervals on stop", () => {
  const stopped = trackReply(10);
  const other = trackReply(100);
  stopped.receive(activity("reasoning", "private-id", true), 120);
  const timing = stopped.finish(200, false);
  assert.deepEqual(JSON.parse(JSON.stringify(timing)), {
    reasoningMs: 80,
    totalMs: 190,
  });
  assert.equal(other.snapshot().status, "답변 준비 중");
  assert.equal(other.finish(300, true).firstTextMs, 200);
  assert.equal(trackReply(0).finish(10, false).firstTextMs, undefined);
});
