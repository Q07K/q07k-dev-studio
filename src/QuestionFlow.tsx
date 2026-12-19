import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowUpRight,
  ChevronRight,
  Pencil,
  ReturnToAnswerIcon,
  Trash2,
  X,
} from "./icons";
import type { ReactCodeMirrorRef } from "@uiw/react-codemirror";
import {
  passageConversations,
  type ChatTurn,
  type FlowGroup,
  type Study,
} from "./study";
import { Button } from "./ui";
import type { FeedbackPinGroup } from "./feedback";
import { noteViewport } from "./editorViewport";
import "./questionFlow.css";

type Actions = {
  groups: FlowGroup[];
  branchReasons: Map<string, string>;
  study: Study;
  save: (patch: Partial<Study>) => void;
  openTurn: (turn: ChatTurn, part?: number) => void;
  reveal: (group: FlowGroup) => void;
};

function Question({
  turn,
  prompt,
  actions,
}: {
  turn: ChatTurn;
  prompt: string;
  actions: Actions;
}) {
  const [draft, setDraft] = useState<string>();
  const reason = turn.reason ?? actions.branchReasons.get(turn.id);
  function saveReason(text: string) {
    actions.save({
      chat: actions.study.chat?.map((t) =>
        t.id === turn.id ? { ...t, reason: text.trim() || undefined } : t,
      ),
    });
    setDraft(undefined);
  }
  return (
    <div className="flowQuestion">
      <button
        className="flowJump"
        title={prompt}
        onClick={() => actions.openTurn(turn)}
      >
        <span>{prompt}</span>
        <ArrowUpRight />
      </button>
      {draft === undefined ? (
        <button
          className={"flowWhy" + (reason ? " hasReason" : "")}
          onClick={() => setDraft(reason ?? "")}
        >
          {reason || "질문한 이유 추가"}
          <Pencil />
        </button>
      ) : (
        <form
          className="whyEditor"
          onSubmit={(e) => {
            e.preventDefault();
            saveReason(draft);
          }}
        >
          <textarea
            rows={2}
            autoFocus
            placeholder="왜 궁금했나요? · 비공개"
            aria-label="질문한 이유"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && !e.nativeEvent.isComposing) {
                e.stopPropagation();
                setDraft(undefined);
              }
            }}
          />
          <div>
            {turn.reason && (
              <Button
                type="button"
                size="icon"
                aria-label="이유 삭제"
                title="이유 삭제"
                onClick={() => saveReason("")}
              >
                <Trash2 />
              </Button>
            )}
            <Button
              type="button"
              className="ml-auto"
              size="sm"
              onClick={() => setDraft(undefined)}
            >
              취소
            </Button>
            <Button size="sm" variant="primary" disabled={!draft.trim()}>
              저장
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function Group({ group, actions }: { group: FlowGroup; actions: Actions }) {
  const parent =
    group.sourceTurn &&
    actions.study.chat?.find((t) => t.id === group.sourceTurn);
  return (
    <section className="flowGroup">
      {group.text &&
        (group.at >= 0 ? (
          <button
            className="flowSource"
            title={group.text}
            onClick={() => actions.reveal(group)}
          >
            <span>{group.text}</span>
            <ChevronRight />
          </button>
        ) : parent ? (
          <button
            className="flowSource"
            title="출발한 답변 보기"
            onClick={() => actions.openTurn(parent)}
          >
            <span>
              <small>Advisor 답변</small>
              {group.text}
            </span>
            <ReturnToAnswerIcon />
          </button>
        ) : (
          <div className="flowSource">
            <span>
              <small>원문 위치 확인 필요</small>
              {group.text}
            </span>
          </div>
        ))}
      {group.items.map((item) => (
        <Question key={item.turn.id} {...item} actions={actions} />
      ))}
    </section>
  );
}

export function FlowIndex(actions: Actions) {
  const quoted = actions.groups.filter((g) => g.text);
  const other = actions.groups.find((g) => !g.text);
  const [filter, setFilter] = useState("");
  if (!actions.groups.length) return null;
  const needle = filter.trim().toLocaleLowerCase();
  function visible(group: FlowGroup) {
    if (!needle || group.text.toLocaleLowerCase().includes(needle))
      return group;
    return {
      ...group,
      items: group.items.filter((i) =>
        [i.prompt, i.turn.reason ?? actions.branchReasons.get(i.turn.id)].some(
          (s) => s?.toLocaleLowerCase().includes(needle),
        ),
      ),
    };
  }
  const list = quoted.map(visible).filter((g) => g.items.length);
  const rest = other && visible(other);
  return (
    <div className="flowIndex">
      <div className="flowHeading">
        구절과 질문 <small>{actions.study.chat?.length}</small>
      </div>
      {(actions.study.chat?.length ?? 0) > 3 && (
        <input
          type="search"
          className="field"
          aria-label="학습 흐름 검색"
          placeholder="구절, 질문, 이유 찾기"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      )}
      <div className="flowList">
        {list.map((g) => (
          <Group key={g.key} group={g} actions={actions} />
        ))}
        {!!rest?.items.length && (
          <details
            key={needle ? "filtered" : "all"}
            open={!!needle || !quoted.length}
          >
            <summary>인용 없는 질문 · {rest.items.length}</summary>
            <Group group={rest} actions={actions} />
          </details>
        )}
        {!list.length && !rest?.items.length && (
          <small>일치하는 질문이 없어요.</small>
        )}
      </div>
    </div>
  );
}

type Pin = { key: string; left: number; top: number };
export function PassagePins({
  cm,
  selected,
  select,
  feedback,
  ...actions
}: Actions & {
  cm: RefObject<ReactCodeMirrorRef | null>;
  selected?: string;
  select: (key?: string) => void;
  feedback: FeedbackPinGroup[];
}) {
  const [pins, setPins] = useState<Pin[]>([]);
  const layer = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const groups = actions.groups;
  const group =
    feedback.find((g) => g.key === selected && g.choices.length > 1) ??
    groups.find((g) => g.key === selected);
  const isFeedback = group && "choices" in group;
  const heading = isFeedback ? "피드백 선택" : "이어갈 대화 선택";
  const pin = pins.find((p) => p.key === selected);
  // Measure visible endpoints only. The badges never become editable document content.
  useLayoutEffect(() => {
    const root = layer.current;
    if (!root || (!feedback.length && !groups.some((g) => g.at >= 0))) {
      setPins([]);
      return;
    }
    let frame = 0;
    function measure() {
      const view = cm.current?.view;
      if (!root || !view) {
        schedule();
        return;
      }
      const rect = root.getBoundingClientRect();
      const bounds = noteViewport(root).getBoundingClientRect();
      const next: Pin[] = [];
      if (
        rect.width &&
        rect.height &&
        getComputedStyle(root).visibility !== "hidden"
      ) {
        for (const g of [...groups, ...feedback]) {
          const comment = "choices" in g;
          const end = comment ? g.at : g.at + g.text.length;
          if (
            g.at < 0 ||
            end > view.state.doc.length ||
            end < view.viewport.from ||
            end > view.viewport.to
          )
            continue;
          const pos = view.coordsAtPos(end, comment ? 1 : -1);
          if (!pos || pos.bottom < bounds.top + 5 || pos.top >= bounds.bottom)
            continue;
          let left = comment
            ? rect.width - 25
            : Math.max(0, Math.min(rect.width - 25, pos.right - rect.left - 8));
          let top = Math.max(0, pos.top - rect.top + (comment ? 1 : -16));
          if (comment) {
            while (
              next.some(
                (p) =>
                  Math.abs(p.top - top) < 19 && Math.abs(p.left - left) < 23,
              )
            )
              top += 20;
            next.push({ key: g.key, left, top });
            continue;
          }
          while (
            next.some(
              (p) => Math.abs(p.top - top) < 19 && Math.abs(p.left - left) < 23,
            )
          )
            left += 24;
          if (left > rect.width - 25) {
            left = rect.width - 25;
            while (
              next.some(
                (p) =>
                  Math.abs(p.top - top) < 19 && Math.abs(p.left - left) < 23,
              )
            )
              left -= 24;
          }
          if (left >= 0) next.push({ key: g.key, left, top });
        }
      }
      setPins((old) =>
        old.length === next.length &&
        next.every(
          (p, i) =>
            p.key === old[i].key &&
            p.top === old[i].top &&
            p.left === old[i].left,
        )
          ? old
          : next,
      );
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    }
    const resize = new ResizeObserver(schedule);
    resize.observe(root);
    const content = root.parentElement?.querySelector(".cm-content");
    if (content) resize.observe(content);
    document.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      document.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
    };
  }, [groups, feedback, cm]);
  useLayoutEffect(() => {
    const el = box.current,
      rect = layer.current?.getBoundingClientRect();
    if (!el || !pin || !rect) return;
    function position() {
      if (!el || !pin || !rect) return;
      const x = rect.left + pin.left,
        y = rect.top + pin.top;
      el.style.left =
        Math.max(
          Math.min(rect.left, innerWidth - el.offsetWidth - 8),
          Math.min(innerWidth - el.offsetWidth - 8, x + 24 - el.offsetWidth),
        ) + "px";
      el.style.top =
        Math.max(
          56,
          Math.min(
            innerHeight - el.offsetHeight - 8,
            y - el.offsetHeight > 62 ? y - el.offsetHeight - 6 : y + 44,
          ),
        ) + "px";
    }
    position();
    const resize = new ResizeObserver(position);
    resize.observe(el);
    return () => resize.disconnect();
  }, [pin]);
  useEffect(() => {
    if (!selected) return;
    if (!pin || !group) {
      select(undefined);
      return;
    }
    function dismiss(e: PointerEvent) {
      if (
        !box.current?.contains(e.target as Node) &&
        !layer.current?.contains(e.target as Node)
      )
        select(undefined);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && !e.isComposing) select(undefined);
    }
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", escape);
    };
  }, [selected, pin, group, select]);
  return (
    <div ref={layer} className="passagePins">
      {pins.map((p) => {
        const item = feedback.find((f) => f.key === p.key);
        if (item) {
          const count = item.choices.length;
          const single = count === 1 ? item.choices[0] : undefined;
          const label = single
            ? "피드백 열기 · " + single.label
            : `미확인 피드백 ${count}개 · 피드백 선택`;
          return (
            <button
              key={p.key}
              className="passagePin feedbackPin"
              style={{ left: p.left, top: p.top }}
              title={label}
              aria-label={single ? label : label + " · " + item.text}
              aria-expanded={single ? undefined : p.key === selected}
              aria-haspopup={single ? undefined : "dialog"}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                if (single) actions.openTurn(single.turn, single.part);
                else select(p.key === selected ? undefined : p.key);
              }}
            >
              {count}
            </button>
          );
        }
        const g = groups.find((g) => g.key === p.key);
        if (!g) return null;
        const choices = passageConversations(g);
        const single = choices.length === 1 ? choices[0] : undefined;
        const action = single
          ? "대화 이어가기 · " + single.prompt
          : "이어갈 대화 선택";
        return (
          <button
            key={p.key}
            className="passagePin"
            style={{ left: p.left, top: p.top }}
            aria-label={g.text + " · 질문 " + g.items.length + "개 · " + action}
            aria-expanded={single ? undefined : p.key === selected}
            aria-haspopup={single ? undefined : "dialog"}
            title={action}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              if (single) actions.openTurn(single.turn);
              else select(p.key === selected ? undefined : p.key);
            }}
          >
            {g.items.length}
          </button>
        );
      })}
      {pin &&
        group &&
        createPortal(
          <div
            className="questionPopover"
            key={group.key}
            ref={box}
            role="dialog"
            aria-label={heading}
          >
            <Button
              className="closeFlow"
              size="icon"
              aria-label={isFeedback ? "피드백 목록 닫기" : "질문 목록 닫기"}
              onClick={() => select(undefined)}
            >
              <X />
            </Button>
            <strong>{heading}</strong>
            <div className="flowSource">
              <span>{group.text}</span>
            </div>
            {isFeedback
              ? group.choices.map(({ turn, part, label, preview }, index) => (
                  <button
                    className="resumeChoice"
                    key={turn.id + "/" + part}
                    autoFocus={index === 0}
                    onClick={() => actions.openTurn(turn, part)}
                  >
                    <span>{label}</span>
                    <ArrowUpRight />
                    <small>
                      v{turn.feedbackVersion} 원문{preview && " · " + preview}
                    </small>
                  </button>
                ))
              : passageConversations(group).map(({ turn, prompt }) => {
                  const preview =
                    turn.reason ||
                    actions.branchReasons.get(turn.id) ||
                    turn.answer;
                  return (
                    <button
                      key={turn.id}
                      className="resumeChoice"
                      onClick={() => actions.openTurn(turn)}
                    >
                      <span>{prompt}</span>
                      <ArrowUpRight />
                      {preview && <small>{preview}</small>}
                    </button>
                  );
                })}
          </div>,
          document.body,
        )}
    </div>
  );
}
