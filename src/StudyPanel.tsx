import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  CornerDownRight,
  History,
  MessageCircleQuestion,
  Plus,
} from "./icons";
import { when, type Draft } from "./model";
import { Button } from "./ui";
import { PanelHeader } from "./WritingPanel";
import { currentCheck } from "./reflection";
import { Comparison } from "./ReflectionPanel";
import {
  addQuestion,
  locate,
  outstanding,
  revisitTitle,
  revisitTurns,
  type Inquiry,
  type Study,
} from "./study";

export type Panel = "list" | "new" | { id: string };
type SaveStudy = (patch: Partial<Study>) => void;

export function StudyPanel({
  study,
  body,
  panel,
  open,
  save,
  start,
  toChat,
  jump,
}: {
  study: Study;
  body: string;
  panel: Panel;
  open: (p: Panel | null) => void;
  save: SaveStudy;
  start: (parent?: Inquiry) => void;
  toChat: (text: string) => void;
  jump: (q: Inquiry) => void;
}) {
  const { questions, pending } = study;
  const focused =
    typeof panel === "object"
      ? questions.find((q) => q.id === panel.id)
      : undefined;
  const parentId = panel === "new" ? pending?.parent : focused?.parent;
  const parent = questions.find((q) => q.id === parentId);
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroll.current?.scrollTo(0, 0);
  }, [panel]);
  function item(q: Inquiry) {
    const parentIndex = questions.findIndex((p) => p.id === q.parent);
    return (
      <button
        type="button"
        className="studyItem"
        key={q.id}
        onClick={() => open({ id: q.id })}
      >
        <small>
          {q.answeredAt ? <Check /> : <MessageCircleQuestion />}
          {q.answeredAt ? "답변함" : "보류"} · {when(q.time)}
        </small>
        <strong>
          {questions.indexOf(q) + 1}. {q.text}
        </strong>
        {parentIndex >= 0 && (
          <span>
            <CornerDownRight />
            {parentIndex + 1}번에서 이어진 질문
          </span>
        )}
      </button>
    );
  }
  function patch(q: Inquiry, changes: Partial<Inquiry>) {
    save({
      questions: questions.map((old) =>
        old.id === q.id ? { ...old, ...changes } : old,
      ),
    });
  }
  return (
    <aside className="studySide" aria-label="탐구 기록">
      <PanelHeader tool="study" privacy="비공개 · 이 PC에 작성 순서대로 저장">
        {panel !== "list" && (
          <Button
            size="icon"
            aria-label="질문 목록"
            onClick={() => open("list")}
          >
            <ArrowLeft />
          </Button>
        )}
      </PanelHeader>
      <div className="studyScroll" ref={scroll}>
        {panel !== "list" && (
          <h3>{panel === "new" ? "나만의 구절 메모" : "질문 살펴보기"}</h3>
        )}
        {panel === "list" && (
          <>
            <details open={!!study.goal || undefined}>
              <summary>오늘의 목표 (선택)</summary>
              <textarea
                aria-label="오늘의 목표"
                value={study.goal}
                onChange={(e) => save({ goal: e.target.value })}
              />
              {study.goal.trim() && (
                <Button size="sm" onClick={() => toChat(study.goal)}>
                  대화창으로 가져오기
                </Button>
              )}
            </details>
            {pending && (
              <Button size="sm" variant="outline" onClick={() => open("new")}>
                쓰던 질문 계속하기
              </Button>
            )}
            {!questions.length && (
              <small className="studyHint">본문 구절 선택 후 질문 추가</small>
            )}
            {questions.map(item)}
            {!pending && (
              <Button size="sm" variant="outline" onClick={() => start()}>
                <Plus />
                질문 추가
              </Button>
            )}
          </>
        )}
        {parent && (
          <button
            className="parentQuestion"
            onClick={() => open({ id: parent.id })}
          >
            <ArrowLeft />
            이전 질문 · {parent.text}
          </button>
        )}
        {panel === "new" && pending && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!pending.text.trim()) return;
              const id = crypto.randomUUID();
              const next = addQuestion(study, id, Date.now());
              save({ questions: next.questions, pending: undefined });
              open({ id });
            }}
          >
            <blockquote>{pending.source.text}</blockquote>
            {locate(body, pending.source) < 0 && (
              <small>본문 위치를 확인할 수 없어 당시 구절만 남겨요.</small>
            )}
            <label>
              궁금한 점
              <textarea
                autoFocus
                required
                rows={3}
                placeholder="무엇이 궁금해졌나요?"
                value={pending.text}
                onChange={(e) =>
                  save({ pending: { ...pending, text: e.target.value } })
                }
              />
            </label>
            <details open={!!pending.reason || undefined}>
              <summary>탐구하는 이유 (선택)</summary>
              <textarea
                aria-label="탐구하는 이유"
                rows={2}
                placeholder="이걸 알면 어떤 판단에 도움이 될까요?"
                value={pending.reason}
                onChange={(e) =>
                  save({ pending: { ...pending, reason: e.target.value } })
                }
              />
            </details>
            <div className="studyActions">
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!pending.text.trim()}
              >
                질문 저장
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  save({ pending: undefined });
                  open("list");
                }}
              >
                취소
              </Button>
            </div>
          </form>
        )}
        {focused && (
          <div key={focused.id} className="studyDetail">
            <small>
              {when(focused.time)} · {focused.answeredAt ? "답변함" : "보류"}
            </small>
            <h3>{focused.text}</h3>
            <Button
              size="sm"
              variant="outline"
              onClick={() => toChat(focused.text)}
            >
              대화창으로 가져오기
            </Button>
            {focused.goal && (
              <p>
                <small>당시 목표</small>
                {focused.goal}
              </p>
            )}
            {focused.reason && (
              <p>
                <small>탐구한 이유</small>
                {focused.reason}
              </p>
            )}
            <blockquote>{focused.source.text}</blockquote>
            {locate(body, focused.source) < 0 ? (
              <small>
                지금 본문에서 위치를 확정할 수 없어 당시 구절만 표시해요.
              </small>
            ) : (
              <Button variant="outline" size="sm" onClick={() => jump(focused)}>
                본문으로 돌아가기
                <ArrowUpRight />
              </Button>
            )}
            <label>
              내 답변
              <textarea
                rows={4}
                placeholder="내가 이해한 만큼 적어 보세요."
                value={focused.answer}
                onChange={(e) =>
                  patch(focused, {
                    answer: e.target.value,
                    answeredAt: undefined,
                  })
                }
              />
            </label>
            <div className="studyActions">
              {focused.answeredAt ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => patch(focused, { answeredAt: undefined })}
                >
                  다시 열기
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!focused.answer.trim()}
                  onClick={() => {
                    patch(focused, { answeredAt: Date.now() });
                    open("list");
                  }}
                >
                  <Check />
                  답변 완료
                </Button>
              )}
              {!focused.answeredAt && (
                <Button size="sm" onClick={() => open(null)}>
                  나중에 보기
                </Button>
              )}
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => start(focused)}
              disabled={!!pending}
            >
              <CornerDownRight />
              파생 질문 남기기
            </Button>
            {pending && (
              <button className="parentQuestion" onClick={() => open("new")}>
                쓰던 질문 계속하기
              </button>
            )}
            {questions.filter((q) => q.parent === focused.id).map(item)}
          </div>
        )}
      </div>
    </aside>
  );
}

