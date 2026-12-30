import type { Origin, Source, Milestone, Keyword } from "./learning";
// These records live exclusively in the private journal, never in a Draft.
export type Passage = {
  text: string;
  start: number;
  ambiguous: boolean;
  // Keep the selection as quoted. Only the verified location moves with edits.
  // Missing in older journals, null once the original range has been lost.
  anchor?: { at: number; revision: string } | null;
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
export type Citation = {
  peerClaim?: true;
  text: string;
  source?: Passage;
  sourceTurn?: string;
  // Context for repeated passages stays in the local journal.
  before?: string;
  after?: string;
};
type ChatDraft = {
  message?: string;
  quote?: string;
  citations?: Citation[];
  opening?: ChatTurn;
};
export type ChatTurn = {
  time?: number;
  peerIntro?: true | "direct" | import("./peerQuestions").PeerMode;
  peerSource?: {
    title: string;
    url: string;
    date: string;
    finding?: string;
    terms?: string[];
  };
  // A private excerpt of the author's reply, never the generated text.
  savedReply?: string;
  reflection?: { draft?: string; text?: string; time?: number };
  timing?: import("./advisor").AdvisorTiming;
  reviewVersion?: number;
  feedbackVersion?: number;
  feedbackLines?: import("./feedback").FeedbackQuote[];
  feedbackLinks?: import("./feedback").FeedbackLink[];
  feedbackDone?: number[];
  revisit?: boolean;
  citations?: Citation[];
  reason?: string;
  sourceTurn?: string;
  thread?: string;
  id: string;
  question: string;
  answer?: string;
  error?: string;
};

export function quotedMessage(quote: string | undefined, question: string) {
  if (!quote?.trim()) return question.trim();
  return (
    quote
      .trim()
      .split(/\r?\n/)
      .map((line) => "> " + line)
      .join("\n") +
    "\n\n" +
    question.trim()
  );
}

export function chatHistory(turns: ChatTurn[]) {
  return turns
    .filter((t) => t.answer)
    .slice(-6)
    .map((t) => ({
      question: Array.from(
        t.peerSource
          ? [
              t.question,
              t.peerSource.title,
              t.peerSource.date,
              t.peerSource.url,
              t.peerSource.finding,
            ]
              .filter(Boolean)
              .join("\n")
          : t.question,
      )
        .slice(0, 4000)
        .join(""),
      answer: Array.from(t.answer!).slice(0, 4000).join(""),
    }));
}

export type Study = ChatDraft & {
  writingHistory?: { time: number; work: import("./weave").Weave }[];
  resume?: { question: string; turn?: string; time: number };
  workedAt?: number;
  versions?: NoteVersion[];
  readerQuestion?: string;
  sources?: Source[];
  origin?: Origin;
  keywords?: Keyword[];
  milestones?: Milestone[];
  scene?: string;
  chat?: ChatTurn[];
  activeThread?: string;
  threadDrafts?: Record<string, ChatDraft>;
  goal: string;
  questions: Inquiry[];
  pending?: QuestionInput;
  position?: { at: number; excerpt: string; before: string; after: string };
  finishedAt?: number;
};
export type NoteVersion = {
  title: string;
  body: string;
  time: number;
  reason?: string;
};

export function revisitTitle(turn: ChatTurn) {
  return turn.reviewVersion && turn.answer
    ? turn.answer.trim()
    : splitQuote(turn).prompt;
}

export function revisitTurns(study?: Study) {
  return study?.chat?.filter((turn) => turn.revisit).reverse() ?? [];
}
// Older journals have one chronological list. Keep turn IDs for linked notes.
export const mainThread = "main";
export const peerThread = (id: string) => "peer-" + id;
export const isPeerThread = (id?: string) => !!id?.startsWith("peer-");

export function savedReplies(turns: ChatTurn[]) {
  let asked = "";
  const result: { id: string; asked: string; text: string }[] = [];
  for (const t of turns) {
    if (asked && t.savedReply)
      result.push({ id: t.id, asked, text: t.savedReply });
    if (t.answer) asked = t.answer;
  }
  return result;
}
export function threadTurns(
  study: Study,
  id = study.activeThread ?? mainThread,
) {
  return (study.chat ?? []).filter((t) => (t.thread ?? mainThread) === id);
}

export function switchThread(study: Study, id: string): Partial<Study> {
  const current = study.activeThread ?? mainThread;
  if (current === id) return {};
  const drafts = { ...study.threadDrafts };
  const { message, quote, citations, opening } = drafts[id] ?? {};
  delete drafts[id];
  if (
    study.message ||
    study.quote ||
    typeof study.opening?.peerIntro === "string"
  )
    drafts[current] = {
      message: study.message,
      quote: study.quote,
      citations: study.citations,
      opening: study.opening,
    };
  return {
    activeThread: id,
    threadDrafts: drafts,
    message,
    quote,
    citations,
    opening,
  };
}

// Only the explicit + action takes the selected passage into a fresh thread.
export function newThread(study: Study, id: string): Partial<Study> {
  const keepDraft = !!study.message?.trim();
  const prior = keepDraft
    ? study
    : { ...study, quote: undefined, citations: undefined };
  return {
    ...switchThread(prior, id),
    quote: study.quote,
    citations: study.citations,
  };
}

export function citePassage(body: string, source: Passage): Citation {
  const text = source.text.trim();
  const at = locate(body, source);
  if (at < 0) return { text };
  const start = at + source.text.indexOf(text),
    end = start + text.length;
  return {
    text,
    source: passage(body, start, end),
    before: body.slice(Math.max(0, start - 36), start),
    after: body.slice(end, end + 36),
  };
}

export function appendCitation(
  study: Study,
  citation: Citation,
): Partial<Study> {
  const citations =
    study.citations ?? (study.quote ? [{ text: study.quote }] : []);
  return {
    quote: [study.quote, citation.text].filter(Boolean).join("\n"),
    citations: [...citations, citation],
  };
}

export function citationPosition(body: string, c: Citation) {
  if (c.sourceTurn || !c.text || c.source?.text !== c.text) return -1;
  if (c.source.anchor !== undefined) return locate(body, c.source);
  // Pre-tracking citations recorded 36 characters on each side. Check both
  // sides at the saved offset, never search for a replacement elsewhere.
  const at = c.source.start,
    end = at + c.text.length;
  return Number.isInteger(at) &&
    at >= 0 &&
    body.slice(at, end) === c.text &&
    body.slice(Math.max(0, at - 36), at) === c.before &&
    body.slice(end, end + 36) === c.after &&
    unique(body, c.before + c.text + c.after) === at - c.before.length
    ? at
    : -1;
}

export function splitQuote(turn: ChatTurn) {
  const match =
    turn.citations?.length === 0
      ? null
      : turn.question.match(/^((?:> [^\n]*\n)+)\n/);
  return {
    prompt: match ? turn.question.slice(match[0].length) : turn.question,
    // v0.5 stored a Markdown quote in the question itself.
    citations:
      turn.citations ??
      (match
        ? [
            {
              text: match[1].slice(0, -1).replace(/^> /gm, ""),
              sourceTurn: turn.sourceTurn,
            },
          ]
        : []),
  };
}

export type FlowGroup = {
  key: string;
  text: string;
  at: number;
  sourceTurn?: string;
  items: { turn: ChatTurn; prompt: string }[];
};
// One entry per conversation, anchored at its most recent question on this passage.
export function passageConversations(group: FlowGroup) {
  const byThread = new Map<string, FlowGroup["items"][number]>();
  for (const item of group.items) {
    const thread = item.turn.thread ?? mainThread;
    byThread.delete(thread);
    byThread.set(thread, item);
  }
  return [...byThread.values()].reverse();
}

export function questionFlow(body: string, chat: ChatTurn[] = []): FlowGroup[] {
  const groups = new Map<string, FlowGroup>();
  for (const turn of chat) {
    const { prompt, citations } = splitQuote(turn);
    for (const c of citations.length ? citations : [{ text: "" }]) {
      const at = citationPosition(body, c);
      const key = JSON.stringify([
        c.sourceTurn,
        at,
        c.text,
        at < 0 ? c.source?.start : null,
      ]);
      let group = groups.get(key);
      if (!group) {
        group = { key, text: c.text, at, sourceTurn: c.sourceTurn, items: [] };
        groups.set(key, group);
      }
      if (group.items.at(-1)?.turn !== turn) group.items.push({ turn, prompt });
    }
  }
  return [...groups.values()].sort(
    (a, b) =>
      (a.at < 0 ? Infinity : a.at) - (b.at < 0 ? Infinity : b.at) ||
      Number(!a.text) - Number(!b.text),
  );
}

// Pasted logs often precede the question. Keep the stored prompt verbatim.
export function promptPreview(prompt: string) {
  const fenced = prompt.match(
    /^```[^`\n]*\n([\s\S]*?)\r?\n```[ \t]*(?:\r?\n|$)/,
  );
  const text = fenced ? prompt.slice(fenced[0].length).trim() : prompt;
  return {
    excerpt: fenced?.[1],
    text,
    title: (text || fenced?.[1] || prompt).trim().split(/\r?\n/, 1)[0],
  };
}

export function threadOptions(study: Study) {
  const labels = new Map<string, string>();
  const active = study.activeThread ?? mainThread;
  for (const t of study.chat ?? []) {
    const id = t.thread ?? mainThread;
    const title =
      labels.get(id) ??
      (t.citations?.[0]?.peerClaim
        ? "근거 · " + t.citations[0].text
        : t.reviewVersion
          ? "v" + t.reviewVersion + " · " + revisitTitle(t)
          : (isPeerThread(id) ? "동료 · " : "") +
            promptPreview(splitQuote(t).prompt).title);
    labels.delete(id);
    labels.set(id, title);
  }
  for (const [id, draft] of Object.entries({
    ...study.threadDrafts,
    [active]: study,
  })) {
    if (!labels.has(id)) {
      const text =
        draft.message?.trim() || draft.quote?.trim() || draft.opening?.question;
      labels.set(id, text ? "작성 중 · " + text : "새 대화");
    }
  }
  return [...labels].reverse();
}

export const initialStudy: Study = { goal: "", questions: [] };

// Never use the old offset alone. An edit can put an unrelated sentence there.
function unique(body: string, text: string) {
  const at = text ? body.indexOf(text) : -1;
  return at >= 0 && body.indexOf(text, at + 1) === -1 ? at : -1;
}

// Markdown and the private journal are saved separately. Reject stale offsets
// on reopen even if a copy occupies the exact same coordinates. Compute this
// checksum only once for all marks rendered against the same body.
let lastBody: string | undefined, lastRevision: string;
export function bodyRevision(body: string) {
  if (body === lastBody) return lastRevision;
  let a = 0x811c9dc5,
    b = 5381;
  for (let i = 0; i < body.length; i++) {
    const code = body.charCodeAt(i);
    a = Math.imul(a ^ code, 16777619);
    b = Math.imul(b, 33) ^ code;
  }
  lastBody = body;
  lastRevision = [body.length, a >>> 0, b >>> 0].join("-");
  return lastRevision;
}

export function passage(body: string, from: number, to: number): Passage {
  const text = body.slice(from, to);
  return {
    text,
    start: from,
    ambiguous: unique(body, text) !== from,
    anchor: { at: from, revision: bodyRevision(body) },
  };
}

export function locate(body: string, source: Passage) {
  const { anchor, text } = source;
  if (!anchor || !text || anchor.revision !== bodyRevision(body)) return -1;
  const { at } = anchor;
  return Number.isInteger(at) && at >= 0 && body.startsWith(text, at) ? at : -1;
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
