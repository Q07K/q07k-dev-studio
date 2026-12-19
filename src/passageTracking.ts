import { MapMode, type Transaction } from "@codemirror/state";
import { invertedEffects } from "@codemirror/commands";
import { movedBlocks } from "./blocks.ts";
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
  const track = (source: Passage) => map(source, locate(before, source));
  if (study.chat)
    next.chat = study.chat.map((turn) => {
      if (turn.feedbackLines)
        return { ...turn, feedbackLines: turn.feedbackLines.map(track) };
      if (turn.feedbackLinks?.length)
        return {
          ...turn,
          feedbackLinks: turn.feedbackLinks.map((link) => ({
            ...link,
            source: track(link.source),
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
