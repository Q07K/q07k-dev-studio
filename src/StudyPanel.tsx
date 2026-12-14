import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  CornerDownRight,
  History,
  LockKeyhole,
  MessageCircleQuestion,
  Plus,
  X,
} from "lucide-react";
import { when, type Draft } from "./model";
import { Button } from "./ui";
import {
  addQuestion,
  locate,
  outstanding,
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
      <header>
        {panel !== "list" && (
          <Button
            size="icon"
            aria-label="질문 목록"
            onClick={() => open("list")}
          >
            <ArrowLeft />
          </Button>
        )}
        <h3>
          {panel === "new"
            ? "나만의 구절 메모"
            : focused
              ? "질문 살펴보기"
              : "탐구 기록"}
        </h3>
        <Button
          className="ml-auto"
          size="icon"
          aria-label="탐구 기록 닫기"
          onClick={() => open(null)}
        >
          <X />
        </Button>
      </header>
      <div className="studyScroll" ref={scroll}>
        {panel === "list" && (
          <>
            <small className="studyHint">
              <LockKeyhole /> 나만 보는 기록 · 작성 순서
            </small>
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
              <div className="studyEmpty">
                <MessageCircleQuestion />
                <strong>어디에서 궁금해졌나요?</strong>
                <p>
                  본문에서 한 구절을 선택하고 질문을 남겨 보세요. 글의 순서를
                  바꿔도 여기에는 처음 탐구한 순서가 남아요.
                </p>
              </div>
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
            {pending.source.ambiguous && (
              <small>
                같은 구절이 여러 곳에 있어요. 위치 표시 없이 원문을 남겨요.
              </small>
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
            <small>본문과 별도로 이 PC에만 보관해요.</small>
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
  finish: () => Promise<boolean>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const left = outstanding(study);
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
          학습 마무리 · {draft.title || "제목 없는 글"}
        </small>
        <h2 id="wrap-heading">{study.goal || "오늘은 여기까지"}</h2>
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
        {!!left.length && (
          <details>
            <summary>
              <ChevronRight />
              남은 질문 {left.length}개
            </summary>
            {left.map((q) => (
              <p key={q.id}>{q.text}</p>
            ))}
          </details>
        )}
        {study.pending && <small>작성 중인 질문도 함께 보관해요.</small>}
        <p className="studyHint">
          남은 질문은 다음에 이어가도 돼요. 본문은 그대로 유지돼요.
        </p>
        {failed && (
          <p role="alert" className="red">
            저장하지 못했어요. 입력한 내용을 유지하고 있어요.
          </p>
        )}
      </div>
      <footer>
        <Button onClick={close} disabled={saving}>
          계속 쓰기
        </Button>
        <Button
          variant="primary"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            if (!(await finish())) {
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
