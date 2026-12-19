import {
  locate,
  passage,
  type ChatTurn,
  type NoteVersion,
  type Passage,
} from "./study.ts";

export type FeedbackLink = { part: number; source: Passage };
export type FeedbackPin = {
  key: string;
  at: number;
  text: string;
  part: number;
  label: string;
};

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
  if (!parts.length) {
    parts.push({ title: "원고 피드백", body: answer });
    intro = "";
  }
  const first = Math.max(
    0,
    parts.findIndex((p) => /^(?:가장\s*)?먼저|^우선\s*수정/.test(p.title)),
  );
  return { intro: intro.trim(), parts, first };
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
      const source = passage(original, at, at + text.length);
      if (turn.feedbackLines) {
        const row = turn.feedbackLines.find((l) => l.start === lineStart);
        source.anchor =
          row?.anchor && at + text.length <= row.start + row.text.length
            ? { ...row.anchor, at: row.anchor.at + at - row.start }
            : null;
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
  return turn.feedbackLinks.flatMap(({ part, source }, i) => {
    const at = locate(body, source);
    if (at < 0 || !parts[part] || turn.feedbackDone?.includes(part)) return [];
    return [
      {
        key: "feedback/" + turn.id + "/" + i,
        at,
        text: source.text,
        part,
        label: parts[part].title,
      },
    ];
  });
}
