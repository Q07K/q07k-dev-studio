import { publicUrl } from "./learning.ts";
import type { Draft, Journal, Note } from "./model";
import type { ChatTurn, Study } from "./study";

export type PeerMode = "draft" | "study" | "news" | "related";
export type PeerAuto = boolean | "related";
export type PeerSetup = {
  auto: PeerAuto;
  remember: (auto: PeerAuto) => void;
  fresh: { current?: string };
  last: { current?: ChatTurn };
  context: () => ReturnType<typeof peerContext>;
};

function clean(raw: string) {
  return raw
    .replace(/!\[[^\]]*\]\([^)]*\)|https?:\/\/\S+|data:[^\s]+/gi, "")
    .replace(
      /[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b01[016789][ -]?\d{3,4}[ -]?\d{4}\b/gi,
      "[연락처 제외]",
    )
    .replace(
      /(?:고객사명?|회사명|사내 프로젝트명?|사번|담당자|코드명|codename|employee id)\s*[:=]\s*[^\s,;]+/gi,
      "[내부 정보 제외]",
    )
    .trim();
}

function excerpt(raw: string, limit: number) {
  const text = clean(raw).replace(/\s+/g, " ");
  if (text.length <= limit) return text;
  const head = Math.floor(limit / 3);
  return text.slice(0, head) + " … " + text.slice(head - limit);
}

// Only this manuscript and questions already asked about it belong in this request.
export function draftOpeningRequest(
  draft: Pick<Draft, "title" | "body">,
  study: Pick<Study, "chat" | "opening" | "threadDrafts">,
  recent: ChatTurn[] = [],
) {
  const title = excerpt(draft.title, 180);
  const body = clean(draft.body);
  if (!title && !body) return;
  // Keep headings and sample the middle too, even on long manuscripts.
  const text =
    body.length <= 16000
      ? body
      : [0, 0.25, 0.5, 0.75, 1]
          .map((fraction) => {
            const start = Math.floor((body.length - 3180) * fraction);
            return body.slice(start, start + 3180);
          })
          .join("\n…\n");
  const avoid = new Set<string>();
  for (const t of [
    study.opening,
    ...recent,
    ...Object.values(study.threadDrafts ?? {})
      .reverse()
      .map((d) => d.opening),
    ...(study.chat ?? []).slice().reverse(),
  ]) {
    if (t?.peerIntro === "draft" && t.answer) avoid.add(excerpt(t.answer, 400));
    if (avoid.size === 6) break;
  }
  return { title, text, avoid: [...avoid] };
}

export function freshOpeningMode(
  hasDraft: boolean,
  context: ReturnType<typeof peerContext>,
  auto: PeerAuto,
): PeerMode | undefined {
  if (hasDraft) return "draft";
  return auto ? openingMode(context, false, auto) : undefined;
}

// Keep the private prompt separate from the question that enters the journal.
export function peerContext(
  active: Draft,
  drafts: Draft[],
  journal: Journal,
  notes: Note[],
) {
  const studies = journal.studies ?? {};
  const recent = [
    active,
    ...drafts
      .filter((d) => d.id !== active.id)
      .sort(
        (a, b) =>
          Math.max(studies[b.id]?.workedAt ?? 0, b.time) -
          Math.max(studies[a.id]?.workedAt ?? 0, a.time),
      ),
  ];
  const draft = recent.find(
    (d) =>
      (d.id === active.id || !studies[d.id]?.finishedAt) &&
      (d.title.trim() || d.body.trim()),
  );
  const focus = draft && {
    title: excerpt(draft.title, 90),
    text: excerpt(draft.body, 1000),
  };
  const keywords = new Set<string>();
  const kept: string[] = [];
  const subjects = new Set<string>();
  const avoid: string[] = [];
  for (const d of recent.slice(0, 5)) {
    const study = studies[d.id];
    for (const k of study?.keywords ?? [])
      if (keywords.size < 6)
        keywords.add(
          excerpt([k.word, k.meaning].filter(Boolean).join(" · "), 160),
        );
    for (const t of (study?.chat ?? []).slice(-32).reverse()) {
      if (t.peerIntro && subjects.size < 3)
        subjects.add(excerpt(t.question, 80));
      if (t.savedReply && kept.length < 3)
        kept.push(excerpt(t.savedReply, 180));
      if (t.peerIntro && t.answer && avoid.length < 4)
        avoid.push(excerpt(t.answer, 180));
    }
  }
  const review = journal.history
    .slice(0, 2)
    .map((e) => excerpt(e.prompt.text, 120));
  const topics = [
    ...subjects,
    // Note.body is the library card's short meaning, not the source document.
    ...notes
      .slice(0, 3)
      .map((n) => excerpt([n.title, n.body].filter(Boolean).join(" · "), 180)),
  ];
  return { focus, keywords: [...keywords], kept, review, topics, avoid };
}

