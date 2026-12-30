import type { Draft, Journal } from "./model";
import { bodyRevision, splitQuote, type ChatTurn } from "./study.ts";
import { article, type Topic } from "./topics.ts";

export type Material = {
  key: string;
  kind: string;
  label: string;
  text: string;
  time: number;
  draft?: string;
  topic?: string;
  question?: string;
  reply?: string;
};
export function materials(drafts: Draft[], j: Journal) {
  const out: Material[] = [];
  function add(m: Material) {
    if (m.text.trim()) out.push(m);
  }
  function turns(parent: Material, list: ChatTurn[] = []) {
    for (const turn of list) {
      const base = {
        ...parent,
        key: parent.key + "/turn/" + turn.id,
        time: turn.time ?? parent.time,
      };
      if (!turn.peerIntro && !turn.reviewVersion && !turn.feedbackVersion)
        add({
          ...base,
          kind: "대화",
          text: splitQuote(turn).prompt,
          reply: turn.answer,
        });
      const text = turn.reflection?.text || turn.savedReply;
      if (text) add({ ...base, key: base.key + "/own", kind: "내 설명", text });
    }
  }
  for (const t of j.topics ?? [])
    for (const q of t.questions) {
      const m = {
        key: "topic/" + t.id + "/" + q.id,
        kind: "질문",
        label: t.title,
        topic: t.id,
        question: q.id,
        text: q.title,
        time: q.at,
      };
      if (!q.chat?.some((c) => c.question.trim() === q.title.trim())) add(m);
      if (q.note.trim())
        add({ ...m, key: m.key + "/note", kind: "학습 메모", text: q.note });
      turns(m, q.chat);
    }
  for (const d of drafts) {
    const m = {
      key: "draft/" + d.id,
      kind: "메모·원고",
      draft: d.id,
      label: d.title || "제목 없는 글",
      text: d.body,
      time: d.time,
    };
    add(m);
    const study = j.studies?.[d.id];
    turns(m, study?.chat);
    for (const x of study?.questions ?? []) {
      const note = {
        ...m,
        key: m.key + "/q/" + x.id,
        kind: "구절 메모",
        text: x.text,
        time: x.time,
      };
      add(note);
      if (x.answer)
        add({
          ...note,
          key: note.key + "/answer",
          kind: "내 설명",
          text: x.answer,
          time: x.answeredAt ?? x.time,
        });
    }
    for (const x of study?.milestones ?? [])
      add({
        ...m,
        key: m.key + "/m/" + x.time,
        kind: x.kind,
        text: x.text,
        time: x.time,
      });
    if (study?.origin?.conclusion)
      add({
        ...m,
        key: m.key + "/result",
        kind: "내 설명",
        text: study.origin.conclusion,
      });
  }
  for (const h of j.history) {
    const m = {
      key: "history/" + h.id,
      kind: "복습 질문",
      label: "혼자 복습",
      text: h.prompt.text,
      time: h.time,
    };
    add(m);
    if (h.body)
      add({ ...m, key: m.key + "/body", kind: "내 설명", text: h.body });
  }
  return out.sort((a, b) => b.time - a.time);
}

