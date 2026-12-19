import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import type { ReactCodeMirrorRef } from "@uiw/react-codemirror";
import type { EditorView } from "@codemirror/view";
import { noteViewport } from "./editorViewport";
import { isolateHistory } from "@codemirror/commands";
import {
  ArrowDown,
  ArrowUp,
  CodeXml,
  GripVertical,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  ImagePlus,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Plus,
  Quote,
  Search,
  Table2,
  Type,
} from "./icons";
import {
  applyBlock,
  blockIndex,
  documentBlocks,
  moveBlock,
  type Kind,
} from "./blocks";
import "./blocks.css";

type Command = [Kind, string, typeof Type, string];
const commands: Command[] = [
  ["text", "텍스트", Type, ""],
  ["h1", "제목 1", Heading1, "#"],
  ["h2", "제목 2", Heading2, "##"],
  ["h3", "제목 3", Heading3, "###"],
  ["h4", "제목 4", Heading4, "####"],
  ["bullet", "글머리 기호 목록", List, "-"],
  ["number", "번호 매기기 목록", ListOrdered, "1."],
  ["task", "할 일 목록", ListChecks, "[ ]"],
  ["quote", "인용", Quote, ">"],
  ["divider", "구분선", Minus, "***"],
  ["code", "코드 블록", CodeXml, "```"],
  ["table", "표", Table2, "|"],
  ["image", "이미지 생성 · 가져오기", ImagePlus, ""],
];
type Change = ReturnType<typeof applyBlock> | ReturnType<typeof moveBlock>;
function commit(view: EditorView, change: Change) {
  if (change)
    view.dispatch({
      ...change,
      annotations: isolateHistory.of("full"),
      scrollIntoView: true,
    });
  view.focus();
}
export function moveBy(view: EditorView, at: number, direction: number) {
  const doc = view.state.doc,
    blocks = documentBlocks(doc),
    source = blockIndex(blocks, at);
  commit(view, moveBlock(doc, blocks, source, source + direction, at));
}
export type MenuTarget = { at: number; mode: "plus" | "slash" | "move" };
type Props = {
  cm: RefObject<ReactCodeMirrorRef | null>;
  cursor: number;
  body: string;
  menu?: MenuTarget;
  setMenu: (next?: MenuTarget) => void;
  image: () => void;
};
function lineAtY(view: EditorView, y: number) {
  return view.lineBlockAtHeight(Math.max(0, y - view.documentTop));
}
// A heading may wrap. Align with its first visual line, including the top inset.
function firstLine(
  view: EditorView,
  line: ReturnType<EditorView["lineBlockAt"]>,
) {
  const { node } = view.domAtPos(line.from);
  const element = (
    node instanceof Element ? node : node.parentElement
  )?.closest(".cm-line");
  const style = element && getComputedStyle(element);
  const top = view.documentTop + line.top;
  return {
    top: top + (style ? parseFloat(style.paddingTop) : 0),
    height: Math.min(
      line.height,
      (style && parseFloat(style.lineHeight)) || view.defaultLineHeight,
    ),
  };
}
export function BlockTools({ cm, cursor, body, menu, setMenu, image }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const stop = useRef<(() => void) | undefined>(undefined);
  const [slot, setSlot] = useState<{ at: number; top: number }>();
  const [drop, setDrop] = useState<{ top: number; label: string }>();
  useLayoutEffect(() => {
    const wrap = host.current!.parentElement!;
    const viewport = noteViewport(wrap);
    let frame = 0;
    let y: number | undefined;
    function sync() {
      const v = cm.current?.view;
      if (!v) {
        frame = requestAnimationFrame(sync);
        return;
      }
      const rect = wrap.getBoundingClientRect();
      const line =
        y !== undefined && !menu
          ? lineAtY(v, y)
          : v.lineBlockAt(Math.min(menu?.at ?? cursor, v.state.doc.length));
      const first = firstLine(v, line);
      const top = first.top - rect.top + (first.height - 24) / 2;
      setSlot((old) =>
        top < -8 || top + 16 > rect.height
          ? undefined
          : old?.top === top && old.at === line.from
            ? old
            : { top, at: line.from },
      );
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(sync);
    }
    function hover(e: PointerEvent) {
      if (e.buttons || stop.current || menu) return;
      y = e.clientY;
      schedule();
    }
    function reset() {
      y = undefined;
      schedule();
    }
    const resize = new ResizeObserver(schedule);
    resize.observe(wrap);
    const content = wrap.querySelector(".cm-content");
    if (content) resize.observe(content);
    wrap.addEventListener("pointermove", hover);
    wrap.addEventListener("pointerleave", reset);
    viewport.addEventListener("scroll", schedule);
    schedule();
    return () => {
      resize.disconnect();
      wrap.removeEventListener("pointermove", hover);
      wrap.removeEventListener("pointerleave", reset);
      viewport.removeEventListener("scroll", schedule);
      cancelAnimationFrame(frame);
    };
  }, [cursor, cm, body, menu, drop === undefined]);
  useEffect(() => () => stop.current?.(), []);
  function drag(e: ReactPointerEvent<HTMLButtonElement>) {
    const v = cm.current?.view,
      wrap = host.current?.parentElement;
    if (e.button !== 0 || !slot || !v || !wrap || stop.current) return;
    e.preventDefault();
    const doc = v.state.doc,
      blocks = documentBlocks(doc);
    const source = blockIndex(blocks, slot.at);
    if (source < 0) return;
    const at = slot.at,
      startY = e.clientY,
      startX = e.clientX;
    const handle = e.currentTarget;
    const viewport = noteViewport(wrap);
    handle.setPointerCapture(e.pointerId);
    let target = source,
      frame = 0,
      moving = false,
      y = startY;
    const label = doc.sliceString(
      blocks[source].from,
      Math.min(blocks[source].to, blocks[source].from + 60),
    );
    const update = () => {
      cancelAnimationFrame(frame);
      const bounds = viewport.getBoundingClientRect();
      const speed = y < bounds.top + 30 ? -12 : y > bounds.bottom - 30 ? 12 : 0;
      if (speed) {
        const old = viewport.scrollTop;
        viewport.scrollTop += speed;
        if (old !== viewport.scrollTop) frame = requestAnimationFrame(update);
      }
      const rect = wrap.getBoundingClientRect();
      const line = lineAtY(v, y);
      let index = blocks.findIndex((b) => b.to >= line.from);
      if (index < 0) index = blocks.length;
      const over = blocks[index];
      if (over && line.from >= over.from) {
        const mid =
          (v.lineBlockAt(over.from).top + v.lineBlockAt(over.to).bottom) / 2;
        if (y - v.documentTop >= mid) index++;
      }
      target = index > source ? index - 1 : index;
      const pos =
        index === blocks.length
          ? v.lineBlockAt(blocks.at(-1)!.to).bottom
          : v.lineBlockAt(blocks[index].from).top;
      setDrop({
        top: Math.max(
          1,
          Math.min(rect.height - 3, v.documentTop + pos - rect.top),
        ),
        label,
      });
    };
    const move = (event: PointerEvent) => {
      if (
        !moving &&
        Math.hypot(event.clientX - startX, event.clientY - startY) < 4
      )
        return;
      moving = true;
      y = event.clientY;
      update();
    };
    const cancel = () => {
      cancelAnimationFrame(frame);
      stop.current = undefined;
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("lostpointercapture", cancel);
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("blur", cancel);
      if (handle.hasPointerCapture(e.pointerId))
        handle.releasePointerCapture(e.pointerId);
      setDrop(undefined);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancel();
    };
    const end = (event: PointerEvent) => {
      const rect = wrap.getBoundingClientRect();
      cancel();
      if (doc !== v.state.doc) return;
      if (!moving) setMenu({ at, mode: "move" });
      else if (
        event.clientX >= rect.left - 10 &&
        event.clientX <= rect.right + 10
      )
        commit(v, moveBlock(doc, blocks, source, target, at));
    };
    stop.current = cancel;
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("lostpointercapture", cancel);
    window.addEventListener("keydown", escape, true);
    window.addEventListener("blur", cancel);
  }
  const view = cm.current?.view;
  return (
    <div className="blockLayer" ref={host}>
      <div
        className="blockTools"
        style={{
          top: slot?.top,
          visibility: slot || drop ? "visible" : "hidden",
          opacity: drop ? 0 : undefined,
        }}
      >
        <button
          aria-label="블록 추가"
          title="이 줄의 블록 선택"
          aria-expanded={!!menu && menu.mode !== "move"}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() =>
            slot && setMenu(menu ? undefined : { at: slot.at, mode: "plus" })
          }
        >
          <Plus />
        </button>
        <button
          aria-label="블록 이동"
          title="끌어서 이동 · Alt + ↑ / ↓"
          className="blockGrip"
          onPointerDown={drag}
          onClick={(e) => {
            if (e.detail === 0 && slot) setMenu({ at: slot.at, mode: "move" });
          }}
        >
          <GripVertical />
        </button>
      </div>
      {drop && (
        <div className="blockDrop" style={{ top: drop.top }}>
          <span style={{ top: drop.top < 38 ? 6 : -34 }}>{drop.label}</span>
        </div>
      )}
      {menu && view && (
        <BlockPicker
          view={view}
          menu={menu}
          close={() => setMenu()}
          image={image}
        />
      )}
    </div>
  );
}