export function hasMaterial(data: ReturnType<typeof peerContext>) {
  return (
    !!data.focus ||
    [data.keywords, data.kept, data.review, data.topics].some(
      (items) => items.length,
    )
  );
}

// The private extraction call returns only the phrases cleared by the backend.
// Build a fresh web payload so the study excerpt cannot follow them.
export function relatedRequest(
  raw: string,
  previous?: ChatTurn,
  today = new Date().toISOString().slice(0, 10),
) {
  let terms: unknown;
  try {
    terms = JSON.parse(raw);
  } catch {
    return;
  }
  if (
    !Array.isArray(terms) ||
    terms.length < 1 ||
    terms.length > 4 ||
    !terms.every(
      (t) => typeof t === "string" && /^[a-zA-Z][a-zA-Z0-9 +#-]{1,63}$/.test(t),
    )
  )
    return;
  return {
    today,
    terms: [...new Set<string>(terms)],
    skip: previous?.peerSource?.url,
  };
}

export function openingMode(
  data: ReturnType<typeof peerContext>,
  current: boolean,
  auto: PeerAuto = false,
) {
  if (!hasMaterial(data)) return "news";
  if (auto === "related") return "related";
  if (current && data.focus) return "study";
  return Math.random() < 0.3 ? "news" : "study";
}

export function openingRequest(
  mode: "study" | "news",
  context: PeerSetup["context"],
  previous?: ChatTurn,
  today = new Date().toISOString().slice(0, 10),
) {
  if (mode === "news") {
    // Never use private context or manual questions as web search seeds.
    return JSON.stringify({ today, skip: previous?.peerSource?.url });
  }
  const data = context();
  if (!hasMaterial(data))
    throw Error(
      "아직 공부 기록이 없어요. 최신 기술·논문에서 질문을 받아 보세요.",
    );
  const avoid = new Set(data.avoid);
  if (previous?.answer) avoid.add(excerpt(previous.answer, 180));
  return JSON.stringify({ ...data, avoid: [...avoid] });
}

function parseResult(raw: string): Record<string, unknown> {
  try {
    const result = JSON.parse(
      raw
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/```$/, ""),
    );
    return result && typeof result === "object" ? result : {};
  } catch {
    throw Error("응답을 읽지 못했어요. 다시 시도해 주세요.");
  }
}

function verifiedSource(
  data: Record<string, unknown>,
  opened: Set<string>,
  previous?: ChatTurn,
  now = Date.now(),
) {
  const { title, url, date } = data ?? {};
  const href = typeof url === "string" ? publicUrl(url) : "";
  const published = typeof date === "string" ? Date.parse(date) : NaN;
  if (
    !href ||
    typeof date !== "string" ||
    !opened.has(href) ||
    href === previous?.peerSource?.url ||
    !Number.isFinite(published) ||
    new Date(published).toISOString().slice(0, 10) !== date ||
    published > now ||
    now - published > 90 * 86400000 ||
    typeof title !== "string" ||
    !title.trim() ||
    title.length > 250
  )
    throw Error(
      "최근 90일 안에 공개된 원문과 날짜를 확인할 수 없어요. 다른 자료로 다시 시도해 주세요.",
    );
  return { title, url: href, date };
}

export function readResearch(
  raw: string,
  opened: Set<string>,
  previous?: ChatTurn,
  now = Date.now(),
) {
  const data = parseResult(raw);
  const source = verifiedSource(data, opened, previous, now);
  const finding = data.finding;
  if (typeof finding !== "string" || !finding.trim() || finding.length > 800)
    throw Error("원문에서 질문에 쓸 내용을 확인하지 못했어요.");
  return { ...source, finding };
}

export function readOpening(
  thread: string,
  mode: PeerMode,
  raw: string,
  opened: Set<string>,
  previous?: ChatTurn,
  now = Date.now(),
): ChatTurn {
  const invalid = Error("새로운 질문을 받지 못했어요. 다시 시도해 주세요.");
  const data = parseResult(raw);
  const answer = typeof data?.question === "string" ? data.question.trim() : "";
  const topic = typeof data?.topic === "string" ? data.topic.trim() : "";
  if (
    !answer ||
    answer.length > 400 ||
    (mode === "draft" && !/^[^?？]+[?？]$/.test(answer)) ||
    answer === previous?.answer ||
    !topic ||
    topic.length > 80
  )
    throw invalid;
  const turn: ChatTurn = {
    thread,
    id: thread + "-intro",
    peerIntro: mode,
    question: topic,
    answer,
  };
  if (mode === "news")
    turn.peerSource = verifiedSource(data, opened, previous, now);
  return turn;
}

export function directQuestion(
  thread: string,
  text: string,
): ChatTurn | undefined {
  const question = text.trim();
  if (!/[?？]$/.test(question) || question.length > 4000) return;
  return {
    thread,
    id: thread + "-intro",
    peerIntro: "direct",
    question: question.slice(0, 80),
    answer: question,
  };
}
