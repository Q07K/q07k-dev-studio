import { useLayoutEffect, useRef } from "react";
import { ChevronDown, Globe, Lightbulb, Search } from "./icons";
import type { ReplyActivity } from "./advisor";

function ActivityRow({ row, live }: { row: ReplyActivity; live: boolean }) {
  const { kind, web, summary, active } = row;
  const Icon =
    kind === "reasoning"
      ? Lightbulb
      : web?.type === "openPage"
        ? Globe
        : Search;
  const label =
    kind === "reasoning"
      ? summary
        ? "사고 요약"
        : "생각 중"
      : web?.type === "openPage"
        ? "페이지 열람"
        : web?.type === "findInPage"
          ? "페이지 내 검색"
          : "웹 검색";
  return (
    <li>
      <Icon aria-hidden="true" />
      <div>
        <div className="activityLabel">
          {label}
          {live && active && (kind === "webSearch" || summary) && (
            <span>진행 중</span>
          )}
        </div>
        {summary && (
          <div className="activityText">
            {summary.replace(/^\*\*(.+?)\*\*$/gm, "$1")}
          </div>
        )}
        {web?.type === "search" &&
          web.queries.map((query) => <div key={query}>{query}</div>)}
        {web?.type === "findInPage" && web.pattern && <div>{web.pattern}</div>}
        {web && web.type !== "search" && web.url && (
          <div className="activityUrl">{web.url}</div>
        )}
      </div>
    </li>
  );
}

export function AdvisorActivity({
  entries,
  live,
  waiting,
}: {
  entries: ReplyActivity[];
  live: boolean;
  waiting: boolean;
}) {
  const list = useRef<HTMLOListElement>(null);
  const follow = useRef(true);
  useLayoutEffect(() => {
    const el = list.current;
    if (el && follow.current && live) el.scrollTop = el.scrollHeight;
  }, [entries, live]);
  const webCount = entries.filter((row) => row.kind === "webSearch").length;
  const info = [
    entries.some((row) => row.summary) && "사고 요약",
    webCount > 0 && `웹 활동 ${webCount}건`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <details className="advisorActivity" open={waiting}>
      <summary>
        진행 내역
        {info && <span>{info}</span>}
        <ChevronDown aria-hidden="true" />
      </summary>
      <ol
        ref={list}
        aria-live="off"
        onScroll={({ currentTarget: el }) => {
          follow.current =
            el.scrollHeight - el.clientHeight - el.scrollTop < 16;
        }}
      >
        {entries.map((row) => (
          <ActivityRow key={row.kind + "/" + row.id} row={row} live={live} />
        ))}
      </ol>
    </details>
  );
}
