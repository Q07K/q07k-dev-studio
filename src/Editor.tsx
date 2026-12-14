import { useState, useEffect, useRef } from "react";
import CodeMirror, {
  type ReactCodeMirrorRef,
  EditorView,
  Decoration,
} from "@uiw/react-codemirror";
import { markdown } from "@codemirror/lang-markdown";
import {
  defaultHighlightStyle,
  syntaxHighlighting,
} from "@codemirror/language";
import { Chat } from "./Chat";
import { Markdown } from "./Markdown";
import {
  BookOpen,
  Columns2,
  Eye,
  PenLine,
  X,
  Plus,
  Bold,
  Heading2,
  Code2,
  List,
  Quote,
  Undo2,
  Redo2,
  Trash2,
  ImagePlus,
  Send,
  MessageCircleQuestion,
  GitBranch,
  Check,
} from "lucide-react";
import { undo, redo } from "@codemirror/commands";
import type { Draft, Note } from "./model";
import { Button } from "./ui";
import { BlogDialog } from "./BlogDialog";
import { StudyPanel, WrapUp, type Panel } from "./StudyPanel";
import {
  locate,
  passage,
  position,
  resumeAt,
  type Inquiry,
  type Study,
} from "./study";

const extension = [
  markdown(),
  EditorView.lineWrapping,
  syntaxHighlighting(defaultHighlightStyle),
];
const modes = ["작성", "나란히", "미리보기"] as const;
export function Editor({
  draft,
  notes,
  update,
  onDelete,
  flush,
  study,
  saveStudy,
  onFinish,
  request,
  askAI,
}: {
  draft: Draft;
  notes: Note[];
  update: (d: Draft, position?: Study["position"]) => void;
  onDelete?: () => void;
  flush: () => Promise<boolean>;
  study: Study;
  saveStudy: (patch: Partial<Study>) => void;
  onFinish: () => void;
  request?: string;
  askAI: (question: string) => void;
}) {
  const [tool, setTool] = useState<"images" | "publish" | null>(null);
  const [mode, setMode] = useState<(typeof modes)[number]>("작성");
  const [refs, setRefs] = useState(false),
    [filter, setFilter] = useState(""),
    [active, setActive] = useState(draft.refs[0]);
  const cm = useRef<ReactCodeMirrorRef>(null);
  const [panel, setPanel] = useState<Panel | "chat" | null>(() =>
    window.innerWidth >= 970 ? "chat" : null,
  );
  const [selection, setSelection] = useState("");
  const [summary, setSummary] = useState(false);
  const [hint, setHint] = useState("");
  const initial = useRef(resumeAt(draft.body, study.position));
  function openPanel(p: Panel | "chat" | null) {
    if (
      p !== "new" &&
      study.pending &&
      !study.pending.text &&
      !study.pending.reason
    )
      saveStudy({ pending: undefined });
    setPanel(p);
    setHint("");
    if (p) {
      setMode("작성");
      setRefs(false);
    }
  }
  function ask(parent?: Inquiry) {
    if (study.pending) {
      openPanel("new");
      return;
    }
    const v = cm.current?.view;
    if (!v) return;
    const { from, to } = v.state.selection.main;
    const source = parent?.source ?? passage(draft.body, from, to);
    if (!source.text.trim()) {
      openPanel(null);
      setHint(
        "구절에 메모하려면 본문을 먼저 선택하세요. AI에게 물을 때는 구절 선택이 필요 없어요.",
      );
      v.focus();
      return;
    }
    saveStudy({
      pending: { source, text: "", reason: "", parent: parent?.id },
    });
    openPanel("new");
  }
  function jump(q: Inquiry) {
    const from = locate(draft.body, q.source);
    if (from < 0) return;
    openPanel(null);
    requestAnimationFrame(() => {
      const v = cm.current?.view;
      if (!v) return;
      const end = from + q.source.text.length;
      v.dispatch({
        selection: { anchor: end },
        effects: EditorView.scrollIntoView(end, { y: "center" }),
      });
      v.focus();
    });
  }
  const marks = study.questions.flatMap((q) => {
    if (q.parent) return [];
    const at = locate(draft.body, q.source);
    if (at < 0) return [];
    return [
      Decoration.mark({
        class: "studyMark",
        attributes: { "data-inquiry": q.id, title: q.text },
      }).range(at, at + q.source.text.length),
    ];
  });
  const extensions = [
    ...extension,
    EditorView.decorations.of(Decoration.set(marks, true)),
    EditorView.domEventHandlers({
      click(event, view) {
        const id = (event.target as HTMLElement).closest<HTMLElement>(
          "[data-inquiry]",
        )?.dataset.inquiry;
        if (!id || !view.state.selection.main.empty) return false;
        openPanel({ id });
        return true;
      },
    }),
  ];
  const restoreOnOpen = !!study.position;
  const current = notes.find((n) => n.id === active);
  const options = notes.filter(
    (n) =>
      !draft.refs.includes(n.id) &&
      n.title.toLowerCase().includes(filter.toLowerCase()),
  );
  const patch = (v: Partial<Draft>, cursor?: Study["position"]) =>
    update({ ...draft, ...v, time: Date.now() }, cursor);
  useEffect(() => {
    if (!draft.body && !draft.title && !study.goal) {
      requestAnimationFrame(() => cm.current?.view?.focus());
    }
  }, []);
  function wrap(a: string, b: string) {
    const v = cm.current?.view;
    if (!v) return;
    const { from, to } = v.state.selection.main;
    const text = v.state.sliceDoc(from, to);
    v.dispatch({
      changes: { from, to, insert: a + text + b },
      selection: { anchor: from + a.length, head: to + a.length },
    });
    v.focus();
  }
  return (
    <div className="editor">
      {summary && (
        <WrapUp
          draft={draft}
          study={study}
          close={() => setSummary(false)}
          finish={async () => {
            saveStudy({ finishedAt: Date.now() });
            if (!(await flush())) {
              saveStudy({ finishedAt: undefined });
              return false;
            }
            onFinish();
            return true;
          }}
        />
      )}
      {tool && (
        <BlogDialog
          tool={tool}
          draft={draft}
          flush={flush}
          change={(blog) => patch({ blog })}
          close={() => setTool(null)}
          insert={(text) => {
            const v = cm.current?.view;
            if (!v) return;
            const at = v.state.selection.main.to;
            setMode(mode === "미리보기" ? "작성" : mode);
            v.dispatch({
              changes: { from: at, insert: text },
              selection: { anchor: at + text.length },
              scrollIntoView: true,
            });
            setTool(null);
            requestAnimationFrame(() => v.focus());
          }}
        />
      )}
      <div className="editorBar">
        <Button
          variant={refs ? "muted" : "outline"}
          size="sm"
          onClick={() => {
            setPanel(null);
            setRefs(!refs);
            if (!refs && mode === "나란히") setMode("작성");
          }}
        >
          <BookOpen />
          참고 노트 {draft.refs.length}
        </Button>
        <Button variant="outline" size="sm" onClick={() => setTool("images")}>
          <ImagePlus />
          이미지
        </Button>
        <div className="modes ml-auto">
          {modes.map((m, i) => {
            const Icon = [PenLine, Columns2, Eye][i];
            return (
              <Button
                key={m}
                size="sm"
                variant={mode === m ? "outline" : "ghost"}
                onClick={() => {
                  setMode(m);
                  if (m !== "작성") setPanel(null);
                  if (m === "나란히") setRefs(false);
                }}
              >
                <Icon />
                {m}
              </Button>
            );
          })}
        </div>
        <Button variant="primary" size="sm" onClick={() => setTool("publish")}>
          <Send />
          {draft.blog?.published || draft.blog?.removed ? "발행 관리" : "발행"}
        </Button>
        {onDelete && (
          <Button
            size="icon"
            className="deleteDraft"
            title="원고 삭제"
            aria-label="원고 삭제"
            onClick={onDelete}
          >
            <Trash2 />
          </Button>
        )}
      </div>
      {mode !== "미리보기" && (
        <div className="studyBar">
          <Button
            size="sm"
            variant={panel === "chat" ? "muted" : "outline"}
            onClick={() => openPanel(panel === "chat" ? null : "chat")}
          >
            <MessageCircleQuestion />
            AI에게 묻기{request ? " · 답변 중" : ""}
          </Button>
          <Button size="sm" onClick={() => ask()}>
            {study.pending ? "쓰던 메모" : "구절 메모"}
          </Button>
          <Button
            size="sm"
            variant={panel && panel !== "chat" ? "muted" : "ghost"}
            onClick={() => openPanel(panel && panel !== "chat" ? null : "list")}
          >
            <GitBranch />
            탐구 기록
            {study.questions.length ? " " + study.questions.length : ""}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!onDelete}
            onClick={() => {
              const at = cm.current?.view?.state.selection.main.head ?? 0;
              saveStudy({ position: position(draft.body, at) });
              setSummary(true);
            }}
          >
            <Check />
            오늘은 여기까지
          </Button>
        </div>
      )}
      {hint && mode !== "미리보기" && (
        <small role="status" className="studyHelp">
          {hint}
        </small>
      )}
      <div
        className={
          "editGrid " +
          (refs || mode === "나란히" ? "split" : "") +
          (panel ? " exploring" : "")
        }
      >
        {refs && (
          <aside className="refs">
            <h3>참고 노트</h3>
            {draft.refs.map((id) => (
              <div
                key={id}
                className={"ref " + (id === active ? "chosen" : "")}
              >
                <button onClick={() => setActive(id)}>
                  {notes.find((n) => n.id === id)?.title ||
                    "연결 끊김 · " + id.split("/").pop()}
                </button>
                <Button
                  aria-label="원고에서 연결 해제"
                  size="icon"
                  onClick={() => {
                    const ids = draft.refs.filter((x) => x !== id);
                    patch({ refs: ids });
                    if (id === active) setActive(ids[0]);
                  }}
                >
                  <X />
                </Button>
              </div>
            ))}
            <details open={!draft.refs.length || undefined}>
              <summary>
                <Plus />
                노트 추가
              </summary>
              <input
                className="field"
                placeholder="제목으로 찾기"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
              <div className="choices">
                {options.map((n) => (
                  <button
                    key={n.id}
                    onClick={(e) => {
                      e.currentTarget.closest("details")!.open = false;
                      patch({ refs: [...draft.refs, n.id] });
                      setActive(n.id);
                      setFilter("");
                    }}
                  >
                    {n.title}
                  </button>
                ))}
                {!options.length && <small>추가할 노트가 없습니다.</small>}
              </div>
            </details>
            {current && <Markdown body={current.body} />}
          </aside>
        )}
        <div className="paper" hidden={mode === "미리보기"}>
          <input
            className="titleField"
            placeholder="제목 없는 글"
            aria-label="원고 제목"
            value={draft.title}
            onChange={(e) => patch({ title: e.target.value })}
          />
          <div className="formats">
            {(
              [
                [Heading2, "소제목", "## ", ""],
                [Bold, "굵게", "**", "**"],
                [List, "목록", "- ", ""],
                [Quote, "인용", "> ", ""],
                [Code2, "코드", "\u0060\u0060\u0060\n", "\n\u0060\u0060\u0060"],
              ] as const
            ).map(([Icon, title, a, b]) => (
              <Button
                key={title}
                size="icon"
                aria-label={title}
                title={title}
                onClick={() => wrap(a, b)}
              >
                <Icon />
              </Button>
            ))}
            <Button
              size="icon"
              aria-label="실행 취소"
              onClick={() => cm.current?.view && undo(cm.current.view)}
            >
              <Undo2 />
            </Button>
            <Button
              size="icon"
              aria-label="다시 실행"
              onClick={() => cm.current?.view && redo(cm.current.view)}
            >
              <Redo2 />
            </Button>
            <small>{draft.body.length.toLocaleString()}자</small>
          </div>
          <CodeMirror
            ref={cm}
            value={draft.body}
            height="100%"
            theme="none"
            placeholder="지금 떠오르는 생각부터 적어 보세요."
            extensions={extensions}
            selection={{ anchor: initial.current }}
            onCreateEditor={(v) => {
              if (restoreOnOpen)
                requestAnimationFrame(() => {
                  if (!v.dom.isConnected) return;
                  v.dispatch({
                    effects: EditorView.scrollIntoView(initial.current, {
                      y: "center",
                    }),
                  });
                  v.focus();
                });
            }}
            onUpdate={(vu) => {
              if (vu.selectionSet || vu.docChanged) {
                const { from, to } = vu.state.selection.main;
                setSelection(vu.state.sliceDoc(from, to).trim());
              }
              if (vu.selectionSet && !vu.docChanged) {
                if (!vu.state.selection.main.empty) setHint("");
                if (draft.body)
                  saveStudy({
                    position: position(
                      draft.body,
                      vu.state.selection.main.head,
                    ),
                  });
              }
            }}
            basicSetup={{
              lineNumbers: false,
              highlightActiveLine: false,
              foldGutter: false,
              autocompletion: false,
              highlightActiveLineGutter: false,
            }}
            onChange={(body, vu) => {
              patch({ body }, position(body, vu.state.selection.main.head));
            }}
          />
        </div>
        {panel === "chat" && (
          <Chat
            study={study}
            save={saveStudy}
            request={request}
            ask={askAI}
            close={() => {
              openPanel(null);
              cm.current?.view?.focus();
            }}
            selection={selection}
          />
        )}
        {panel && panel !== "chat" && (
          <StudyPanel
            toChat={(text) => {
              saveStudy({
                message: [study.message, text].filter(Boolean).join("\n"),
              });
              openPanel("chat");
            }}
            study={study}
            body={draft.body}
            panel={panel}
            open={openPanel}
            save={saveStudy}
            start={ask}
            jump={jump}
          />
        )}
        {mode !== "작성" && (
          <div className="preview">
            <h1>{draft.title || "제목 없는 글"}</h1>
            <Markdown body={draft.body} id={draft.id} />
          </div>
        )}
      </div>
    </div>
  );
}
