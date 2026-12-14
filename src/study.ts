// These records live exclusively in the private journal, never in a Draft.
export type Passage = {
  text: string;
  start: number;
  ambiguous: boolean;
};
export type QuestionInput = {
  parent?: string;
  source: Passage;
  text: string;
  reason: string;
};
export type Inquiry = QuestionInput & {
  id: string;
  time: number;
  goal: string;
  answer: string;
  answeredAt?: number;
};
export type ChatTurn = {
  id: string;
  question: string;
  answer?: string;
  error?: string;
};

export function chatHistory(turns: ChatTurn[]) {
  return turns
    .filter((t) => t.answer)
    .slice(-6)
    .map((t) => ({
      question: Array.from(t.question).slice(0, 4000).join(""),
      answer: Array.from(t.answer!).slice(0, 4000).join(""),
    }));
}

export type Study = {
  chat?: ChatTurn[];
  message?: string;
  goal: string;
  questions: Inquiry[];
  pending?: QuestionInput;
  position?: { at: number; excerpt: string; before: string; after: string };
  finishedAt?: number;
};
export const initialStudy: Study = { goal: "", questions: [] };

// Never use the old offset alone. An edit can put an unrelated sentence there.
function unique(body: string, text: string) {
  const at = text ? body.indexOf(text) : -1;
  return at >= 0 && body.indexOf(text, at + 1) === -1 ? at : -1;
}

export function passage(body: string, from: number, to: number): Passage {
  const text = body.slice(from, to);
  return { text, start: from, ambiguous: unique(body, text) !== from };
}

export function locate(body: string, source: Passage) {
  return source.ambiguous ? -1 : unique(body, source.text);
}

export function position(body: string, at: number): Study["position"] {
  const before = body.slice(Math.max(0, at - 60), at);
  const after = body.slice(at, at + 60);
  const left = body.slice(0, at);
  const right = body.slice(at);
  const paragraph = (
    left.slice(left.lastIndexOf("\n\n") + 1) + right.split("\n\n", 1)[0]
  ).trim();
  const excerpt =
    paragraph ||
    left.trimEnd().split("\n").at(-1) ||
    right.trimStart().split("\n")[0];
  const offset = Math.max(
    0,
    at - Math.max(0, left.lastIndexOf("\n\n") + 2) - 300,
  );
  const start = Math.min(offset, Math.max(0, excerpt.length - 600));
  return { at, before, after, excerpt: excerpt.slice(start, start + 600) };
}

export function resumeAt(body: string, saved: Study["position"]) {
  if (!saved) return 0;
  const { before, after, at } = saved;
  const sample = before + after;
  if (
    at >= before.length &&
    at <= body.length &&
    body.slice(at - before.length, at + after.length) === sample
  )
    return at;
  const moved = unique(body, sample);
  return moved < 0 ? 0 : moved + before.length;
}

export function addQuestion(study: Study, id: string, time: number): Study {
  const q = study.pending;
  if (!q?.text.trim()) return study;
  return {
    ...study,
    pending: undefined,
    questions: [
      ...study.questions,
      {
        ...q,
        text: q.text.trim(),
        reason: q.reason.trim(),
        goal: study.goal,
        id,
        time,
        answer: "",
      },
    ],
  };
}

export function outstanding(study: Study) {
  return study.questions.filter((q) => !q.answeredAt);
}