export function WrapUp({
  draft,
  study,
  close,
  finish,
}: {
  draft: Draft;
  study: Study;
  close: () => void;
  finish: (question: string) => Promise<boolean>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const left = outstanding(study);
  const saved = revisitTurns(study);
  const check = currentCheck(study);
  const [next, setNext] = useState(study.resume?.question ?? "");
  const notes = study.chat?.filter((t) => t.savedReply).slice(-3) ?? [];
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="studyDialog"
      aria-labelledby="wrap-heading"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) close();
      }}
    >
      <div className="studySummary">
        <small className="studyHint">
          <History />
          학습 마무리 ·{" "}
          {draft.title || (check ? "내 설명의 근거 확인" : "제목 없는 글")}
        </small>
        <h2 id="wrap-heading">{study.goal || "오늘은 여기까지"}</h2>
        {check && <Comparison turn={check} />}
        {check?.reflection?.draft && (
          <small>다시 쓰던 설명은 임시 저장돼요.</small>
        )}
        {!check && notes.length > 0 && (
          <details open>
            <summary>대화에서 담은 말</summary>
            {notes.map((t) => (
              <p key={t.id}>{t.savedReply}</p>
            ))}
          </details>
        )}
        <label className="nextStudy">
          다음에 이어갈 질문 <small>선택</small>
          <textarea
            className="field"
            rows={2}
            maxLength={500}
            disabled={saving}
            placeholder="다음에 확인하고 싶은 게 있나요?"
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </label>
        <small className="studyHint">
          남은 질문은 그대로 두고 마쳐도 돼요.
        </small>
        {study.position?.excerpt && (
          <>
            <small>마지막으로 쓰던 문단</small>
            <blockquote>{study.position.excerpt}</blockquote>
          </>
        )}
        {study.questions.length > 0 && (
          <details>
            <summary>
              <ChevronRight />
              탐구한 순서 · {study.questions.length}개
            </summary>
            {study.questions.map((q, i) => (
              <p key={q.id}>
                {i + 1}. {q.text}{" "}
                <small>{q.answeredAt ? "답변함" : "보류"}</small>
              </p>
            ))}
          </details>
        )}
        {!!(left.length + saved.length) && (
          <details>
            <summary>
              <ChevronRight />
              다시 볼 질문 {left.length + saved.length}개
            </summary>
            {saved.map((t) => (
              <p key={t.id}>{revisitTitle(t)}</p>
            ))}
            {left.map((q) => (
              <p key={q.id}>{q.text}</p>
            ))}
          </details>
        )}

        {failed && (
          <p role="alert" className="red">
            저장하지 못했어요. 입력한 내용을 유지하고 있어요.
          </p>
        )}
      </div>
      <footer>
        <Button onClick={close} disabled={saving}>
          계속 공부하기
        </Button>
        <Button
          variant="primary"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            if (!(await finish(next))) {
              setSaving(false);
              setFailed(true);
            }
          }}
        >
          <Check />
          {saving ? "저장 중…" : failed ? "다시 저장" : "마치고 홈으로"}
        </Button>
      </footer>
    </dialog>
  );
}
