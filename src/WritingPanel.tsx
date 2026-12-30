import {
  Activity,
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  BookOpen,
  Check,
  Ellipsis,
  LearningFlowIcon,
  History,
  MessageCircleQuestion,
  StudyHistoryIcon,
  Upload,
} from "./icons";
import { NoteMenu } from "./NoteMenu";
import { loadPanelWidth, panelSplit, savePanelWidth } from "./panelSplit";
import { Button, Hint } from "./ui";

const tools = {
  topic: ["학습 기록", BookOpen],
  chat: ["Advisor", MessageCircleQuestion],
  versions: ["버전", History],
  research: ["참고 자료", BookOpen],
  metadata: ["발행 준비", Upload],
  tools: ["노트 도구", Ellipsis],
  paths: ["학습 흐름", LearningFlowIcon],
  study: ["탐구 기록", StudyHistoryIcon],
} as const;
export type WritingTool = keyof typeof tools;
type PanelControls = {
  topic?: boolean;
  select: (next: WritingTool) => void;
};
export const WritingControls = createContext<PanelControls | null>(null);

export function PanelDivider() {
  const handle = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: number;
    x: number;
    paper: number;
    panelWidth?: number;
  } | null>(null);
  const [{ width, gap }, setSize] = useState({ width: 0, gap: 0 });
  const [panelWidth, setPanelWidth] = useState(loadPanelWidth);
  const [moving, setMoving] = useState(false);

  useLayoutEffect(() => {
    const divider = handle.current!;
    const grid = divider.parentElement!;
    function measure() {
      const gap = divider.offsetWidth;
      if (!gap) return;
      setSize({ width: grid.clientWidth, gap });
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    observer.observe(divider);
    return () => observer.disconnect();
  }, []);

  const { space, min, max, paper, clamp } = panelSplit(width, gap, panelWidth);
  const percent = (width: number) =>
    space ? Math.round((100 * width) / space) : 0;
  const left = percent(paper);
  useLayoutEffect(() => {
    if (space)
      handle.current!.parentElement!.style.setProperty(
        "--panel-width",
        space - paper + "px",
      );
  }, [space, paper]);

  function resize(width: number) {
    const next = clamp(width);
    if (!space || (next === paper && drag.current?.panelWidth === undefined))
      return;
    const panel = space - next;
    setPanelWidth(panel);
    if (drag.current) drag.current.panelWidth = panel;
    else savePanelWidth(panel);
  }
  function follow(y: number) {
    const node = handle.current!;
    node.style.setProperty(
      "--handle-y",
      y - node.getBoundingClientRect().top + "px",
    );
  }
  function end(id: number) {
    if (drag.current?.id !== id) return;
    if (drag.current.panelWidth !== undefined)
      savePanelWidth(drag.current.panelWidth);
    drag.current = null;
    setMoving(false);
  }

  return (
    <div
      ref={handle}
      className={moving ? "panelDivider moving" : "panelDivider"}
      role="separator"
      tabIndex={0}
      aria-label="본문 너비 조절"
      aria-controls="manuscript"
      aria-orientation="vertical"
      aria-valuemin={percent(min)}
      aria-valuemax={percent(max)}
      aria-valuenow={left}
      aria-valuetext={`본문 ${left}%, 오른쪽 패널 ${100 - left}%`}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0 || drag.current) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, x: e.clientX, paper };
        setMoving(true);
        follow(e.clientY);
      }}
      onPointerMove={(e) => {
        if (!e.isPrimary) return;
        follow(e.clientY);
        const start = drag.current;
        if (start?.id === e.pointerId)
          resize(start.paper + e.clientX - start.x);
      }}
      onPointerUp={(e) => end(e.pointerId)}
      onPointerCancel={(e) => end(e.pointerId)}
      onLostPointerCapture={(e) => end(e.pointerId)}
      onKeyDown={(e) => {
        const step = space * (e.shiftKey ? 0.05 : 0.01);
        switch (e.key) {
          case "ArrowLeft":
            resize(paper - step);
            break;
          case "ArrowRight":
            resize(paper + step);
            break;
          case "Home":
            resize(min);
            break;
          case "End":
            resize(max);
            break;
          default:
            return;
        }
        e.preventDefault();
      }}
    >
      <span aria-hidden="true">
        {left}% · {100 - left}%
      </span>
    </div>
  );
}

// Initialize from the current draft on first use, then retain local inputs and
// scroll positions while suspending effects for panels that are out of view.
export function ToolView({
  visible,
  children,
}: {
  visible: boolean;
  children: ReactNode;
}) {
  const [visited, setVisited] = useState(visible);
  if (!visited) {
    if (!visible) return null;
    setVisited(true);
  }
  return <Activity mode={visible ? "visible" : "hidden"}>{children}</Activity>;
}

export function PanelHeader({
  tool,
  privacy,
  status,
  children,
}: {
  tool: WritingTool;
  privacy?: string;
  status?: ReactNode;
  children?: ReactNode;
}) {
  const { select, topic } = useContext(WritingControls)!;
  const [title, Icon] = tools[tool];
  return (
    <header className="panelHeader">
      <NoteMenu
        label={title + " · 도구 전환"}
        trigger={
          <>
            <Icon />
            {title}
          </>
        }
      >
        {topic && (
          <Button
            size="sm"
            aria-pressed={tool === "topic"}
            onClick={() => select("topic")}
          >
            <BookOpen />
            학습 기록{tool === "topic" && <Check className="ml-auto" />}
          </Button>
        )}
        {(["chat", "versions", "research", "metadata", "tools"] as const).map(
          (id) => {
            const [label, ItemIcon] = tools[id];
            return (
              <Button
                key={id}
                size="sm"
                aria-pressed={id === tool}
                onClick={() => select(id)}
              >
                <ItemIcon />
                {label}
                {id === tool && <Check className="ml-auto" />}
              </Button>
            );
          },
        )}
      </NoteMenu>
      {privacy && <Hint lock text={privacy} />}
      {status}
      {children && <div className="panelActions">{children}</div>}
    </header>
  );
}
