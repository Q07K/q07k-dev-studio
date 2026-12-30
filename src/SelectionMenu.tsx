import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import type { ReactCodeMirrorRef } from "@uiw/react-codemirror";
import {
  ArrowUp,
  Check,
  Ellipsis,
  ExploreNoteIcon,
  ImagePlus,
  PassageMemoIcon,
  TrendingUp,
  X,
} from "./icons";
import {
  citePassage,
  type Citation,
  passage,
  quotedMessage,
  type Passage,
} from "./study";
import "./selection.css";
import { noteViewport } from "./editorViewport";

type Picked = {
  text: string;
  source?: Passage;
  range: Range;
  bound: HTMLElement;
};
type Action = "image" | "split" | "growth" | "quote";
type Props = {
  cm: RefObject<ReactCodeMirrorRef | null>;
  act: (action: Action, text: string, citation: Citation) => void;
  ask: (question: string, citation: Citation) => void;
  memo: (source: Passage, note: string) => void;
};

function pick(
  view: ReactCodeMirrorRef["view"],
  area: HTMLElement,
): Picked | undefined {
  const editor = area.classList.contains("cm-content");
  if (editor && view) {
    const { from, to } = view.state.selection.main;
    if (from === to) return;
    const source = passage(view.state.doc.toString(), from, to);
    const text = source.text.trim();
    if (!text) return;
    const start = view.domAtPos(from),
      end = view.domAtPos(to);
    const range = new Range();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
    return { text, source, range, bound: noteViewport(view.dom) };
  }
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return;
  const range = selection.getRangeAt(0).cloneRange();
  if (!area.contains(range.commonAncestorContainer)) return;
  const text = selection.toString().trim();
  const bound = area.closest<HTMLElement>(".studyScroll");
  if (!bound || !text) return;
  return { text, range, bound };
}