export type Part = "opening" | "official" | "view" | "example" | "end";
export const names: Record<Part, string> = {
  opening: "첫 문장",
  official: "공식 설명",
  view: "내 견해",
  example: "가정과 예시",
  end: "결론",
};
export type Suggestion = {
  focus: string;
  opening: string;
  view: string;
  end: string;
  later: string;
};
export type Weave = {
  id: string;
  target?: string;
  topic?: string;
  plan?: string;
  keys: string[];
  step: number;
  focus: string;
  title: string;
  sections: Record<Part, string>;
  url: string;
  source: string;
  quote: string;
  confirmed: boolean;
  proof: boolean;
  example: boolean;
  at?: number;
  revision?: string;
  guide?: Suggestion;
  findings?: string;
  claim?: string;
  heading: string;
};
export function startWeave(id: string, target?: string): Weave {
  return {
    id,
    target,
    keys: [],
    step: 0,
    focus: "",
    title: "",
    heading: "",
    sections: { opening: "", official: "", view: "", example: "", end: "" },
    url: "",
    source: "",
    quote: "",
    confirmed: false,
    proof: false,
    example: false,
  };
}
export function parts(w: Weave): Part[] {
  const order: Part[] = w.target
    ? ["official", "view", "example"]
    : ["opening", "official", "view", "example", "end"];
  return order.filter(
    (p) => (p !== "official" || w.proof) && (p !== "example" || w.example),
  );
}
export function sourceUrl(input: string) {
  try {
    const u = new URL(input.trim());
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      !u.hostname.includes(".") ||
      /^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) ||
      u.hostname.replace(/\.$/, "").endsWith(".localhost")
    )
      return "";
    return u.href.replaceAll("(", "%28").replaceAll(")", "%29");
  } catch {
    return "";
  }
}
export function sectionText(w: Weave, key: Part) {
  const text = w.sections[key].trim();
  if (key === "official" && text && sourceUrl(w.url)) {
    const label = (w.source.trim() || new URL(w.url).hostname).replace(
      /[\[\]\\\r\n]/g,
      " ",
    );
    return text + " [출처 · " + label + "](" + sourceUrl(w.url) + ")";
  }
  return text;
}
export function insertions(body: string) {
  // Offer whole Markdown block boundaries, never a line within a code fence.
  const result = [{ at: body.length, label: "원고 끝" }];
  let fence = "",
    at = 0;
  for (const line of body.split("\n")) {
    const match = /^ {0,3}(\x60{3,}|~{3,})/.exec(line)?.[1];
    if (match) {
      if (!fence) fence = match;
      else if (match.startsWith(fence) && line.trim() === match) fence = "";
    }
    at += line.length;
    if (
      !fence &&
      line.trim() &&
      at < body.length &&
      body.slice(at).trim() &&
      (/^\n[ \t]*\n/.test(body.slice(at)) || /^\n#{1,6} /.test(body.slice(at)))
    )
      result.push({ at, label: "문단 뒤 · " + line.trim().slice(0, 65) });
    at++;
  }
  return result;
}
export function weaveError(w: Weave, d?: Draft) {
  if (w.target && d?.id !== w.target)
    return "이어 쓸 원고를 찾을 수 없어요. 휴지통을 확인하세요.";
  if (
    w.at !== undefined &&
    (!d ||
      w.revision !== bodyRevision(d.body) ||
      w.at < 0 ||
      w.at > d.body.length)
  )
    return "원고가 달라졌어요. 넣을 위치를 다시 골라 주세요.";
  if (!w.target && !w.title.trim()) return "글의 제목을 적어 주세요.";
  for (const p of parts(w))
    if (!w.sections[p].trim()) return names[p] + " 내용을 적어 주세요.";
  if (w.proof && (!sourceUrl(w.url) || !w.confirmed))
    return "공식 설명의 HTTPS 원문과 적용 범위를 확인해 주세요.";
  return "";
}
export function assemble(w: Weave, d?: Draft) {
  const old = d?.body ?? "",
    at = w.at ?? old.length;
  const before = old.slice(0, at),
    after = old.slice(at);
  const text = [
    w.heading.trim() ? "## " + w.heading.trim() : "",
    ...parts(w).map((p) => sectionText(w, p)),
  ]
    .filter(Boolean)
    .join("\n\n");
  const left = before
    ? before.endsWith("\n\n")
      ? ""
      : before.endsWith("\n")
        ? "\n"
        : "\n\n"
    : "";
  const right = after
    ? after.startsWith("\n\n")
      ? ""
      : after.startsWith("\n")
        ? "\n"
        : "\n\n"
    : "";
  const insert = left + text + right;
  return {
    at,
    insert,
    body: before + insert + after,
    head: at + left.length + text.length,
  };
}
export function connectWeave(
  t: Topic,
  w: Weave,
  d: Draft,
  selected: Material[],
) {
  const refs = selected
    .filter((m) => m.topic === t.id)
    .flatMap((m) => (m.question ? [m.question] : []));
  const existing =
    t.plans.find((p) => p.draft === d.id) ??
    t.plans.find((p) => p.id === w.plan && !p.draft);
  if (!refs.length && !existing) return t;
  const plan = existing
    ? {
        ...existing,
        draft: d.id,
        refs: [...new Set([...existing.refs, ...refs])],
      }
    : article(d.title, [...new Set(refs)], d.id);
  return {
    ...t,
    plan: plan.id,
    plans: existing
      ? t.plans.map((p) => (p.id === plan.id ? plan : p))
      : [...t.plans, plan],
  };
}

export function guideRequest(selected: Material[], draft?: Draft, at?: number) {
  const limit = Math.max(40, Math.floor(2800 / Math.max(1, selected.length)));
  const context = draft
    ? draft.body.slice(Math.max(0, (at ?? draft.body.length) - 530), at)
    : "";
  return [
    "선택한 질문, 메모, 발언에서 기술 글 한 편이 답할 질문을 찾아. 독자가 작성자에게 물어볼 말로, 자료에 실제로 있는 조건과 판단 차이를 담아. 본문을 쓰거나 작성자가 하지 않은 판단을 지어내지 마. 아래 JSON만 출력해.",
    '{"focus":"핵심 질문 하나","opening":"첫 사례를 꺼낼 질문","view":"생각이 바뀐 이유를 물을 질문","end":"결론과 한계를 물을 질문","later":"이번 글에서 분리할 질문 또는 빈 문자열"}',
    context && "이어 쓸 문단 직전: " + context,
    ...selected.map(
      (m, i) =>
        i +
        1 +
        ". " +
        m.kind +
        " · " +
        m.text.slice(0, limit) +
        (m.text.length > limit ? "…" : ""),
    ),
  ]
    .filter(Boolean)
    .join("\n");
}
export function parseGuide(raw: string): Suggestion {
  const g = JSON.parse(
    raw
      .trim()
      .replace(/^\x60{3}(?:json)?\s*/i, "")
      .replace(/\s*\x60{3}$/, ""),
  );
  if (
    !["focus", "opening", "view", "end", "later"].every(
      (key) =>
        typeof g?.[key] === "string" &&
        g[key].length <= 500 &&
        (key === "later" || g[key].trim()),
    )
  )
    throw Error(
      "글감 제안을 읽을 수 없어요. 다시 시도하거나 직접 질문을 적어 주세요.",
    );
  return {
    focus: g.focus,
    opening: g.opening,
    view: g.view,
    end: g.end,
    later: g.later,
  };
}
