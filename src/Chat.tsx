import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowUp,
  ChevronDown,
  Clock3,
  Bookmark,
  MessageSquareText,
  PenLine,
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
import { manuscriptImages } from "./blocks";
import { NoteMenu } from "./NoteMenu";
import { PanelHeader } from "./WritingPanel";
import {
  threadTurns,
  peerThread,
  isPeerThread,
  savedReplies,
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
import { ChatInput } from "./ChatInput";
import type { EditorView } from "@codemirror/view";
import { FeedbackReview } from "./FeedbackReview";
import { splitFromTurn, type Split } from "./learning";
import type { ChatTurn } from "./study";
import {
  draftFeedbackRemaining,
  latestReview,
  recheckQuestion,
  type FeedbackTarget,
} from "./feedback";
import { checkClaim, claimText, findCheck } from "./reflection";
import { Reflection } from "./ReflectionPanel";
import { CodexLimits } from "./CodexLimits";
import { AdvisorActivity } from "./AdvisorActivity";
import {
  replyActivities,
  type AdvisorStream,
  type AdvisorTiming,
} from "./advisor";
import { PeerExchange, PeerStart } from "./PeerExchange";
import { type PeerSetup, directQuestion } from "./peerQuestions";

function ReplyProgress({
  stream,
  source,
}: {
  stream: AdvisorStream;
  source: (url: string) => void;
}) {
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
          <Markdown body={text} source={source} />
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

function Prompt({
  prompt,
  source,
}: {
  prompt: string;
  source: (url: string) => void;
}) {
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
          <pre>
            <code>{excerpt}</code>
          </pre>
        </details>
      )}
      {text && (
        <div ref={content} className={expanded ? undefined : "promptPreview"}>
          <Markdown body={text} source={source} />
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
  finish,
  openTurn,
  peerSetup,
  insertReply,
  peerFocus,
  showPaper,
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
  finish: () => void;
  openTurn: (turn: ChatTurn) => void;
  peerSetup: PeerSetup;
  insertReply: (text: string) => void;
  peerFocus: boolean;
  showPaper: (show: boolean) => void;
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
  ask: (question: string, inline?: Citation) => void;
  stream?: AdvisorStream;
  split: (s: Split) => void;
  source: (url: string) => void;
}) {
  const input = useRef<EditorView | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const [showLatest, setShowLatest] = useState(false);
  const [stopError, setStopError] = useState("");
  const message = study.message ?? "";
  const question = quotedMessage(study.quote, message);
  const turns = threadTurns(study);
  const latest = useMemo(() => latestReview(study.chat), [study.chat]);
  const draftRemaining = latest && draftFeedbackRemaining([latest]);
  const [claimError, setClaimError] = useState("");
  const checking = claimText(turns[0]) ? turns[0] : undefined;
  function verify(id: string, text: string) {
    setClaimError("");
    const existing = findCheck(study, id, text);
    if (existing) return openTurn(existing);
    const check = checkClaim(id, text);
    if (!check.fits)
      return setClaimError(
        "내용이 길어요. 확인할 문장을 드래그해서 선택해 주세요.",
      );
    ask(check.question, check.citation);
  }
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
  const peer = isPeerThread(active);
  const [collection, setCollection] = useState<string>();
  const showSaved = peer && collection === active;
  const kept = peer ? savedReplies(turns) : [];
  const topicIndex = peer ? turns.findIndex((t) => t.answer) : -1;
  const opening = peer && !turns.length ? study.opening : undefined;
  const hasTopic = !!opening || topicIndex >= 0;
  useEffect(() => setCollection(undefined), [active]);
  function keep(id: string, savedReply?: string) {
    save({
      chat: study.chat?.map((t) => (t.id === id ? { ...t, savedReply } : t)),
    });
  }
  function startPeer() {
    const thread = peerThread(crypto.randomUUID());
    peerSetup.fresh.current = thread;
    save(switchThread(study, thread));
  }
  function pickOpening(next?: ChatTurn) {
    save({ opening: next });
    input.current?.focus();
  }
  const preparedAt = useRef<number | undefined>(undefined);
  function prepareSession() {
    const now = performance.now();
    if (
      peer ||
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
  const hasDraft = !peer && attachment === active && hasBody && !study.quote;
  const size = draft.title.length + draft.body.length;
  const tooLong = hasDraft && size > feedbackLimit;
  const imageCount = useMemo(
    () => (hasDraft && !tooLong ? manuscriptImages(draft.body).length : 0),
    [hasDraft, tooLong, draft.body],
  );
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
      field?.focus();
      if (field)
        field.dispatch({ selection: { anchor: field.state.doc.length } });
    } else if (
      previous &&
      previous.last === last?.id &&
      previous.answer === !!last?.answer
    )
      el.scrollTop = previous.top;
    else
      el.scrollTop =
        !peer && last?.answer
          ? ((
              el.querySelector<HTMLElement>("[data-turn]:last-of-type") ??
              (el.lastElementChild as HTMLElement)
            )?.offsetTop ?? 0) - 12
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
  }, [last?.id, !!last?.answer, active, peer]);
  useLayoutEffect(() => {
    if (peer && !showSaved) input.current?.focus();
  }, [peer, active, showSaved]);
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
    const supplied =
      peer &&
      !opening &&
      !turns.length &&
      !study.quote &&
      directQuestion(active, message);
    if (supplied) {
      save({ opening: supplied, message: "" });
    } else if (hasDraft) {
      feedback(question || feedbackQuestion);
      setAttach(false);
    } else ask(question);
    input.current?.focus();
  }
  return (
    <aside
      className={
        peer
          ? "studySide chat peerChat"
          : checking
            ? "studySide chat evidenceChat"
            : "studySide chat"
      }
      aria-label="AI 대화"
    >
      <PanelHeader
        tool="chat"
        status={
          !peer &&
          !checking &&
          draftRemaining !== undefined && (
            <button
              className="feedbackTotal"
              onClick={() => openTurn(latest!)}
              title="최근 검토로 이동"
            >
              최근 검토 v{latest?.feedbackVersion} · 미확인{" "}
              <b>{draftRemaining}개</b>
            </button>
          )
        }
      >
        <NoteMenu label="대화 기록" icon side="right" trigger={<History />}>
          <Button size="sm" onClick={startPeer}>
            <MessageSquareText />새 동료 대화
          </Button>
          {peerSetup.auto && (
            <Button size="sm" onClick={() => peerSetup.remember(false)}>
              {draft.title.trim() || draft.body.trim()
                ? "새 노트 자동 질문 끄기"
                : "자동 질문 끄기"}
            </Button>
          )}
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
          {latest && (
            <>
              <small>원고 검토 기록</small>
              {study.chat
                ?.filter((t) => t.feedbackVersion && t.answer)
                .reverse()
                .map((t, i) => (
                  <Button key={t.id} size="sm" onClick={() => openTurn(t)}>
                    {i === 0 ? "최근 검토" : "이전 검토"} · v{t.feedbackVersion}{" "}
                    · 미확인 {draftFeedbackRemaining([t])}개
                  </Button>
                ))}
            </>
          )}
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
        {!checking && (
          <Button
            className="startPeer"
            title={
              draft.body.trim() || draft.title.trim()
                ? "현재 원고를 Codex로 보내 웹 검색 없이 질문 한 개 받기"
                : undefined
            }
            variant="outline"
            size="sm"
            onClick={startPeer}
          >
            <MessageSquareText />
            {peer ? "새 동료 대화" : "동료와 대화"}
          </Button>
        )}
        <Button
          size="icon"
          aria-label="새 대화"
          title={peer ? "일반 Advisor로 새 대화" : "새 대화"}
          onClick={() => {
            save(newThread(study, crypto.randomUUID()));
            input.current?.focus();
          }}
        >
          <SquarePen />
        </Button>
      </PanelHeader>
      {checking && parent && (
        <div className="peerBar">
          <Button size="sm" onClick={() => openTurn(parent)}>
            <ReturnToAnswerIcon />
            동료 대화로
          </Button>
          <Button
            size="sm"
            className="peerPaper"
            onClick={() => showPaper(peerFocus)}
          >
            <PenLine />
            {peerFocus ? "원고 보기" : "대화만"}
          </Button>
        </div>
      )}
      {peer && (
        <div className="peerBar">
          <Button
            size="sm"
            aria-pressed={!showSaved}
            onClick={() => setCollection(undefined)}
          >
            <MessageSquareText />
            동료와 대화
          </Button>
          <Button
            size="sm"
            aria-pressed={showSaved}
            onClick={() => setCollection(active)}
          >
            <Bookmark />
            담은 말 {kept.length}
          </Button>
          <Button
            size="sm"
            className="peerPaper"
            onClick={() => showPaper(peerFocus)}
          >
            <PenLine />
            {peerFocus ? "원고 보기" : "대화만"}
          </Button>
          {turns.length > 0 && (
            <Button size="sm" onClick={finish}>
              오늘은 여기까지
            </Button>
          )}
          {claimError && <small role="alert">{claimError}</small>}
        </div>
      )}
      {showSaved && (
        <section className="studyScroll peerShelf" aria-label="담은 말">
          <p>
            {kept.length
              ? "내 말만 원고의 커서 위치에 넣어요. 동료의 질문은 여기에 남아요."
              : "대화에서 내 말풍선 아래 ‘담기’를 누르면 여기에 모여요."}
          </p>
          {kept.map(({ id, asked, text }) => (
            <article key={id}>
              <div className="savedQuestion">
                <Markdown body={asked} source={source} />
              </div>
              <div className="peerMessage">
                <Markdown body={text} source={source} />
              </div>
              <Button size="sm" onClick={() => verify(id, text)}>
                {findCheck(study, id, text) ? "근거 다시 보기" : "근거 확인"}
              </Button>
              <Button size="sm" onClick={() => keep(id)}>
                담기 취소
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  showPaper(true);
                  requestAnimationFrame(() => insertReply(text));
                }}
              >
                <PenLine />
                원고에 넣기
              </Button>
            </article>
          ))}
        </section>
      )}
      <div
        className="studyScroll"
        role="log"
        aria-label={title}
        ref={scroll}
        style={showSaved ? { display: "none" } : undefined}
      >
        {peer && !turns.length && (
          <PeerStart
            key={active}
            thread={active}
            draft={draft}
            study={study}
            setup={peerSetup}
            source={source}
            pick={pickOpening}
            fill={insert}
            opening={opening}
            locked={!!message.trim() || !!study.quote}
          />
        )}
        {!peer && !turns.length && !study.quote && (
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
        {turns.map((t, index) => {
          const { prompt, citations } = splitQuote(t);
          const current = t.id === request ? stream : undefined;
          if (peer)
            return (
              <PeerExchange
                key={t.id}
                source={source}
                turn={t}
                prompt={prompt}
                context={citations.map((c) => c.text).join("\n")}
                topic={!hasTopic || index <= topicIndex}
                keep={(text) => keep(t.id, text)}
                verify={(text) => verify(t.id, text)}
                checked={(text) => findCheck(study, t.id, text)}
                retry={() => insert(prompt)}
                pending={current}
              />
            );
          const entries =
            current?.entries ?? (t.timing && replyActivities(t.timing));
          const bookmark = t.revisit ? "홈에서 빼기" : "다시 볼 질문에 추가";
          const explore = (part?: number) => {
            const label =
              part === undefined
                ? "별도 노트로 탐구"
                : "이 항목만 별도 노트로 탐구";
            return (
              <Button
                size="icon"
                aria-label={label}
                title={label}
                onClick={() => split(splitFromTurn(t, part))}
              >
                <ExploreNoteIcon />
              </Button>
            );
          };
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
                {claimText(t) ? (
                  <strong>내 설명의 근거 확인</strong>
                ) : (
                  <Prompt prompt={prompt} source={source} />
                )}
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
                  latest={latest === t}
                  recheck={
                    !request &&
                    !study.quote &&
                    hasBody &&
                    size <= feedbackLimit &&
                    !message.trim()
                      ? (title, body) => {
                          feedback(recheckQuestion(title, body));
                          setAttach(false);
                        }
                      : undefined
                  }
                  explore={explore}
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
                <ReplyProgress stream={current} source={source} />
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
                      if (claimText(t) && !message.trim() && !study.quote)
                        ask(t.question);
                      else insert(t.question);
                    }}
                  >
                    {claimText(t) && !message.trim() && !study.quote
                      ? "근거 확인 다시 시도"
                      : "질문 가져오기"}
                  </Button>
                </>
              )}
              {(t.answer || t.timing) && (
                <div className="turnFooter">
                  {t.answer && (
                    <div className="turnActions">
                      {!t.feedbackVersion && explore()}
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
        {checking && parent && turns.some((t) => t.answer) && !request && (
          <Reflection
            turn={checking}
            study={study}
            save={save}
            insert={(text) => {
              showPaper(true);
              requestAnimationFrame(() => insertReply(text));
            }}
            finish={finish}
          />
        )}
      </div>
      {showLatest && !showSaved && (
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
            input.current?.focus();
          }}
        >
          <ChevronDown aria-hidden="true" />
        </Button>
      )}
      <div
        className="chatFoot"
        style={showSaved ? { display: "none" } : undefined}
      >
        {study.resume?.question &&
          (!study.resume.turn ||
            turns.some((t) => t.id === study.resume!.turn)) && (
            <details className="nextQuestion">
              <summary>이어갈 질문 · {study.resume.question}</summary>
              <Button size="sm" onClick={() => insert(study.resume!.question)}>
                입력창에 가져오기
              </Button>
              <Button size="sm" onClick={() => save({ resume: undefined })}>
                질문 지우기
              </Button>
            </details>
          )}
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
          {!peer && hasBody && !study.quote && !request && (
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
          <ChatInput
            input={input}
            thread={active}
            source={source}
            label={
              peer
                ? hasTopic
                  ? "동료에게 답하기"
                  : "동료와 나눌 주제"
                : "AI에게 질문"
            }
            hint={
              peer
                ? hasTopic
                  ? "동료에게 답하거나 질문하기"
                  : "주제나 받은 질문 입력"
                : hasDraft
                  ? "피드백 요청 내용 (선택)"
                  : turns.length
                    ? "이어서 질문하기"
                    : "주제나 질문 입력"
            }
            value={message}
            prepare={prepareSession}
            send={send}
            onChange={(message) => {
              if (message.trim()) prepareSession();
              save({ message });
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
              제목·본문 {size.toLocaleString()}자
              {imageCount > 0 && " · 그림 " + imageCount + "장"} 저장 후 Codex로
              전송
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
                aria-label={
                  peer
                    ? "메시지 전송"
                    : hasDraft
                      ? "원고 피드백 요청"
                      : "질문 전송"
                }
                title={
                  peer
                    ? "메시지 전송"
                    : hasDraft
                      ? "원고 피드백 요청"
                      : "질문 전송"
                }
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
