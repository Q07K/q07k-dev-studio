import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpLeft,
  Check,
  Circle,
  CircleCheck,
  ChevronRight,
} from "./icons";
import { feedbackParts } from "./feedback";
import { locate, type ChatTurn, type Passage } from "./study";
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
  jump: (part: number, quote: Passage) => void;
  done: (parts: number[]) => void;
  version: () => void;
}) {
  const { intro, parts, first } = useMemo(
    () => feedbackParts(turn.answer!),
    [turn.answer],
  );
  const checked = turn.feedbackDone ?? [];
  const order = parts
    .map((_, i) => i)
    .sort((a, b) => Number(b === first) - Number(a === first));
  const [active, setActive] = useState(
    initial ?? order.find((i) => !checked.includes(i)) ?? first,
  );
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
  const remaining = order.filter((i) => !checked.includes(i));
  function choose(part: number) {
    setVisiting(true);
    setAll(false);
    setActive(part);
  }
  return (
    <div className="feedbackReview">
      {intro && <Markdown body={intro} source={source} />}
      {parts.length > 1 && (
        <div className="feedbackSummary">
          <strong>
            {remaining.length
              ? "남은 피드백 " + remaining.length + "개"
              : "모두 확인했어요"}
          </strong>
          <Button size="sm" aria-pressed={all} onClick={() => setAll(!all)}>
            {all ? "항목별 보기" : "전체 보기"}
          </Button>
        </div>
      )}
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
            {links.map(({ source: quote }, index) =>
              locate(body, quote) >= 0 ? (
                <button
                  className="feedbackJump"
                  key={index}
                  onClick={() => jump(i, quote)}
                  title={quote.text}
                >
                  <ArrowUpLeft />
                  <span>{quote.text}</span>
                  <b>원고로</b>
                </button>
              ) : (
                <details key={index}>
                  <summary className="feedbackJump stale" title={quote.text}>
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
              ),
            )}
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
