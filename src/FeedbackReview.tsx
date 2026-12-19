import { Fragment, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUpLeft, Check, Circle, CircleCheck, ChevronRight } from "./icons";
import {
  feedbackProgress,
  feedbackTarget,
  type FeedbackTarget,
} from "./feedback";
import type { ChatTurn } from "./study";
import { Markdown } from "./Markdown";
import { Button } from "./ui";
import "./feedback.css";

export function FeedbackReview({
  turn,
  body,
  initial,
  source,
  jump,
  done,
  version,
  original,
}: {
  original?: string;
  turn: ChatTurn;
  body: string;
  initial?: number;
  source: (url: string) => void;
  jump: (part: number, target: FeedbackTarget) => void;
  done: (parts: number[]) => void;
  version: () => void;
}) {
  const { intro, parts, first, checked, order, remaining } = useMemo(
    () => feedbackProgress(turn.answer!, turn.feedbackDone),
    [turn.answer, turn.feedbackDone],
  );
  const [active, setActive] = useState(initial ?? remaining[0] ?? first);
  const [all, setAll] = useState(false);
  const [visiting, setVisiting] = useState(initial !== undefined);
  const current = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!visiting || all) return;
    const frame = requestAnimationFrame(() => {
      current.current?.focus({ preventScroll: true });
      current.current?.scrollIntoView({ block: "start" });
      setVisiting(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [active, visiting, all]);
  function choose(part: number) {
    setVisiting(true);
    setAll(false);
    setActive(part);
  }
  return (
    <div className="feedbackReview">
      {intro && <Markdown body={intro} source={source} />}
      <div className="feedbackSummary">
        <strong>이 답변 · 남은 피드백 {remaining.length}개</strong>
        {parts.length > 1 && (
          <Button size="sm" aria-pressed={all} onClick={() => setAll(!all)}>
            {all ? "항목별 보기" : "전체 보기"}
          </Button>
        )}
      </div>
      {!all && parts.length > 1 && (
        <nav aria-label="피드백 항목">
          {order.map((i) => (
            <button
              key={i}
              aria-pressed={active === i}
              onClick={() => choose(i)}
            >
              {checked.includes(i) ? (
                <CircleCheck />
              ) : i === first ? (
                <b>1순위</b>
              ) : (
                <Circle />
              )}
              <span>{parts[i].title}</span>
            </button>
          ))}
        </nav>
      )}
      {(all ? parts.map((_, i) => i) : [active]).map((i) => {
        const links =
          turn.feedbackLinks?.filter((link) => link.part === i) ?? [];
        const next = remaining.find((p) => p !== i);
        return (
          <section
            key={i}
            data-feedback-part={i}
            tabIndex={-1}
            className="feedbackPart"
            ref={i === active ? current : undefined}
          >
            <h3>{parts[i].title}</h3>
            {links.map(({ source: quote }, index) => {
              const target = feedbackTarget(body, quote);
              return (
                <Fragment key={index}>
                  {target && (
                    <button
                      className="feedbackJump"
                      onClick={() => jump(i, target)}
                      title={target.text}
                    >
                      <ArrowUpLeft />
                      <span>{target.text}</span>
                      <b>{quote.edited ? "수정한 구절로" : "원고로"}</b>
                    </button>
                  )}
                  {(!target || quote.edited) && (
                    <details>
                      <summary
                        className="feedbackJump stale"
                        title={quote.text}
                      >
                        <span>{quote.text}</span>
                        <b>변경됨 · v{turn.feedbackVersion} 보기</b>
                      </summary>
                      <div className="feedbackExcerpt">
                        {original?.slice(
                          Math.max(0, quote.start - 90),
                          quote.start,
                        )}
                        <mark>{quote.text}</mark>
                        {original?.slice(
                          quote.start + quote.text.length,
                          quote.start + quote.text.length + 90,
                        )}
                        <div>
                          <Button size="sm" onClick={version}>
                            버전 전체 보기
                          </Button>
                        </div>
                      </div>
                    </details>
                  )}
                </Fragment>
              );
            })}
            <Markdown
              body={parts[i].body.replace(/^> *([^\n]+)$/gm, (line, text) =>
                links.some((l) => l.source.text === text.trim()) ? "" : line,
              )}
              source={source}
            />
            <div className="feedbackControls">
              <Button
                size="sm"
                variant={checked.includes(i) ? "muted" : "outline"}
                aria-pressed={checked.includes(i)}
                onClick={() => {
                  if (checked.includes(i)) done(checked.filter((p) => p !== i));
                  else {
                    done([...checked, i]);
                    if (!all && next !== undefined) choose(next);
                  }
                }}
              >
                <Check />
                {checked.includes(i) ? "확인 취소" : "확인 완료"}
              </Button>
              {!all && parts.length > 1 && (
                <Button
                  size="sm"
                  onClick={() =>
                    choose(order[(order.indexOf(i) + 1) % order.length])
                  }
                >
                  다음 항목
                  <ChevronRight />
                </Button>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
