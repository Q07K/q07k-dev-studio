import {
  quotedMessage,
  threadTurns,
  type ChatTurn,
  type Study,
} from "./study.ts";

export function claimText(turn?: ChatTurn) {
  const citation = turn?.citations?.[0];
  return citation?.peerClaim && citation.sourceTurn ? citation.text : undefined;
}

export function checkClaim(id: string, text: string) {
  const question = quotedMessage(
    text,
    "내 설명의 근거를 확인해 줘. 공개 기술 용어만 검색해서 직접 확인한 원문 링크를 붙이고, 맞는 범위와 반례 또는 한계를 간단히 구분해 줘. 근거가 없거나 맥락이 부족하면 무엇을 확인할 수 없는지 밝혀 줘. 내 설명을 대신 다시 쓰지는 마.",
  );
  return {
    question,
    citation: { text, sourceTurn: id, peerClaim: true as const },
    fits: question.length <= 4000,
  };
}

export function findCheck(study: Study, id: string, text?: string) {
  return study.chat?.findLast(
    (t) =>
      t.sourceTurn === id && claimText(t) && (!text || claimText(t) === text),
  );
}

export function reflectionPatch(
  study: Study,
  turn: ChatTurn,
  draft: string,
  commit = false,
): Partial<Study> {
  if (!claimText(turn) || (commit && !draft.trim())) return {};
  const reflection = commit
    ? { text: draft.trim(), time: Date.now() }
    : { ...turn.reflection, draft };
  return {
    chat: study.chat?.map((t) => (t.id === turn.id ? { ...t, reflection } : t)),
  };
}

// Prefer the current conversation, including a return to the original peer reply.
export function currentCheck(study: Study) {
  const turns = threadTurns(study);
  const direct = turns.find((t) => claimText(t));
  if (direct) return direct;
  const ids = new Set(turns.map((t) => t.id));
  return study.chat?.findLast(
    (t) => t.sourceTurn && ids.has(t.sourceTurn) && claimText(t),
  );
}

export function checkpoint(study: Study, question: string, time: number) {
  const turn = currentCheck(study)?.id ?? threadTurns(study).at(-1)?.id;
  return {
    finishedAt: time,
    resume: { question: question.trim(), turn, time },
  };
}
