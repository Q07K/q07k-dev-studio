import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import {
  Bookmark,
  Check,
  MessageSquareText,
  RefreshCw,
  PencilLine,
} from "./icons";
import { Button } from "./ui";
import { Markdown } from "./Markdown";
import type { AdvisorStream, AdvisorEvent } from "./advisor";
import type { ChatTurn, Study } from "./study";
import type { Draft } from "./model";
import { invalidateLimits } from "./limitsStore";
import {
  openingMode,
  draftOpeningRequest,
  freshOpeningMode,
  openingRequest,
  readOpening,
  readResearch,
  hasMaterial,
  relatedRequest,
  type PeerMode,
  type PeerSetup,
} from "./peerQuestions";
import "./peer.css";

type PeerStage = PeerMode | "derive" | "connect";

function PeerLabel() {
  return (
    <strong className="peerLabel">
      <MessageSquareText aria-hidden="true" />
      AI 동료
    </strong>
  );
}

function PeerSource({
  turn,
  source,
}: {
  turn: ChatTurn;
  source: (url: string) => void;
}) {
  const paper = turn.peerSource;
  if (!paper) return null;
  return (
    <button
      className="peerSource"
      title={paper.url}
      onClick={() => source(paper.url)}
    >
      {paper.date} · {paper.title}
    </button>
  );
}

