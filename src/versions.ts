import type { Draft } from "./model";
import { manuscriptImages } from "./blocks.ts";
import {
  citePassage,
  passage,
  quotedMessage,
  type NoteVersion,
} from "./study.ts";

type Content = Pick<Draft, "title" | "body">;

export const feedbackLimit = 16000;
export const feedbackQuestion = "지금까지 쓴 글을 읽고 피드백해 줘.";

export function feedbackRequest(
  draft: Content & Pick<Draft, "id">,
  versions: NoteVersion[] = [],
) {
  const { title, body } = draft;
  if (!body.trim() || title.length + body.length > feedbackLimit) return;
  const next = canRecord(draft, versions.at(-1))
    ? [...versions, snapshot(draft, "원고 피드백")]
    : versions;
  const images = manuscriptImages(body);
  return {
    versions: next,
    number: next.length,
    // The draft ID is only used locally to resolve images from this snapshot.
    manuscript: { title, body, ...(images.length && { id: draft.id, images }) },
  };
}

export function canRecord(draft: Content, last?: NoteVersion) {
  return (
    !!draft.body.trim() &&
    (last?.body !== draft.body || last.title !== draft.title)
  );
}

export function snapshot(
  { title, body }: Content,
  reason: string,
): NoteVersion {
  return { title, body, time: Date.now(), reason: reason.trim() || undefined };
}

// Use the immutable text displayed in the review preview, never a live editor range.
export function reviewRequest(
  version: NoteVersion,
  number: number,
  from: number,
  to: number,
) {
  const source = passage(version.body, from, to);
  if (!source.text.trim()) return;
  const citation = citePassage(version.body, source);
  const question = quotedMessage(
    citation.text,
    "v" + number + " 검토 · 이 설명에서 다시 생각해 볼 질문 하나를 짚어 줘.",
  );
  return { question, citation, fits: question.length <= 4000 };
}

// Line-level comparison. Trim unchanged ends before allocating the LCS table.
// For large rewrites show both changed blocks without quadratic work.
export function changes(before: string, after: string) {
  const a = before.split("\n"),
    b = after.split("\n");
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  while (a.length > start && b.length > start && a.at(-1) === b.at(-1)) {
    a.pop();
    b.pop();
  }
  const rows = a.length - start,
    cols = b.length - start;
  const result: { removed: string[]; added: string[] }[] = [];
  if (!rows && !cols) return result;
  if (!rows || !cols || rows * cols > 500_000) {
    return [{ removed: a.slice(start), added: b.slice(start) }];
  }
  const stride = cols + 1;
  const lcs = new Uint32Array((rows + 1) * stride);
  for (let i = rows - 1; i >= 0; i--) {
    for (let j = cols - 1; j >= 0; j--) {
      const k = i * stride + j;
      lcs[k] =
        a[start + i] === b[start + j]
          ? 1 + lcs[k + stride + 1]
          : Math.max(lcs[k + 1], lcs[k + stride]);
    }
  }
  let i = 0,
    j = 0;
  while (i < rows || j < cols) {
    if (i < rows && j < cols && a[start + i] === b[start + j]) {
      i++;
      j++;
      continue;
    }
    const removed: string[] = [],
      added: string[] = [];
    while (
      (i < rows || j < cols) &&
      (i === rows || j === cols || a[start + i] !== b[start + j])
    ) {
      const k = i * stride + j;
      if (j === cols || (i < rows && lcs[k + stride] >= lcs[k + 1]))
        removed.push(a[start + i++]);
      else added.push(b[start + j++]);
    }
    result.push({ removed, added });
  }
  return result;
}
