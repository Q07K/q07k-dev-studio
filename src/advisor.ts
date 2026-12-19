type Activity = "reasoning" | "webSearch";

type WebAction =
  | { type: "search"; queries: string[] }
  | { type: "openPage"; url: string | null }
  | { type: "findInPage"; url: string | null; pattern: string | null };

export type ReplyActivity = {
  id: string;
  kind: Activity;
  active: boolean;
  web?: WebAction;
  summary?: string;
};

export type AdvisorEvent =
  | { type: "initialized" | "ready" | "prepared" }
  | {
      type: "activity";
      kind: Activity;
      id: string;
      active: boolean;
      web?: WebAction;
      summary?: string[];
    }
  | { type: "summary"; id: string; index: number; text: string }
  | { type: "delta"; text: string; reset: boolean };

export type AdvisorStream = {
  startedAt: number;
  text: string;
  status: string;
  entries: ReplyActivity[];
};

// Keep details available while the turn is in memory, never in the saved journal.
const sessionLog = new WeakMap<AdvisorTiming, ReplyActivity[]>();
export function replyActivities(timing: AdvisorTiming) {
  return sessionLog.get(timing);
}

// Milestones are relative to Send. Tool durations can overlap these intervals.
export type AdvisorTiming = {
  prepared?: boolean;
  initializedMs?: number;
  readyMs?: number;
  firstTextMs?: number;
  reasoningMs?: number;
  searchMs?: number;
  totalMs: number;
};

// Parallel items of the same kind count as one continuous interval.
function activityClock() {
  const ids = new Set<string>();
  let start = 0;
  let duration: number | undefined;
  return {
    update(id: string, active: boolean, now: number) {
      if (active) {
        if (!ids.size) start = now;
        ids.add(id);
      } else if (ids.delete(id) && !ids.size) {
        duration = (duration ?? 0) + now - start;
      }
    },
    elapsed: (now: number) =>
      ids.size ? (duration ?? 0) + now - start : duration,
  };
}

export function trackReply(startedAt: number) {
  const activities = { reasoning: activityClock(), webSearch: activityClock() };
  const items = new Map<string, ReplyActivity>();
  const sections = new Map<string, Map<number, string>>();
  let entries: ReplyActivity[] = [];
  function record(item: ReplyActivity) {
    items.set(item.kind + "/" + item.id, item);
    entries = [...items.values()].filter(
      (row) => row.kind === "webSearch" || row.active || row.summary,
    );
  }
  let initializedMs: number | undefined;
  let prepared = false;
  let readyMs: number | undefined;
  let firstTextMs: number | undefined;
  let text = "";
  const elapsed = (now: number) => Math.round(now - startedAt);
  function snapshot(): AdvisorStream {
    const status = text
      ? "답변 작성 중"
      : readyMs === undefined
        ? "답변 준비 중"
        : "답변 대기 중";
    return { startedAt, status, text, entries };
  }
  return {
    snapshot,
    receive(event: AdvisorEvent, now: number) {
      const ms = elapsed(now);
      switch (event.type) {
        case "initialized":
          initializedMs ??= ms;
          break;
        case "prepared":
        case "ready":
          prepared = event.type === "prepared";
          readyMs ??= ms;
          break;
        case "activity": {
          const { id, kind, active } = event;
          activities[kind].update(id, active, ms);
          const prior = items.get(kind + "/" + id);
          if (kind === "webSearch") {
            record({ id, kind, active, web: event.web ?? prior?.web });
          } else {
            const completed = event.summary?.join("\n\n").trim();
            record({ id, kind, active, summary: completed || prior?.summary });
            if (!active) sections.delete(id);
          }
          break;
        }
        case "summary": {
          const { id, index } = event;
          if (items.get("reasoning/" + id)?.active === false) break;
          const parts = sections.get(id) ?? new Map<number, string>();
          sections.set(id, parts);
          parts.set(index, (parts.get(index) ?? "") + event.text);
          const summary = [...parts]
            .sort(([a], [b]) => a - b)
            .map(([, part]) => part)
            .join("\n\n")
            .trim();
          record({ id, kind: "reasoning", active: true, summary });
          break;
        }
        case "delta":
          if (event.reset) text = "";
          if (text || event.text.trim()) {
            firstTextMs ??= ms;
            text += event.text;
          }
      }
      return snapshot();
    },
    finish(now: number, answered: boolean): AdvisorTiming {
      const totalMs = elapsed(now);
      const timing: AdvisorTiming = {
        ...(prepared && { prepared: true }),
        initializedMs,
        readyMs,
        firstTextMs: firstTextMs ?? (answered ? totalMs : undefined),
        reasoningMs: activities.reasoning.elapsed(totalMs),
        searchMs: activities.webSearch.elapsed(totalMs),
        totalMs,
      };
      const finished = entries.filter(
        (row) => !row.active || row.summary || row.web,
      );
      if (finished.length) sessionLog.set(timing, finished);
      return timing;
    },
  };
}
