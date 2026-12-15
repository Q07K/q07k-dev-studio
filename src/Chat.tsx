import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowUp,
  Bookmark,
  Check,
  Plus,
  GitBranch,
  LoaderCircle,
  Square,
  X,
} from "lucide-react";
import { Button } from "./ui";
import { NoteMenu } from "./NoteMenu";
import {
  threadTurns,
  revisitTitle,
  splitQuote,
  type Citation,
  switchThread,
  newThread,
  threadOptions,
  mainThread,
  quotedMessage,
  type Study,
} from "./study";
import { Markdown } from "./Markdown";
import { CodexLimits } from "./CodexLimits";

export function Chat({
  openVersion,
  target,
  flow,
  citationLink,
  study,
  save,
  request,
  ask,
  close,
  partial,
  split,
  source,
}: {
  openVersion: (number: number) => void;
  target?: string;
  citationLink: (citation: Citation) => (() => void) | undefined;
  flow: () => void;
  study: Study;
  save: (patch: Partial<Study>) => void;
  request?: string;
  ask: (question: string) => void;
  close: () => void;
  partial: string;
  split: (s: import("./Panels").Split) => void;
  source: (url: string) => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const [stopError, setStopError] = useState("");
  const message = study.message ?? "";
  const question = quotedMessage(study.quote, message);
  const turns = threadTurns(study);
  const last = turns.at(-1);
  const review = turns[0]?.reviewVersion ? turns[0] : undefined;
  const returnTo = review?.citations?.[0] && citationLink(review.citations[0]);
  const parentId = turns[0]?.sourceTurn;
  const parent = parentId
    ? study.chat?.find((t) => t.id === parentId)
    : undefined;
  const jumpTo = useRef<string | undefined>(target);
  const offsets = useRef(
    new Map<string, { top: number; last?: string; answer?: boolean }>(),
  );
  const active = study.activeThread ?? mainThread;
  const options = threadOptions(study);
  const title = options.find(([id]) => id === active)?.[1] ?? "새 대화";

  function choose(id: string) {
    save(switchThread(study, id));
    input.current?.focus();
  }
  useLayoutEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const previous = offsets.current.get(active);
    const target =
      jumpTo.current &&
      Array.from(el.querySelectorAll<HTMLElement>("[data-turn]")).find(
        (t) => t.dataset.turn === jumpTo.current,
      );
    jumpTo.current = undefined;
    if (target) {
      el.scrollTop = target.offsetTop;
      const field = input.current;
      field?.focus({ preventScroll: true });
      if (field)
        field.setSelectionRange(field.value.length, field.value.length);
    } else if (
      previous &&
      previous.last === last?.id &&
      previous.answer === !!last?.answer
    )
      el.scrollTop = previous.top;
    else
      el.scrollTop = last?.answer
        ? ((el.lastElementChild as HTMLElement)?.offsetTop ?? 0)
        : el.scrollHeight;
    setStopError("");
    return () => {
      if (last)
        offsets.current.set(active, {
          top: el.scrollTop,
          last: last.id,
          answer: !!last.answer,
        });
    };
  }, [last, active]);
  useEffect(() => {
    const el = scroll.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 100)
      el.scrollTop = el.scrollHeight;
  }, [partial]);
  function insert(text: string) {
    save({ message: message ? message + "\n" + text : text });
    input.current?.focus();
  }
  function send() {
    if (!message.trim() || request || question.length > 4000) return;
    ask(question);
    input.current?.focus();
  }
  return (
    <aside className="studySide chat" aria-label="AI 대화">
      <header>
        <NoteMenu
          label="대화 기록"
          trigger={
            <span title={title}>{turns.length ? title : "새 대화"}</span>
          }
        >
          {parent && (
            <Button
              size="sm"
              onClick={() => {
                jumpTo.current = parent.id;
                choose(parent.thread ?? mainThread);
              }}
            >
              <GitBranch />
              출발한 답변으로 돌아가기
            </Button>
          )}
          <Button size="sm" onClick={flow}>
            <GitBranch />
            학습 흐름
          </Button>
          <small>이 노트의 대화</small>
          {options.map(([id, label]) => (
            <Button
              key={id}
              size="sm"
              aria-pressed={id === active}
              onClick={() => choose(id)}
            >
              <span title={label}>{label}</span>
              {id === active && <Check />}
            </Button>
          ))}
        </NoteMenu>
        <Button
          size="icon"
          aria-label="새 대화"
          title="새 대화"
          onClick={() => {
            save(newThread(study, crypto.randomUUID()));
            input.current?.focus();
          }}
        >
          <Plus />
        </Button>
        <Button size="icon" aria-label="대화 닫기" onClick={close}>
          <X />
        </Button>
      </header>
      <div className="studyScroll" role="log" ref={scroll}>
        {turns.map((t) => {
          const { prompt, citations } = splitQuote(t);
          return (
            <div
              key={t.id}
              data-turn={t.id}
              className={t.id === target ? "turn turnTarget" : "turn"}
            >
              <div className="bubble">
                {citations.map((c, i) => {
                  const go = citationLink(c);
                  return go ? (
                    <button
                      key={i}
                      className="sentCitation"
                      onClick={go}
                      title={
                        c.sourceTurn ? "출발한 답변 보기" : "본문 구절로 이동"
                      }
                    >
                      {c.text}
                    </button>
                  ) : (
                    <span key={i} className="sentCitation">
                      {c.text}
                    </span>
                  );
                })}
                {prompt}
              </div>
              {t.answer ? (
                <Markdown body={t.answer} showUrls source={source} />
              ) : t.id === request ? (
                partial ? (
                  <div aria-live="off" className="streaming">
                    {partial}
                  </div>
                ) : (
                  <div role="status" className="text-[var(--quiet)]">
                    <LoaderCircle
                      aria-hidden="true"
                      className="motion-safe:animate-spin"
                    />
                    <span className="sr-only">답변 생성 중</span>
                  </div>
                )
              ) : (
                <>
                  <small role="alert">
                    {t.error || "이전 대화가 중단됐어요."}
                  </small>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => insert(t.question)}
                  >
                    질문 가져오기
                  </Button>
                </>
              )}
              <Button
                size="sm"
                className="branchTurn"
                onClick={() =>
                  split({
                    question: t.reviewVersion ? revisitTitle(t) : t.question,
                    turn: t.id,
                    reason:
                      t.reason ||
                      t.answer?.match(/별도 탐구 제안 [—-] (.+)/)?.[1],
                  })
                }
              >
                <GitBranch />
                별도 노트로 탐구
              </Button>
              {t.answer && (
                <Button
                  size="sm"
                  className="revisit"
                  aria-pressed={!!t.revisit}
                  onClick={() =>
                    save({
                      chat: study.chat?.map((turn) =>
                        turn.id === t.id
                          ? { ...turn, revisit: !turn.revisit }
                          : turn,
                      ),
                    })
                  }
                >
                  <Bookmark />
                  {t.revisit ? "홈에서 빼기" : "다시 볼 질문에 추가"}
                </Button>
              )}
            </div>
          );
        })}
      </div>
      <div className="chatFoot">
        {review && (
          <div className="reviewReturn">
            <Button
              size="sm"
              variant="outline"
              onClick={() => openVersion(review.reviewVersion!)}
            >
              v{review.reviewVersion} 원문
            </Button>
            {returnTo && (
              <Button size="sm" variant="muted" onClick={returnTo}>
                검토한 구절로
              </Button>
            )}
          </div>
        )}
        {stopError && <small role="alert">{stopError}</small>}
        <div className="composeAI">
          {study.quote && (
            <div className="chatQuote">
              <span title={study.quote}>{study.quote}</span>
              <button
                aria-label="인용 제거"
                onClick={() => save({ quote: undefined, citations: undefined })}
              >
                <X />
              </button>
            </div>
          )}
          <textarea
            ref={input}
            rows={2}
            aria-label="AI에게 질문"
            placeholder={turns.length ? "이어서 질문하기" : "질문 입력"}
            value={message}
            onChange={(e) => save({ message: e.target.value })}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing &&
                e.keyCode !== 229
              ) {
                e.preventDefault();
                send();
              }
            }}
          />
          {question.length > 4000 && (
            <small role="alert">
              입력 한도 초과 · {question.length.toLocaleString()} / 4,000자
            </small>
          )}
          {request ? (
            <Button
              size="icon"
              aria-label="답변 중지"
              title="답변 중지"
              variant="outline"
              onClick={() =>
                void invoke("stop_chat", { request }).catch(() =>
                  setStopError("중지 요청에 실패했어요."),
                )
              }
            >
              <Square />
            </Button>
          ) : (
            <Button
              size="icon"
              variant="primary"
              aria-label="질문 전송"
              title="질문 전송"
              disabled={!message.trim() || question.length > 4000}
              onClick={send}
            >
              <ArrowUp />
            </Button>
          )}
        </div>
        <CodexLimits compact />
      </div>
    </aside>
  );
}