export function SelectionMenu({ cm, act, ask, memo }: Props) {
  const host = useRef<HTMLSpanElement>(null);
  const editing = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [selected, setSelected] = useState<Picked>();
  const [mode, setMode] = useState<"bar" | "ask" | "memo" | "more">("bar");
  const [value, setValue] = useState("");

  // Sample the finished selection once, after CodeMirror processes mouseup.
  useEffect(() => {
    const root = host.current!.closest(".editor")!;
    let start: HTMLElement | null = null,
      frame = 0;
    const area = (target: EventTarget | null) => {
      if (!(target instanceof Element) || !root.contains(target)) return null;
      return target.closest<HTMLElement>(
        ".paper .cm-content, .chat .turn > .prose, .chat .feedbackReview .prose",
      );
    };
    const read = (target: HTMLElement) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!target.isConnected || !target.getClientRects().length) return;
        setMode("bar");
        setValue("");
        const current = pick(cm.current?.view, target);
        editing.current = !!current?.source;
        setSelected(current);
      });
    };
    const down = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      start = null;
      if (box.current?.contains(e.target as Node)) return;
      setSelected(undefined);
      if (e.button === 0) start = area(e.target);
    };
    const up = () => {
      if (start) read(start);
      start = null;
    };
    const cancel = () => {
      start = null;
      cancelAnimationFrame(frame);
      setSelected(undefined);
    };
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape" && box.current) {
        e.preventDefault();
        e.stopPropagation();
        if (
          editing.current &&
          box.current.contains(document.activeElement) &&
          cm.current?.view?.state.selection.main.empty === false
        )
          cm.current.view.focus();
        cancel();
      } else if (!box.current?.contains(e.target as Node)) {
        if (
          e.key === "Tab" &&
          box.current &&
          !e.shiftKey &&
          box.current.querySelector(".pickBar,.pickList")
        ) {
          e.preventDefault();
          box.current.querySelector<HTMLElement>("button")?.focus();
        } else if (!["Shift", "Control", "Meta", "Alt"].includes(e.key))
          cancel();
      }
    };
    const endKey = (e: KeyboardEvent) => {
      const target = area(e.target);
      if (
        target &&
        ((e.shiftKey && /^(Arrow|Home|End|Page)/.test(e.key)) ||
          ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a"))
      )
        read(target);
    };
    document.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    document.addEventListener("keydown", key, true);
    document.addEventListener("keyup", endKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("keyup", endKey);
    };
  }, [cm]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!selected || !el) return;
    const { range, bound } = selected;
    function place() {
      if (!el) return;
      const bounds = bound.getBoundingClientRect();
      const rects = Array.from(range.getClientRects()).filter(
        (r) =>
          r.width > 0 &&
          r.height > 0 &&
          r.bottom > bounds.top &&
          r.top < bounds.bottom &&
          r.left < bounds.right &&
          r.right > bounds.left,
      );
      if (
        !rects.length ||
        !bound.isConnected ||
        getComputedStyle(bound).visibility === "hidden"
      ) {
        setSelected(undefined);
        return;
      }
      const first = rects[0],
        last = rects[rects.length - 1];
      const width = el.offsetWidth,
        height = el.offsetHeight;
      const top = first.top - height - 9;
      const above = top > 60 || last.bottom + height + 9 > innerHeight - 8;
      const y = above ? top : last.bottom + 9;
      const line = above ? first : last;
      const row = rects.filter((r) => Math.abs(r.top - line.top) < 5);
      const center =
        (Math.min(...row.map((r) => r.left)) +
          Math.max(...row.map((r) => r.right))) /
        2;
      const left = Math.max(8, Math.min(bounds.left, innerWidth - width - 8));
      const right = Math.min(
        innerWidth - width - 8,
        Math.max(left, bounds.right - width),
      );
      el.style.left =
        Math.max(left, Math.min(center - width / 2, right)) + "px";
      el.style.top = Math.max(60, Math.min(y, innerHeight - height - 8)) + "px";
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(el);
    observer.observe(bound);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    if (typeof Highlight !== "undefined")
      CSS.highlights.set("studio-quote", new Highlight(range));
    if (mode === "ask" || mode === "memo")
      input.current?.focus({ preventScroll: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      CSS.highlights?.delete("studio-quote");
    };
  }, [selected, mode]);

  if (!selected) return <span hidden ref={host} />;
  const { text, source } = selected;
  const citation = (): Citation =>
    source && cm.current?.view
      ? citePassage(cm.current.view.state.doc.toString(), source)
      : {
          text,
          sourceTurn:
            selected.range.startContainer.parentElement?.closest<HTMLElement>(
              "[data-turn]",
            )?.dataset.turn,
        };
  const perform = (action: Action) => {
    setSelected(undefined);
    act(action, text, citation());
  };
  const question = quotedMessage(text, value);
  const invalid = mode === "ask" && question.length > 4000;
  function submit() {
    if (!value.trim() || invalid) return;
    if (mode === "memo" && source) memo(source, value.trim());
    else ask(question, citation());
    setSelected(undefined);
  }
  return (
    <>
      <span hidden ref={host} />
      {createPortal(
        <div
          ref={box}
          className="selectionMenu"
          role="group"
          aria-label="선택 구절 작업"
          onMouseDown={(e) => {
            if (!(e.target instanceof HTMLTextAreaElement)) e.preventDefault();
          }}
          onBlur={(e) => {
            if (
              e.relatedTarget &&
              !e.currentTarget.contains(e.relatedTarget as Node)
            )
              setSelected(undefined);
          }}
        >
          {mode === "bar" ? (
            <div className="pickBar">
              <button onClick={() => setMode("ask")}>새 대화에서 질문</button>
              <i />
              <button title="질문에 인용 추가" onClick={() => perform("quote")}>
                인용
              </button>
              {source && (
                <>
                  <i />
                  <button
                    aria-label="메모"
                    title="메모"
                    onClick={() => setMode("memo")}
                  >
                    <PassageMemoIcon />
                  </button>
                </>
              )}
              <i />
              <button
                aria-label="더보기"
                title="더보기"
                onClick={() => setMode("more")}
              >
                <Ellipsis />
              </button>
            </div>
          ) : mode === "more" ? (
            <div className="pickList">
              <button onClick={() => perform("image")}>
                <ImagePlus />
                이미지 생성
              </button>
              <button onClick={() => perform("split")}>
                <ExploreNoteIcon />
                탐구 분리
              </button>
              {source && (
                <button onClick={() => perform("growth")}>
                  <TrendingUp />
                  성장 기록
                </button>
              )}
            </div>
          ) : (
            <div className="pickCompose">
              <div>
                <blockquote>{text}</blockquote>
                <button
                  aria-label="닫기"
                  onClick={() => setSelected(undefined)}
                >
                  <X />
                </button>
              </div>
              <div>
                <textarea
                  rows={1}
                  ref={input}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  aria-label={mode === "memo" ? "구절 메모" : "선택 구절 질문"}
                  placeholder={
                    mode === "memo" ? "메모 남기기" : "새 대화에서 질문하세요"
                  }
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing &&
                      e.keyCode !== 229
                    ) {
                      e.preventDefault();
                      submit();
                    }
                  }}
                />
                <button
                  className="pickSend"
                  aria-label={
                    mode === "memo" ? "메모 저장" : "선택 구절과 질문 전송"
                  }
                  disabled={invalid || !value.trim()}
                  onClick={submit}
                >
                  {mode === "memo" ? <Check /> : <ArrowUp />}
                </button>
              </div>
              {invalid && (
                <small>구절과 질문을 합쳐 4,000자까지 보낼 수 있어요.</small>
              )}
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
