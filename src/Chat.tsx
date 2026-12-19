import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowUp,
  ChevronDown,
  Clock3,
  Bookmark,
  DraftFeedbackIcon,
  FileText,
  Lightbulb,
  History,
  Check,
  SquarePen,
  ReturnToAnswerIcon,
  LearningFlowIcon,
  ExploreNoteIcon,
  LoaderCircle,
  Square,
  X,
} from "./icons";
import { Button } from "./ui";
import type { Draft } from "./model";
import { feedbackLimit, feedbackQuestion } from "./versions";
import { NoteMenu } from "./NoteMenu";
import { PanelHeader } from "./WritingPanel";
import {
  threadTurns,
  revisitTitle,
  splitQuote,
  promptPreview,
  type Citation,
  switchThread,
  newThread,
  threadOptions,
  mainThread,
  quotedMessage,
  type Study,
} from "./study";
import { Markdown } from "./Markdown";
import { FeedbackReview } from "./FeedbackReview";
import type { ChatTurn } from "./study";
import { draftFeedbackRemaining, type FeedbackTarget } from "./feedback";
import { CodexLimits } from "./CodexLimits";
import { AdvisorActivity } from "./AdvisorActivity";
import {
  replyActivities,
  type AdvisorStream,
  type AdvisorTiming,
} from "./advisor";

