import {
  bodyRevision,
  locate,
  passage,
  type ChatTurn,
  type NoteVersion,
  type Passage,
} from "./study.ts";

// The reviewed quote stays immutable. Only feedback can follow a rewrite.
export type FeedbackQuote = Passage & {
  edited?: { from: number; to: number; revision: string };
};
export type FeedbackLink = { part: number; source: FeedbackQuote };
export type FeedbackTarget = { at: number; text: string };
export type FeedbackPin = FeedbackTarget & {
  turn: ChatTurn;
  part: number;
  label: string;
  preview: string;
};
export type FeedbackPinGroup = FeedbackTarget & {
  key: string;
  choices: FeedbackPin[];
};

export function feedbackRange(body: string, quote: FeedbackQuote) {
  if (!quote.edited) {
    const from = locate(body, quote);
    return from < 0 ? undefined : { from, to: from + quote.text.length };
  }
  const { from, to, revision } = quote.edited;
  if (
    revision !== bodyRevision(body) ||
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    from > to ||
    to > body.length
  )
    return;
  return { from, to };
}

export function feedbackTarget(
  body: string,
  quote: FeedbackQuote,
): FeedbackTarget | undefined {
  const range = feedbackRange(body, quote);
  if (!range || range.from === range.to) return;
  return { at: range.from, text: body.slice(range.from, range.to) };
}

// Keep the assistant's original Markdown intact for history and follow-up questions.
export function feedbackParts(answer: string) {
  const parts: { title: string; body: string }[] = [];
  let intro = "",
    fence = "";
  for (const line of answer.split(/\r?\n/)) {
    const edge = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (edge) {
      if (!fence) fence = edge[1];
      else if (edge[1].startsWith(fence) && !edge[2].trim()) fence = "";
    }
    const heading = !fence && line.match(/^##\s+(.+?)\s*$/);
    if (heading) {
      parts.push({
        title: heading[1].replace(/^\d+[.)]\s*/, "").replace(/\*\*/g, ""),
        body: "",
      });
    } else if (parts.length) parts[parts.length - 1].body += line + "\n";
    else intro += line + "\n";
  }
  const hasHeadings = parts.length > 0;
  if (!hasHeadings && /^\[수정 없음\](?:\r?\n|$)/.test(answer.trim())) {
    return {
      intro: answer.trim().slice("[수정 없음]".length).trim(),
      parts,
      first: 0,
      hasHeadings,
    };
  }
  if (!hasHeadings) {
    parts.push({ title: "원고 피드백", body: answer });
    intro = "";
  }
  const first = Math.max(
    0,
    parts.findIndex((p) => /^(?:가장\s*)?먼저|^우선\s*수정/.test(p.title)),
  );
  return { intro: intro.trim(), parts, first, hasHeadings };
}

export function feedbackProgress(answer: string, checked: number[] = []) {
  const review = feedbackParts(answer);
  const order = review.parts.map((_, i) => i);
  if (review.first) order.unshift(...order.splice(review.first, 1));
  const remaining = order.filter((i) => !checked.includes(i));
  return { ...review, order, remaining, checked };
}

export function latestReview(turns: ChatTurn[] = []) {
  return turns.findLast((t) => t.feedbackVersion && t.answer);
}

export function recheckQuestion(title: string, body: string) {
  return (
    "이전 검토의 다음 항목만 현재 원고에서 다시 확인해 줘. 해소됐다면 추가 수정 없이 마쳐 줘.\n\n" +
    (title + "\n" + body).trim().slice(0, 3800)
  );
}

// Count review items, including those with no live quote or multiple pins.
// A draft with no replies yet is distinct from a fully checked draft.
export function draftFeedbackRemaining(turns: ChatTurn[] = []) {
  let count: number | undefined;
  for (const turn of turns) {
    if (!turn.feedbackVersion || !turn.answer) continue;
    const { remaining } = feedbackProgress(turn.answer, turn.feedbackDone);
    count = (count ?? 0) + remaining.length;
  }
  return count;
}

