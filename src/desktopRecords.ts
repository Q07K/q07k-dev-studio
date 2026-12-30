import type { Draft, Journal, Note } from "./model";
import { mainThread, isPeerThread, type ChatTurn } from "./study.ts";

export type Target = { id: string; thread?: string; library?: boolean };
export type DesktopRecord = Target & {
  title: string;
  text: string;
  time: number;
  peer?: boolean;
  turns?: ChatTurn[];
  // Only present while Studio owns a live request. Never saved in the journal.
  pending?: { request: string; text: string };
};
export type DesktopChange = {
  id: string;
  thread: string;
  progress?: { request: string; text: string };
};
export type DesktopQuestion = {
  request: string;
  target?: Target;
  question: string;
  image?: string;
  peer: boolean;
};
export type DesktopAction =
  | { kind: "find"; term: string; chats: boolean }
  | { kind: "read"; target: Target }
  | { kind: "open"; target?: Target }
  | { kind: "memo"; text: string }
  | { kind: "send"; input: DesktopQuestion }
  | { kind: "stop"; request: string }
  | { kind: "source"; url: string };
export const desktopChannel = "studio-advisor-v1";

// Search the same in-memory snapshots the editor uses, including pending saves.
// Only send previews for lists. A full record crosses windows on selection.
export function desktopRecords(
  drafts: Draft[],
  notes: Note[],
  journal: Journal,
  query: Extract<DesktopAction, { kind: "find" | "read" }>,
): DesktopRecord[] {
  const target = query.kind === "read" ? query.target : null;
  const term = query.kind === "find" ? query.term.trim().toLowerCase() : "";
  const chats = query.kind === "find" && query.chats;
  const out: DesktopRecord[] = [];
  function add(item: DesktopRecord) {
    if (
      target &&
      (item.id !== target.id ||
        item.thread !== target.thread ||
        !!item.library !== !!target.library)
    )
      return;
    if (target) {
      out.push(item);
      return;
    }
    const at = item.text.toLowerCase().indexOf(term);
    if (at < 0 && !item.title.toLowerCase().includes(term)) return;
    const start = Math.max(0, at - 24);
    out.push({
      ...item,
      turns: undefined,
      text: item.text.slice(start, start + 128),
    });
  }
  for (const d of drafts) {
    if (target && d.id !== target.id) continue;
    const title = d.title || "제목 없는 노트";
    if (!chats) add({ id: d.id, title, text: d.body, time: d.time });
    const threads = new Map<string, ChatTurn[]>();
    for (const t of journal.studies?.[d.id]?.chat ?? []) {
      const key = t.thread ?? mainThread;
      if (!threads.has(key)) threads.set(key, []);
      threads.get(key)!.push(t);
    }
    for (const [thread, turns] of threads) {
      const last = turns.at(-1)!;
      add({
        id: d.id,
        thread,
        peer: isPeerThread(thread),
        title: turns[0].question.slice(0, 72) || title,
        text: turns
          .map((t) => [t.question, t.answer || t.error].join(" "))
          .reverse()
          .join(" "),
        turns,
        time: last.time ?? d.time,
      });
    }
  }
  if (!chats)
    for (const n of notes)
      add({
        id: n.id,
        library: true,
        title: n.title,
        text: n.body,
        time: Date.parse(n.date) || 0,
      });
  return out.sort((a, b) => b.time - a.time).slice(0, 60);
}

export function desktopDraft(
  text: string,
  memo: boolean,
  id: string,
  now: number,
): Draft {
  return {
    id,
    refs: [],
    time: now,
    created: now,
    title: text.trim().split(/\r?\n/)[0].slice(0, 62) || "Advisor 대화",
    body: memo ? text : "",
  };
}