function ReplyProgress({ stream }: { stream: AdvisorStream }) {
  const { startedAt, status, text } = stream;
  const [seconds, setSeconds] = useState(() =>
    Math.floor((performance.now() - startedAt) / 1000),
  );
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSeconds(Math.floor((performance.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [startedAt]);
  return (
    <>
      {text && (
        <div aria-live="off" className="streaming">
          {text}
        </div>
      )}
      <div className="answerPending">
        <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
        <span role="status">{status}</span>
        {seconds > 0 && (
          <span aria-live="off" className="elapsed">
            {seconds}초
          </span>
        )}
      </div>
    </>
  );
}

function duration(ms: number) {
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}초`;
}

function ReplyTiming({ timing }: { timing: AdvisorTiming }) {
  const {
    initializedMs,
    readyMs,
    firstTextMs,
    totalMs,
    reasoningMs,
    searchMs,
  } = timing;
  const hasActivity = reasoningMs !== undefined || searchMs !== undefined;
  return (
    <details
      className="replyTiming"
      onToggle={({ currentTarget }) => {
        if (currentTarget.open)
          currentTarget.scrollIntoView({ block: "nearest" });
      }}
    >
      <summary title="단계별 소요 시간">
        <Clock3 aria-hidden="true" />
        <span className="sr-only">단계별 소요 시간, 전체 </span>
        {duration(totalMs)}
        <ChevronDown aria-hidden="true" />
      </summary>
      <div className="timingInfo">
        <dl>
          {timing.prepared && readyMs !== undefined && (
            <>
              <dt>미리 준비한 세션 연결</dt>
              <dd>{duration(readyMs)}</dd>
            </>
          )}
          {initializedMs !== undefined && (
            <>
              <dt>요청 준비 및 초기화</dt>
              <dd>{duration(initializedMs)}</dd>
            </>
          )}
          {readyMs !== undefined && initializedMs !== undefined && (
            <>
              <dt>세션 준비</dt>
              <dd>{duration(readyMs - initializedMs)}</dd>
            </>
          )}
          {readyMs !== undefined && (
            <>
              <dt>세션 준비 후 첫 글자 대기</dt>
              <dd>{duration((firstTextMs ?? totalMs) - readyMs)}</dd>
            </>
          )}
          {firstTextMs !== undefined && (
            <>
              <dt>첫 글자 이후</dt>
              <dd>{duration(totalMs - firstTextMs)}</dd>
            </>
          )}
          <dt className="subtotal">전송부터 첫 글자까지</dt>
          <dd className="subtotal">
            {firstTextMs === undefined ? "미수신" : duration(firstTextMs)}
          </dd>
          <dt>전체 소요 시간</dt>
          <dd>{duration(totalMs)}</dd>
        </dl>
        {hasActivity && (
          <>
            <p className="activityNote">전체 시간에 포함된 활동</p>
            <dl>
              {reasoningMs !== undefined && (
                <>
                  <dt>생각</dt>
                  <dd>{duration(reasoningMs)}</dd>
                </>
              )}
              {searchMs !== undefined && (
                <>
                  <dt>자료 검색</dt>
                  <dd>{duration(searchMs)}</dd>
                </>
              )}
            </dl>
          </>
        )}
      </div>
    </details>
  );
}

function Prompt({ prompt }: { prompt: string }) {
  const { excerpt, text } = promptPreview(prompt);
  const [expanded, setExpanded] = useState(false);
  const [long, setLong] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = content.current;
    if (!el || expanded) return;
    const measure = () => setLong(el.scrollHeight > el.clientHeight + 1);
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    return () => resize.disconnect();
  }, [text, expanded]);
  return (
    <>
      {excerpt !== undefined && (
        <details
          className="pastedText"
          open={excerpt.length < 160 && excerpt.split("\n").length <= 4}
        >
          <summary>
            <FileText />
            붙여넣은 원문
            <ChevronDown />
          </summary>
          <div>{excerpt}</div>
        </details>
      )}
      {text && (
        <div ref={content} className={expanded ? undefined : "promptPreview"}>
          {text}
        </div>
      )}
      {long && (
        <button
          className="expandPrompt"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "질문 접기" : "질문 더 보기"}
          <ChevronDown />
        </button>
      )}
    </>
  );
}

export function Chat({
  draft,
  feedback,
  jumpFeedback,
  targetPart,
  openVersion,
  target,
  flow,
  citationLink,
  study,
  save,
  request,
  ask,
  stream,
  split,
  source,
}: {
  draft: Draft;
  feedback: (question: string) => void;
  jumpFeedback: (turn: ChatTurn, part: number, target: FeedbackTarget) => void;
  targetPart?: number;
  openVersion: (number: number) => void;
  target?: string;
  citationLink: (citation: Citation) => (() => void) | undefined;
  flow: () => void;
  study: Study;
  save: (patch: Partial<Study>) => void;
  request?: string;
  ask: (question: string) => void;
  stream?: AdvisorStream;
  split: (s: import("./Panels").Split) => void;
  source: (url: string) => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const [showLatest, setShowLatest] = useState(false);
  const [stopError, setStopError] = useState("");
  const message = study.message ?? "";
  const question = quotedMessage(study.quote, message);
  const turns = threadTurns(study);
  const draftRemaining = useMemo(
    () => draftFeedbackRemaining(study.chat),
    [study.chat],
  );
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
  const preparedAt = useRef<number | undefined>(undefined);
  function prepareSession() {
    const now = performance.now();
    if (
      request ||
      (preparedAt.current !== undefined && now - preparedAt.current < 60_000)
    )
      return;
    preparedAt.current = now;
    // This command takes no input. Only ask_codex receives the actual question.
    void invoke("prepare_chat").catch(() => {
      if (preparedAt.current === now) preparedAt.current = undefined;
    });
  }
  useEffect(() => {
    if (request) preparedAt.current = undefined;
  }, [request]);
  // ToolView's React Activity also runs this cleanup when the panel is hidden.
  useEffect(
    () => () => {
      if (preparedAt.current === undefined) return;
      preparedAt.current = undefined;
      void invoke("discard_chat_session").catch(() => {});
    },
    [active, draft.id],
  );
  const [attachment, setAttachment] = useState<string>();
  const setAttach = (attach: boolean) =>
    setAttachment(attach ? active : undefined);
  const hasBody = !!draft.body.trim();
  const hasDraft = attachment === active && hasBody && !study.quote;
  const size = draft.title.length + draft.body.length;
  const tooLong = hasDraft && size > feedbackLimit;
  const ready =
    !request &&
    !tooLong &&
    question.length <= 4000 &&
    (hasDraft || !!message.trim());
  useEffect(() => {
    if (attachment && (attachment !== active || study.quote || !hasBody))
      setAttachment(undefined);
  }, [attachment, active, study.quote, hasBody]);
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
      el.scrollTop = target.offsetTop - 12;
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
        ? ((el.lastElementChild as HTMLElement)?.offsetTop ?? 0) - 12
        : el.scrollHeight;
    setStopError("");
    if (!last) return;
    // Switching panels can resize the outgoing grid cell before effect cleanup.
    const remember = () => {
      offsets.current.set(active, {
        top: el.scrollTop,
        last: last.id,
        answer: !!last.answer,
      });
    };
    remember();
    el.addEventListener("scroll", remember);
    return () => el.removeEventListener("scroll", remember);
  }, [last?.id, !!last?.answer, active]);
  useEffect(() => {
    const el = scroll.current;
    if (
      (stream?.text || stream?.entries.length) &&
      el &&
      el.scrollHeight - el.scrollTop - el.clientHeight < 100
    )
      el.scrollTop = el.scrollHeight;
  }, [stream?.text, stream?.entries]);
  useLayoutEffect(() => {
    const el = scroll.current!;
    const update = () =>
      setShowLatest(el.scrollHeight - el.scrollTop - el.clientHeight > 100);
    const resize = new ResizeObserver(update);
    resize.observe(el);
    for (const turn of el.children) resize.observe(turn);
    el.addEventListener("scroll", update);
    return () => {
      resize.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, [active, last?.id]);
  function insert(text: string) {
    save({ message: message ? message + "\n" + text : text });
    input.current?.focus();
  }
  function send() {
    if (!ready) return;
    if (hasDraft) {
      feedback(question || feedbackQuestion);
      setAttach(false);
    } else ask(question);
    input.current?.focus();
  }
  return (
    <aside className="studySide chat" aria-label="AI 대화">
      <PanelHeader
        tool="chat"
        status={
          draftRemaining !== undefined && (
            <span className="feedbackTotal" role="status">
              원고 전체 · 미확인 피드백 <b>{draftRemaining}개</b>
            </span>
          )
        }
      >
        <NoteMenu label="대화 기록" icon side="right" trigger={<History />}>
          {parent && (
            <Button
              size="sm"
              onClick={() => {
                jumpTo.current = parent.id;
                choose(parent.thread ?? mainThread);
              }}
            >
              <ReturnToAnswerIcon />
              출발한 답변으로 돌아가기
            </Button>
          )}
          <Button size="sm" onClick={flow}>
            <LearningFlowIcon />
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
          <SquarePen />
        </Button>
      </PanelHeader>
      <div className="studyScroll" role="log" aria-label={title} ref={scroll}>
        {!turns.length && !study.quote && (
          <div className="chatStart">
            <Lightbulb aria-hidden="true" />
            <strong>
              {hasBody
                ? "어떤 부분을 함께 볼까요?"
                : "어디서부터 쓸지 막혔나요?"}
            </strong>
            <p>
              {hasBody
                ? "본문에서 구절을 선택해 물어보세요. 글 전체를 검토하려면 입력칸 왼쪽의 문서 아이콘을 누르세요."
                : "주제만 알려 주세요. 독자가 궁금해할 질문과 구체적인 예시를 함께 찾아볼 수 있어요."}
            </p>
            {!hasBody && draft.title.trim() && !message.trim() && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  insert(
                    "‘" +
                      draft.title.trim() +
                      "’로 기술 글을 쓰려는데 어떻게 시작할지 막혔어.",
                  )
                }
              >
                이 제목으로 물어보기
              </Button>
            )}
          </div>
        )}
        {turns.map((t) => {
          const { prompt, citations } = splitQuote(t);
          const current = t.id === request ? stream : undefined;
          const entries =
            current?.entries ?? (t.timing && replyActivities(t.timing));
          const bookmark = t.revisit ? "홈에서 빼기" : "다시 볼 질문에 추가";
          return (
            <div
              key={t.id}
              data-turn={t.id}
              className={t.id === target ? "turn turnTarget" : "turn"}
            >
              <div className="bubble">
                {t.feedbackVersion && (
                  <button
                    className="feedbackSource"
                    onClick={() => openVersion(t.feedbackVersion!)}
                  >
                    <FileText /> 원고 피드백 · v{t.feedbackVersion} 원문
                  </button>
                )}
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
                      {!c.sourceTurn && (
                        <small className="block">원문 위치 확인 필요</small>
                      )}
                    </span>
                  );
                })}
                <Prompt prompt={prompt} />
              </div>
              {!!entries?.length && (
                <AdvisorActivity
                  entries={entries}
                  live={!!current}
                  waiting={!!current && !current.text}
                />
              )}
              {t.answer && t.feedbackVersion ? (
                <FeedbackReview
                  turn={t}
                  body={draft.body}
                  initial={target === t.id ? targetPart : undefined}
                  original={study.versions?.[t.feedbackVersion - 1]?.body}
                  source={source}
                  jump={(part, quote) => jumpFeedback(t, part, quote)}
                  version={() => openVersion(t.feedbackVersion!)}
                  done={(parts) =>
                    save({
                      chat: study.chat?.map((turn) =>
                        turn.id === t.id
                          ? { ...turn, feedbackDone: parts }
                          : turn,
                      ),
                    })
                  }
                />
              ) : t.answer ? (
                <Markdown body={t.answer} showUrls source={source} />
              ) : current ? (
                <ReplyProgress stream={current} />
              ) : (
                <>
                  <small role="alert">
                    {t.error || "이전 대화가 중단됐어요."}
                  </small>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (t.feedbackVersion && hasBody && !study.quote)
                        setAttach(true);
                      insert(t.question);
                    }}
                  >
                    질문 가져오기
                  </Button>
                </>
              )}
              {(t.answer || t.timing) && (
                <div className="turnFooter">
                  {t.answer && (
                    <div className="turnActions">
                      <Button
                        size="icon"
                        aria-label="별도 노트로 탐구"
                        title="별도 노트로 탐구"
                        onClick={() =>
                          split({
                            question: t.reviewVersion
                              ? revisitTitle(t)
                              : t.question,
                            turn: t.id,
                            reason:
                              t.reason ||
                              t.answer?.match(/별도 탐구 제안 [—-] (.+)/)?.[1],
                          })
                        }
                      >
                        <ExploreNoteIcon />
                      </Button>
                      <Button
                        size="icon"
                        className="revisit"
                        aria-label={bookmark}
                        title={bookmark}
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
                      </Button>
                    </div>
                  )}
                  {t.timing && <ReplyTiming timing={t.timing} />}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {showLatest && (
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="jumpLatest"
          aria-label="최신 대화로 이동"
          title="최신 대화로 이동"
          onClick={() => {
            const el = scroll.current!;
            el.scrollTop = el.scrollHeight;
            input.current?.focus({ preventScroll: true });
          }}
        >
          <ChevronDown aria-hidden="true" />
        </Button>
      )}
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
          {hasBody && !study.quote && !request && (
            <Button
              size="icon"
              className="feedbackAction"
              aria-label="원고 피드백"
              title={hasDraft ? "원고 첨부 해제" : "원고 피드백"}
              variant={hasDraft ? "muted" : "ghost"}
              aria-pressed={hasDraft}
              onClick={() => {
                setAttach(!hasDraft);
                input.current?.focus();
              }}
            >
              {hasDraft ? <Check /> : <DraftFeedbackIcon />}
            </Button>
          )}
          <textarea
            ref={input}
            rows={1}
            aria-label="AI에게 질문"
            placeholder={
              hasDraft
                ? "피드백 요청 내용 (선택)"
                : turns.length
                  ? "이어서 질문하기"
                  : "주제나 질문 입력"
            }
            value={message}
            onClick={prepareSession}
            onChange={(e) => {
              if (e.target.value.trim()) prepareSession();
              save({ message: e.target.value });
            }}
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
          {tooLong ? (
            <small role="alert">
              원고는 {feedbackLimit.toLocaleString()}자까지 보낼 수 있어요.
              본문에서 구절을 선택해 질문해 주세요.
            </small>
          ) : (
            question.length > 4000 && (
              <small role="alert">
                입력 한도 초과 · {question.length.toLocaleString()} / 4,000자
              </small>
            )
          )}
          {hasDraft && (
            <small>
              현재 제목·본문 {size.toLocaleString()}자 저장 후 Codex로 전송
            </small>
          )}
          <div className="composeTools">
            <CodexLimits compact />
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
                aria-label={hasDraft ? "원고 피드백 요청" : "질문 전송"}
                title={hasDraft ? "원고 피드백 요청" : "질문 전송"}
                disabled={!ready}
                onClick={send}
              >
                <ArrowUp />
              </Button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
