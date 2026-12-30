import test from "node:test";
import assert from "node:assert/strict";
import {
  checkClaim,
  claimText,
  checkpoint,
  currentCheck,
  findCheck,
  reflectionPatch,
} from "../src/reflection.ts";
import {
  draftFeedbackRemaining,
  latestReview,
  feedbackProgress,
  recheckQuestion,
} from "../src/feedback.ts";
import { growth } from "../src/learning.ts";
import { switchThread } from "../src/study.ts";

const peer = {
  id: "p",
  thread: "peer-a",
  question: "가정입니다. 검증할 설명",
  answer: "동료의 답",
};
const check = checkClaim(peer.id, "검증할 설명");
const turn = {
  id: "a",
  thread: "proof",
  question: check.question,
  citations: [check.citation],
  sourceTurn: peer.id,
  answer: "AI의 근거",
};
const study = {
  chat: [peer, turn],
  activeThread: "proof",
  questions: [],
  goal: "",
};

test("selected claim is the only quoted text and the matching check is reusable", () => {
  assert.ok(check.fits);
  assert.match(check.question, /검증할 설명/);
  assert.doesNotMatch(check.question, /가정입니다|동료의 답/);
  assert.equal(claimText(turn), "검증할 설명");
  assert.equal(findCheck(study, "p", "검증할 설명"), turn);
  assert.equal(findCheck(study, "p", "다른 설명"), undefined);
  assert.equal(checkClaim("p", "가".repeat(4000)).fits, false);
  assert.equal(
    claimText({ citations: [{ text: "다른 인용", sourceTurn: "p" }] }),
    undefined,
  );
});

test("draft stays private, growth only shows the author's saved explanation, editing doesn't duplicate it", () => {
  const records = (s) =>
    growth([{ id: "n" }], { studies: { n: JSON.parse(JSON.stringify(s)) } });
  const draft = { ...study, ...reflectionPatch(study, turn, "임시") };
  assert.deepEqual(records(draft), []);
  assert.deepEqual(reflectionPatch(study, turn, " ", true), {});
  const saved = {
    ...draft,
    ...reflectionPatch(draft, draft.chat[1], "직접 쓴 말", true),
  };
  const edit = {
    ...saved,
    ...reflectionPatch(saved, saved.chat[1], "수정 중"),
  };
  assert.equal(records(edit)[0].text, "직접 쓴 말");
  const result = records({
    ...edit,
    ...reflectionPatch(edit, edit.chat[1], "새 설명", true),
  });
  assert.equal(result.length, 1);
  assert.equal(result[0].before, "검증할 설명");
  assert.equal(result[0].text, "새 설명");
  assert.equal(result[0].turn, "a");
  assert.equal(turn.reflection, undefined);
});

test("finishing and resuming from peer or evidence keeps the linked turn and unsent input", () => {
  const fromPeer = { ...study, activeThread: peer.thread, message: "미전송" };
  const proof = { ...fromPeer, ...switchThread(fromPeer, turn.thread) };
  assert.equal(currentCheck(proof), turn);
  assert.equal(currentCheck(fromPeer), turn);
  assert.equal(switchThread(proof, peer.thread).message, "미전송");
  assert.deepEqual(checkpoint(fromPeer, " 다음엔? ", 20), {
    finishedAt: 20,
    resume: { question: "다음엔?", turn: turn.id, time: 20 },
  });
  assert.equal(
    checkpoint({ ...study, activeThread: "empty" }, "", 21).resume.turn,
    undefined,
  );
  assert.equal(
    checkpoint({ ...study, chat: [peer], activeThread: peer.thread }, "", 21)
      .resume.turn,
    peer.id,
  );
});

test("newest completed feedback can be empty and older items remain archived", () => {
  const old = {
    feedbackVersion: 1,
    answer: "## 먼저 확인\n본문\n## 두 번째\n근거",
  };
  const clear = {
    feedbackVersion: 1,
    answer: "[수정 없음]\r\n현재 조건에서 충분해요.",
  };
  const items = [
    old,
    clear,
    { feedbackVersion: 2, error: "취소" },
    { feedbackVersion: 2 },
    { answer: "일반 답변" },
  ];
  assert.equal(latestReview(items), clear);
  assert.equal(draftFeedbackRemaining([latestReview(items)]), 0);
  assert.equal(draftFeedbackRemaining([old]), 2);
  assert.equal(feedbackProgress(clear.answer).intro, "현재 조건에서 충분해요.");
  assert.equal(feedbackProgress("짧은 의견").remaining.length, 1);
  assert.equal(
    feedbackProgress("[수정 없음]\n## 먼저 확인\n진짜 항목").remaining.length,
    1,
  );
  assert.ok(recheckQuestion("근거", "가".repeat(6000)).length <= 4000);
});