// Track lines while an answer is streaming, including edits in other open threads.
export function pendingLines(body: string) {
  return Array.from(body.matchAll(/[^\r\n]+/g), (m) =>
    passage(body, m.index!, m.index! + m[0].length),
  );
}

function quotes(markdown: string, original: string) {
  const candidates = [...markdown.matchAll(/^>[ \t]*([^\n]+)/gm)].map((m) =>
    m[1].trim(),
  );
  if (candidates.length) return candidates;
  // Older replies sometimes quote inline or name the first cell of a table.
  const inline = [...markdown.matchAll(/[“‘"`]([^”’"`\n]{4,160})[”’"`]/g)].map(
    (m) => m[1],
  );
  if (inline.some((text) => original.includes(text))) return inline;
  const terms = original.split("\n").flatMap((line) => {
    const cell = line.match(/^\s*\|?\s*([^|\t]{4,60}?)(?:\t|\|)/)?.[1].trim();
    return cell && /[A-Za-z]/.test(cell) && markdown.includes(cell)
      ? [cell]
      : [];
  });
  return terms.sort((a, b) => b.length - a.length).slice(0, 1);
}

export function linkFeedback(
  turn: ChatTurn,
  versions: NoteVersion[] = [],
): ChatTurn {
  if (!turn.feedbackVersion || turn.feedbackLinks) return turn;
  const original = versions[turn.feedbackVersion - 1]?.body;
  if (!turn.answer || !original) return { ...turn, feedbackLines: undefined };
  const links: FeedbackLink[] = [];
  const { parts } = feedbackParts(turn.answer);
  for (const [part, item] of parts.entries()) {
    const seen = new Set<number>();
    for (const text of quotes(item.body, original)) {
      const at = original.indexOf(text);
      if (text.length < 3 || at < 0 || original.indexOf(text, at + 1) !== -1)
        continue;
      const lineStart = original.lastIndexOf("\n", at - 1) + 1;
      if (seen.has(lineStart)) continue;
      seen.add(lineStart);
      const source: FeedbackQuote = passage(original, at, at + text.length);
      if (turn.feedbackLines) {
        const row = turn.feedbackLines.find((l) => l.start === lineStart);
        source.anchor =
          row?.anchor && at + text.length <= row.start + row.text.length
            ? { ...row.anchor, at: row.anchor.at + at - row.start }
            : null;
        if (row?.edited) source.edited = row.edited;
      }
      links.push({ part, source });
    }
  }
  return { ...turn, feedbackLines: undefined, feedbackLinks: links };
}

export function feedbackPins(
  turn: ChatTurn | undefined,
  body: string,
): FeedbackPin[] {
  if (!turn?.answer || !turn.feedbackLinks?.length) return [];
  const { parts } = feedbackParts(turn.answer);
  return turn.feedbackLinks.flatMap(({ part, source }) => {
    const target = feedbackTarget(body, source);
    if (!target || !parts[part] || turn.feedbackDone?.includes(part)) return [];
    return [
      {
        turn,
        ...target,
        part,
        label: parts[part].title,
        preview: parts[part].body.replace(/^>.*$/gm, "").trim(),
      },
    ];
  });
}

// One gutter button per logical line. Each choice retains its exact quote,
// even when one review includes a heading number and another omits it.
export function groupFeedbackPins(body: string, turns: ChatTurn[] = []) {
  const groups = new Map<number, FeedbackPinGroup>();
  for (let i = turns.length - 1; i >= 0; i--) {
    const turn = turns[i];
    if (!turn.feedbackVersion) continue;
    for (const pin of feedbackPins(turn, body)) {
      const { at, text } = pin;
      const line = body.lastIndexOf("\n", at - 1) + 1;
      const group = groups.get(line);
      if (!group) {
        groups.set(line, { key: `feedback/${line}`, at, text, choices: [pin] });
        continue;
      }
      const end = Math.max(group.at + group.text.length, at + text.length);
      group.at = Math.min(group.at, at);
      group.text = body.slice(group.at, end);
      if (
        !group.choices.some(
          (item) => item.turn.id === turn.id && item.part === pin.part,
        )
      )
        group.choices.push(pin);
    }
  }
  return [...groups.values()].sort((a, b) => a.at - b.at);
}
