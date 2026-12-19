import { MapMode, type Transaction } from "@codemirror/state";
import { invertedEffects } from "@codemirror/commands";
import { movedBlocks } from "./blocks.ts";
import { feedbackRange, type FeedbackQuote } from "./feedback.ts";
import {
  bodyRevision,
  citationPosition,
  locate,
  position,
  type Citation,
  type Passage,
  type QuestionInput,
  type Study,
} from "./study.ts";

export const undoBlockMoves = invertedEffects.of((tr) =>
  tr.effects
    .filter((e) => e.is(movedBlocks))
    .map((e) =>
      movedBlocks.of(
        e.value.map(({ from, to, dest }) => ({
          from: dest,
          to: dest + to - from,
          dest: from,
        })),
      ),
    ),
);

// Apply each transaction in order. A later insert must never revive an
// original range lost in an earlier transaction, even in the same view update.
export function trackPassages(study: Study, tr: Transaction): Study {
  if (!tr.docChanged) return study;
  const after = tr.newDoc.toString();
  const next = {
    ...study,
    finishedAt: undefined,
    position: position(after, tr.newSelection.main.head),
  };
  if (
    !study.questions.length &&
    !study.pending &&
    !study.chat?.length &&
    !study.citations &&
    !study.threadDrafts
  )
    return next;
  const before = tr.startState.doc.toString();
  const revision = bodyRevision(after);
  const moves = tr.effects.find((e) => e.is(movedBlocks))?.value;

  function map(source: Passage, start: number): Passage {
    if (source.anchor === null) return source;
    if (start >= 0) {
      const end = start + source.text.length;
      const block = moves?.find((m) => m.from <= start && end <= m.to);
      // Exclude insertions on either boundary. A deleted boundary has no
      // successor unless the editor explicitly moved the enclosing block.
      const at = block
        ? block.dest + start - block.from
        : tr.changes.mapPos(start, 1, MapMode.TrackAfter);
      const to = block
        ? block.dest + end - block.from
        : tr.changes.mapPos(end, -1, MapMode.TrackBefore);
      if (
        at !== null &&
        to !== null &&
        to - at === source.text.length &&
        after.startsWith(source.text, at)
      )
        return { ...source, anchor: { at, revision } };
    }
    return { ...source, anchor: null };
  }

  function question<T extends QuestionInput>(q: T): T {
    return { ...q, source: map(q.source, locate(before, q.source)) };
  }
  function quoted<T extends { citations?: Citation[] }>(item: T): T {
    if (!item.citations?.length) return item;
    return {
      ...item,
      citations: item.citations.map((c) =>
        !c.source || c.sourceTurn
          ? c
          : { ...c, source: map(c.source, citationPosition(before, c)) },
      ),
    };
  }
  next.questions = study.questions.map(question);
  if (study.pending) next.pending = question(study.pending);
  function trackFeedback(source: FeedbackQuote): FeedbackQuote {
    const target = feedbackRange(before, source);
    const { edited, ...original } = source;
    const detached = { ...original, anchor: null };
    if (!target) return detached;
    const { from: start, to: end } = target;
    const block = moves?.find((m) => m.from <= start && end <= m.to);
    let from = tr.changes.mapPos(start, 1);
    let to = tr.changes.mapPos(end, -1);
    if (start === end) {
      // Clearing a line and typing its replacement can arrive as two edits.
      // Accept only immediate typing or undo at the same empty line.
      if (!tr.isUserEvent("input.type") && !tr.isUserEvent("undo"))
        return detached;
      from = tr.changes.mapPos(start, -1);
      to = tr.changes.mapPos(end, 1);
      if (after.slice(from, to).includes("\n")) return detached;
    } else if (block) {
      from = block.dest + start - block.from;
      to = from + end - start;
    } else if (tr.changes.touchesRange(start, end)) {
      const line = tr.startState.doc.lineAt(start);
      // A replacement may include more than the quote. Follow the inserted
      // text, but never assign a deleted paragraph to a neighbouring one.
      let removed = false;
      tr.changes.iterChangedRanges((a, b, c, d) => {
        if (a === b) {
          if (
            edited &&
            a === end &&
            tr.isUserEvent("input.type") &&
            !after.slice(c, d).includes("\n")
          )
            to = d;
          return;
        }
        if (b <= start || a >= end) return;
        if (a <= line.from && b >= line.to && (a < line.from || b > line.to))
          removed = true;
        if (a <= start) from = c;
        if (b >= end) to = d;
      });
      if (removed) return detached;
      // Deleting only the quoted words still leaves a paragraph to review.
      if (!after.slice(from, to).trim()) {
        from = tr.changes.mapPos(line.from, 1);
        to = tr.changes.mapPos(line.to, -1);
        if (from === to && !tr.newDoc.lineAt(from).length)
          return { ...detached, edited: { from, to, revision } };
      }
    }
    if (from >= to || !after.slice(from, to).trim()) return detached;
    if (to - from === source.text.length && after.startsWith(source.text, from))
      return { ...original, anchor: { at: from, revision } };
    return { ...detached, edited: { from, to, revision } };
  }
  if (study.chat)
    next.chat = study.chat.map((turn) => {
      if (turn.feedbackLines)
        return {
          ...turn,
          feedbackLines: turn.feedbackLines.map(trackFeedback),
        };
      if (turn.feedbackLinks?.length)
        return {
          ...turn,
          feedbackLinks: turn.feedbackLinks.map((link) => ({
            ...link,
            source: trackFeedback(link.source),
          })),
        };
      return quoted(turn);
    });
  if (study.threadDrafts)
    next.threadDrafts = Object.fromEntries(
      Object.entries(study.threadDrafts).map(([key, draft]) => [
        key,
        quoted(draft),
      ]),
    );
  return quoted(next);
}