function BlockPicker({
  view,
  menu,
  close,
  image,
}: {
  view: EditorView;
  menu: MenuTarget;
  close: () => void;
  image: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const moving = menu.mode === "move";
  const q = query.toLowerCase().replaceAll(" ", "");
  const filtered = commands.filter(([kind, label, , key]) =>
    [kind, label, key].some((s) => s.replaceAll(" ", "").includes(q)),
  );
  const count = moving ? 2 : filtered.length;
  function dismiss() {
    close();
    view.focus();
  }
  function pick(i: number) {
    close();
    if (moving) {
      moveBy(view, menu.at, i === 0 ? -1 : 1);
      return;
    }
    const kind = filtered[i][0];
    commit(
      view,
      applyBlock(view.state.doc, menu.at, kind, menu.mode === "slash"),
    );
    if (kind === "image") image();
  }
  useLayoutEffect(() => {
    const el = box.current!;
    const rect = view.dom.getBoundingClientRect(),
      line = view.lineBlockAt(menu.at);
    const first = firstLine(view, line);
    const y = first.top,
      below = y + first.height + 4;
    const above = y - 62,
      available = innerHeight - below - 8;
    const up = available < 360 && above > available;
    el.style.left =
      Math.max(8, Math.min(rect.left + 2, innerWidth - el.offsetWidth - 8)) +
      "px";
    el.style.maxHeight = Math.min(450, up ? above : available) + "px";
    el.style.top = (up ? y - el.offsetHeight - 5 : below) + "px";
  }, [menu, view, count]);
  useLayoutEffect(() => {
    box.current
      ?.querySelector<HTMLElement>("input,button")
      ?.focus({ preventScroll: true });
  }, [menu]);
  useLayoutEffect(() => {
    box.current?.querySelector(".active")?.scrollIntoView({ block: "nearest" });
  }, [index, query]);
  useEffect(() => {
    function outside(e: Event) {
      const target = e.target as HTMLElement;
      if (!box.current?.contains(target) && !target.closest?.(".blockTools"))
        close();
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    const viewport = noteViewport(view.dom);
    viewport.addEventListener("scroll", close);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      viewport.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
    };
  }, [view, close]);
  return createPortal(
    <div
      className="blockPicker"
      ref={box}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (!["Escape", "ArrowDown", "ArrowUp", "Enter"].includes(e.key))
          return;
        if (
          e.key === "Enter" &&
          (e.target as HTMLElement).tagName === "BUTTON" &&
          (!moving || !(e.target as HTMLElement).hasAttribute("role"))
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === "Escape") dismiss();
        else if (count && e.key === "Enter") pick(index);
        else if (count)
          setIndex((index + (e.key === "ArrowDown" ? 1 : -1) + count) % count);
      }}
    >
      {!moving && (
        <label>
          <Search />
          <input
            placeholder="블록 검색"
            aria-label="블록 검색"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
          />
        </label>
      )}
      <div role="menu" aria-label={moving ? "블록 이동" : "블록 목록"}>
        {!moving && !q && <small>기본 블록</small>}
        {moving
          ? [ArrowUp, ArrowDown].map((Icon, i) => (
              <button
                role="menuitem"
                key={i}
                className={index === i ? "active" : ""}
                onFocus={() => setIndex(i)}
                onClick={() => pick(i)}
              >
                <Icon />
                {i === 0 ? "위로 이동" : "아래로 이동"}
                <kbd>Alt + {i === 0 ? "↑" : "↓"}</kbd>
              </button>
            ))
          : filtered.map(([kind, label, Icon, key], i) => (
              <Fragment key={kind}>
                {!q && kind === "divider" && <small>구분선과 콘텐츠</small>}
                <button
                  role="menuitem"
                  aria-label={label}
                  className={index === i ? "active" : ""}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(i)}
                >
                  <Icon />
                  {label}
                  <kbd>{key}</kbd>
                </button>
              </Fragment>
            ))}
        {!count && <p>일치하는 블록이 없어요.</p>}
      </div>
      <button onClick={dismiss}>
        메뉴 닫기<kbd>Esc</kbd>
      </button>
    </div>,
    document.body,
  );
}
