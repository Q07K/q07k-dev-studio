import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ArrowUp, MessageCircleQuestion, Square, X, Quote } from "lucide-react";
import { Button } from "./ui";
import type { Study } from "./study";
import { Markdown } from "./Markdown";

export function Chat({
  study,
  save,
  request,
  ask,
  close,
  selection,
}: {
  study: Study;
  save: (patch: Partial<Study>) => void;
  request?: string;
  ask: (question: string) => void;
  close: () => void;
  selection: string;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const [stopError, setStopError] = useState("");
  const message = study.message ?? "";
  const turns = study.chat ?? [];
  const last = turns.at(-1);
  const saved =
    study.pending?.text || study.questions.at(-1)?.text || study.goal;
  useEffect(() => {
    const el = scroll.current;
    if (el)
      el.scrollTop = last?.answer
        ? ((el.lastElementChild as HTMLElement)?.offsetTop ?? 0)
        : el.scrollHeight;
    setStopError("");
  }, [last]);
  function insert(text: string) {
    save({ message: message ? message + "\n" + text : text });
    input.current?.focus();
  }
  function send() {
    if (!message.trim() || request || message.length > 4000) return;
    ask(message.trim());
    input.current?.focus();
  }
  return (
    <aside className="studySide chat" aria-label="AI 대화">
      <header>
        <MessageCircleQuestion />
        <h3>AI에게 묻기</h3>
        <Button
          className="ml-auto"
          size="icon"
          aria-label="대화 닫기"
          onClick={close}
        >
          <X />
        </Button>
      </header>
      <div className="studyScroll" role="log" ref={scroll}>
        {!turns.length && (
          <div className="welcome">
            <strong>쓰다가 궁금해진 게 있나요?</strong>
            <p>질문만 보내도 돼요. 답을 기다리면서 글을 계속 쓸 수 있어요.</p>
            {saved && !message && (
              <button className="reuse" onClick={() => insert(saved)}>
                <small>이전에 적은 내용 가져오기</small>
                <span>{saved}</span>
              </button>
            )}
          </div>
        )}
        {turns.map((t) => (
          <div key={t.id} className="turn">
            <p className="bubble">{t.question}</p>
            {t.answer ? (
              <Markdown body={t.answer} showUrls />
            ) : t.id === request ? (
              <small role="status">Codex가 답을 찾고 있어요…</small>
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
          </div>
        ))}
      </div>
      <div className="chatFoot">
        {stopError && <small role="alert">{stopError}</small>}
        {selection && (
          <Button size="sm" onClick={() => insert(selection)}>
            <Quote />
            선택한 구절 넣기
          </Button>
        )}
        <div className="composeAI">
          <textarea
            ref={input}
            rows={2}
            aria-label="AI에게 질문"
            placeholder="무엇이 궁금한가요?"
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
          <div>
            <small>
              {request
                ? "답변이 끝나면 전송할 수 있어요"
                : message.length > 4000
                  ? "4,000자까지 보낼 수 있어요"
                  : "Enter 전송 · Shift+Enter 줄바꿈"}
            </small>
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
                disabled={!message.trim() || message.length > 4000}
                onClick={send}
              >
                <ArrowUp />
              </Button>
            )}
          </div>
        </div>
        <small>
          질문과 이 글의 최근 대화 최대 6쌍을 Codex에 보내요. 계정 사용량이
          차감되며 웹 검색을 할 수 있어요.
        </small>
      </div>
    </aside>
  );
}