export function PeerStart({
  thread,
  setup,
  draft,
  study,
  source,
  pick,
  fill,
  opening,
  locked,
}: {
  thread: string;
  setup: PeerSetup;
  draft: Draft;
  study: Study;
  source: (url: string) => void;
  pick: (turn?: ChatTurn) => void;
  fill: (text: string) => void;
  opening?: ChatTurn;
  locked: boolean;
}) {
  const [busy, setBusy] = useState<PeerStage>();
  const [context] = useState(() => setup.context());
  const { title } = draft;
  const current = !!(draft.body.trim() || title.trim());
  const [searchTerms, setSearchTerms] = useState("");
  const [notice, setNotice] = useState("");
  const terms = opening?.peerSource?.terms?.join(" · ");
  const [error, setError] = useState("");
  const [manual, setManual] = useState(false);
  const pending = useRef<string | undefined>(undefined);
  const recentDrafts = useRef<ChatTurn[]>([]);
  const latest = useRef(pick);
  useLayoutEffect(() => {
    latest.current = pick;
  });
  function stop() {
    const request = pending.current;
    pending.current = undefined;
    if (request) void invoke("stop_chat", { request }).catch(() => {});
  }
  function cancel() {
    stop();
    setNotice("");
    setBusy(undefined);
  }
  async function generate(mode: PeerMode) {
    if (pending.current || locked) return;
    const request = crypto.randomUUID();
    pending.current = request;
    setManual(false);
    setError("");
    setNotice("");
    const previous =
      opening ?? (mode === "draft" ? undefined : setup.last.current);
    const opened = new Set<string>();
    async function ask(stage: PeerStage, question: string) {
      setBusy(stage);
      const stream = new Channel<AdvisorEvent>();
      stream.onmessage = (e) => {
        if (
          e.type === "activity" &&
          !e.active &&
          e.web?.type === "openPage" &&
          e.web.url
        )
          opened.add(e.web.url);
      };
      const raw = await invoke<string>("ask_codex", {
        peer: true,
        peerOpening: stage,
        question,
        request,
        history: [],
        stream,
      });
      if (pending.current !== request) throw Error("중지됨");
      return raw;
    }
    try {
      const manuscript =
        mode === "draft"
          ? draftOpeningRequest(draft, study, recentDrafts.current)
          : undefined;
      if (mode === "draft" && !manuscript)
        throw Error(
          "원고에서 읽을 수 있는 문장이 없어요. 주제를 직접 정하거나 다른 질문을 선택하세요.",
        );
      const input = manuscript
        ? JSON.stringify(manuscript)
        : openingRequest(
            mode === "news" ? "news" : "study",
            setup.context,
            previous,
          );
      let turn: ChatTurn;
      if (mode === "related") {
        const plan = relatedRequest(await ask("derive", input), previous);
        if (!plan) {
          setNotice(
            "공개 검색어를 안전하게 고르기 어려워서 웹 검색 없이 내 공부에서 질문했어요.",
          );
          turn = readOpening(
            thread,
            "study",
            await ask("study", input),
            opened,
            previous,
          );
        } else {
          setSearchTerms(plan.terms.join(" · "));
          const raw = await ask("related", JSON.stringify(plan));
          const research = readResearch(raw, opened, previous);
          const connected = await ask(
            "connect",
            JSON.stringify({
              study: JSON.parse(input),
              source: research,
            }),
          );
          turn = readOpening(thread, mode, connected, opened, previous);
          turn.peerSource = { ...research, terms: plan.terms };
        }
      } else {
        turn = readOpening(
          thread,
          mode,
          await ask(mode, input),
          opened,
          previous,
        );
      }
      if (manuscript?.avoid.includes(turn.answer ?? ""))
        throw Error("이미 나눈 질문이에요. 다른 질문을 받아 보세요.");
      if (mode === "draft") {
        recentDrafts.current = [turn, ...recentDrafts.current].slice(0, 6);
      } else setup.last.current = turn;
      latest.current(turn);
    } catch (e) {
      if (pending.current === request)
        setError(e instanceof Error ? e.message : String(e));
    } finally {
      invalidateLimits();
      if (pending.current === request) {
        pending.current = undefined;
        setBusy(undefined);
      }
    }
  }
  // Consume an explicit new-chat click once. Restoring a journal, remounting
  // the panel, and StrictMode's effect replay must never send extra requests.
  useEffect(() => {
    if (setup.fresh.current !== thread) return;
    const timer = window.setTimeout(() => {
      if (setup.fresh.current !== thread) return;
      setup.fresh.current = undefined;
      const mode = freshOpeningMode(current, context, setup.auto);
      if (mode && !opening && !locked) void generate(mode);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [thread]);
  useLayoutEffect(() => {
    if (locked) cancel();
    return stop;
  }, [locked]);

  const selected = opening?.peerIntro;
  const generated =
    selected === "draft" ||
    selected === "study" ||
    selected === "news" ||
    selected === "related";
  const first =
    !current && !opening && !manual && !busy && !locked && !setup.auto;
  return (
    <div className="peerStart chatStart">
      <div className="peerOther">
        <PeerLabel />
        <div className="peerMessage" role="status">
          {busy === "draft" ? (
            "원고를 읽고 궁금한 점을 찾고 있어요…"
          ) : busy === "derive" ? (
            "원고와 최근 공부에서 검색할 주제를 찾고 있어요…"
          ) : busy === "related" ? (
            searchTerms + " 관련 기술 소식과 논문을 찾고 있어요…"
          ) : busy === "connect" ? (
            "원문에서 확인한 내용을 공부 기록과 연결하고 있어요…"
          ) : busy ? (
            busy === "study" ? (
              "요즘 공부하신 내용에서 궁금한 점을 찾고 있어요…"
            ) : (
              "최근 기술 소식과 논문 원문을 확인하고 있어요…"
            )
          ) : opening?.answer ? (
            <Markdown body={opening.answer} source={source} />
          ) : current && !manual ? (
            "원고를 읽고 질문을 하나 건네 볼까요?"
          ) : first ? (
            "새 대화를 열 때 제가 먼저 질문을 건네 볼까요?"
          ) : (
            "주제를 알려 주시면 제가 먼저 물어볼게요. 받은 질문을 물음표로 끝내면 그대로 쓸 수 있어요."
          )}
        </div>
        {!busy && opening && <PeerSource turn={opening} source={source} />}
        {!busy && selected === "draft" && (
          <small className="draftTopic">
            이 원고에서 · {opening?.question}
          </small>
        )}
      </div>
      {notice && !busy && !error && (
        <p className="peerInfo" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="peerInfo" role="alert">
          {error}
        </p>
      )}
      {!locked && (
        <>
          {first && (
            <p className="peerInfo">
              원고 일부와 학습 키워드·설명, 복습 질문, 담은 말과 이전 대화
              주제·질문을 Codex에 보내요. AI가 개인·사내 정보를 빼고 검색어를
              고르지만 놓칠 수 있어요. 관련 자료로 질문하면 Codex를 최대 세 번
              호출해요. 웹 검색을 원치 않으면 ‘내 공부에서’를 선택하세요.
            </p>
          )}
          <div className="peerChoices">
            {busy ? (
              <Button size="sm" onClick={cancel}>
                중지
              </Button>
            ) : (
              <>
                {first && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setup.remember("related");
                      void generate(openingMode(context, current, "related"));
                    }}
                  >
                    자동으로 질문 받기
                  </Button>
                )}
                {opening && (
                  <Button
                    size="sm"
                    onClick={() =>
                      void generate(
                        generated
                          ? selected
                          : openingMode(context, current, setup.auto),
                      )
                    }
                  >
                    <RefreshCw />
                    다른 질문
                  </Button>
                )}
                {current && selected !== "draft" && (
                  <Button size="sm" onClick={() => void generate("draft")}>
                    이 원고에서
                  </Button>
                )}
                {hasMaterial(context) && selected !== "related" && (
                  <Button
                    size="sm"
                    title="AI가 검색어를 뽑고 자료를 찾아 내 공부와 연결 · Codex 최대 3회"
                    onClick={() => void generate("related")}
                  >
                    관련 자료로 질문
                  </Button>
                )}
                {selected !== "study" && (
                  <Button size="sm" onClick={() => void generate("study")}>
                    내 공부에서
                  </Button>
                )}
                {selected !== "news" && (
                  <Button size="sm" onClick={() => void generate("news")}>
                    최신 기술·논문
                  </Button>
                )}
                {(!manual || opening) && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setError("");
                      setNotice("");
                      setManual(true);
                      pick();
                    }}
                  >
                    <PencilLine />
                    직접 주제 정하기
                  </Button>
                )}
                {manual && !opening && title.trim() && (
                  <Button size="sm" onClick={() => fill(title.trim())}>
                    원고 제목 가져오기
                  </Button>
                )}
              </>
            )}
          </div>
          {!busy &&
            (terms || (!current && (setup.auto || selected === "related"))) && (
              <div className="peerInfo">
                {terms && <span>관련 자료 검색어 · {terms}</span>}
                {!current &&
                  selected === "related" &&
                  setup.auto !== "related" && (
                    <button onClick={() => setup.remember("related")}>
                      다음부터도 자동으로 연결
                    </button>
                  )}
                {!current && setup.auto && (
                  <button onClick={() => setup.remember(false)}>
                    자동 질문 끄기
                  </button>
                )}
              </div>
            )}
        </>
      )}
    </div>
  );
}

export function PeerExchange({
  turn,
  source,
  prompt,
  context,
  topic,
  keep,
  verify,
  checked,
  retry,
  pending,
}: {
  turn: ChatTurn;
  source: (url: string) => void;
  prompt: string;
  context: string;
  topic: boolean;
  keep: (text?: string) => void;
  verify: (text: string) => void;
  checked: (text?: string) => ChatTurn | undefined;
  retry: () => void;
  pending?: AdvisorStream;
}) {
  const own = useRef<HTMLDivElement>(null);
  const [excerpt, setExcerpt] = useState("");
  useEffect(() => {
    if (!excerpt) return;
    function clear() {
      const selection = window.getSelection();
      if (
        !selection ||
        selection.isCollapsed ||
        !own.current?.contains(selection.anchorNode)
      )
        setExcerpt("");
    }
    document.addEventListener("selectionchange", clear);
    return () => document.removeEventListener("selectionchange", clear);
  }, [excerpt]);
  function selectText() {
    const selection = window.getSelection();
    const text =
      selection &&
      own.current?.contains(selection.anchorNode) &&
      own.current.contains(selection.focusNode)
        ? selection.toString().trim()
        : "";
    // A selection across formatting boundaries has no Markdown delimiters.
    setExcerpt(text);
  }
  const recent = checked()?.citations?.[0]?.text;
  const answer = turn.answer || pending?.text;
  return (
    <div className="peerPair" data-turn={turn.id}>
      {turn.peerIntro ? null : topic ? (
        <div className="peerTopic bubble">
          {context}
          <Markdown body={prompt} source={source} />
        </div>
      ) : (
        <div className="peerMine">
          {context && <small>{context}</small>}
          <div
            ref={own}
            className="peerMessage bubble"
            onMouseUp={selectText}
            onKeyUp={selectText}
          >
            <Markdown body={prompt} source={source} />
          </div>
          <div className="claimActions">
            <button
              className="peerKeep"
              title="내 말만 새 Advisor 대화로 보내 공개 자료와 대조합니다"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => verify(excerpt || prompt)}
            >
              {checked(excerpt || prompt)
                ? "근거 다시 보기"
                : excerpt
                  ? "선택한 말 근거 확인"
                  : "근거 확인"}
            </button>
            {!excerpt && recent && recent !== prompt && (
              <button className="peerKeep" onClick={() => verify(recent)}>
                최근 확인 보기
              </button>
            )}
            <button
              className="peerKeep"
              aria-pressed={!!turn.savedReply}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                keep(turn.savedReply ? undefined : excerpt || prompt);
                setExcerpt("");
              }}
            >
              {turn.savedReply ? (
                <>
                  <Check />
                  담기 취소
                </>
              ) : (
                <>
                  <Bookmark />
                  {excerpt ? "선택한 부분 담기" : "담기"}
                </>
              )}
            </button>
          </div>
        </div>
      )}
      <div className="peerOther">
        <PeerLabel />
        {turn.answer || pending ? (
          <div className="peerMessage">
            {answer ? (
              <Markdown body={answer} source={source} />
            ) : (
              <span role="status">입력 중…</span>
            )}
          </div>
        ) : (
          <div role="alert">
            {turn.error || "대화가 중단됐어요."}
            <Button size="sm" onClick={retry}>
              다시 입력하기
            </Button>
          </div>
        )}
        <PeerSource turn={turn} source={source} />
      </div>
    </div>
  );
}
