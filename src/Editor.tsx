import { FlowIndex, PassagePins } from "./QuestionFlow";
import { NoteMenu } from "./NoteMenu";
import { SelectionMenu } from "./SelectionMenu";
import { imagePreview } from "./imagePreview";
import {
  Research,
  Paths,
  Metadata,
  type WorkspaceActions,
  type Split,
} from "./Panels";
import { slashRange, type Origin } from "./learning";
import { BlockTools, moveBy, type MenuTarget } from "./BlockTools";
import { useState, useEffect, useRef, useMemo } from "react";
import CodeMirror, {
  type ReactCodeMirrorRef,
  EditorView,
  Decoration,
} from "@uiw/react-codemirror";
import { liveMarkdown, activeFormat, toggleInline } from "./liveMarkdown";
import "./liveMarkdown.css";
import { Chat } from "./Chat";
import { VersionPanel } from "./VersionPanel";
import { FileInfo } from "./FileInfo";
import {
  BookOpen,
  Italic,
  Strikethrough,
  Ellipsis,
  Bold,
  Heading2,
  Code2,
  List,
  Quote,
  Undo2,
  Redo2,
  Trash2,
  ImagePlus,
  NotebookPen,
  MessageCircleQuestion,
  GitBranch,
  History,
  FileClock,
  Check,
} from "lucide-react";
import { undo, redo } from "@codemirror/commands";
import type { Draft } from "./model";
import { Button } from "./ui";
import { BlogDialog } from "./BlogDialog";
import { StudyPanel, WrapUp, type Panel } from "./StudyPanel";
import {
  appendCitation,
  citationPosition,
  questionFlow,
  switchThread,
  mainThread,
  type Citation,
  type ChatTurn,
  type FlowGroup,
  addQuestion,
  locate,
  passage,
  position,
  resumeAt,
  type Inquiry,
  type Study,
} from "./study";

export function Editor({
  draft,
  workspace,
  inquiry,
  showVersions,
  branch,
  partial,
  knownTags,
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
  workspace: WorkspaceActions;
  inquiry?: string;
  showVersions?: boolean;
  branch: (item: Omit<Origin, "time" | "parent">, later?: boolean) => void;
  partial: string;
  knownTags: string[];
  update: (d: Draft, position?: Study["position"]) => void;
  onDelete?: () => void;
  flush: () => Promise<boolean>;
  study: Study;
  saveStudy: (patch: Partial<Study>) => void;
  onFinish: () => void;
  request?: string;
  askAI: (question: string, branch?: Citation, version?: number) => void;
}) {
  const [tool, setTool] = useState<"images" | "publish" | null>(null);
  const [art, setArt] = useState({ scene: "", thumbnail: false });
  const [version, setVersion] = useState<number>();
  const [aux, setAux] = useState<
    "paths" | "metadata" | "research" | "versions" | null
  >(null);
  const [url, setUrl] = useState("");
  const [split, setSplit] = useState<Split>();
  const [record, setRecord] = useState(false);
  const [menu, setMenu] = useState<MenuTarget>();
  const [cursor, setCursor] = useState(0);
  const [pending, setPending] = useState("");
  const cm = useRef<ReactCodeMirrorRef>(null);
  const [panel, setPanel] = useState<Panel | "chat" | null>(() =>
    window.innerWidth >= 970 ? "chat" : null,
  );
  function selectedText() {
    const state = cm.current?.view?.state;
    if (!state) return "";
    const { from, to } = state.selection.main;
    return state.sliceDoc(from, to).trim();
  }
  const [summary, setSummary] = useState(false);
  const [info, setInfo] = useState(false);
  const groups = useMemo(
    () => questionFlow(draft.body, study.chat),
    [draft.body, study.chat],
  );
  const [target, setTarget] = useState<{ id: string; key: string }>();
  const [selectedGroup, selectGroup] = useState<string>();
  function openTurn(turn: ChatTurn) {
    saveStudy(switchThread(study, turn.thread ?? mainThread));
    openPanel("chat");
    setTarget({ id: turn.id, key: crypto.randomUUID() });
    selectGroup(undefined);
  }
  function reveal(group: Pick<FlowGroup, "at" | "text">) {
    if (group.at < 0) return;
    const paper = cm.current?.view?.dom;
    if (paper && getComputedStyle(paper).visibility === "hidden") show(null);
    requestAnimationFrame(() => {
      const view = cm.current?.view;
      if (!view) return;
      const end = group.at + group.text.length;
      view.dispatch({
        selection: { anchor: group.at, head: end },
        effects: EditorView.scrollIntoView(end, { y: "center" }),
      });
      view.focus();
    });
  }
  const branchReasons = useMemo(() => {
    const reasons = new Map<string, string>();
    for (const child of workspace.drafts) {
      const origin = workspace.journal.studies?.[child.id]?.origin;
      if (
        origin?.parent === draft.id &&
        origin.turn &&
        origin.reason &&
        !reasons.has(origin.turn)
      )
        reasons.set(origin.turn, origin.reason);
    }
    return reasons;
  }, [workspace.drafts, workspace.journal.studies, draft.id]);
  const flowProps = {
    groups,
    study,
    save: saveStudy,
    openTurn,
    reveal,
    branchReasons,
  };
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
    setTarget(undefined);
    setPanel(p);
    setHint("");
    if (p) {
      setAux(null);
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
      setHint("메모할 구절을 먼저 선택하세요.");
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
  for (const group of groups) {
    if (group.at < 0) continue;
    marks.push(
      Decoration.mark({
        class:
          group.key === selectedGroup ||
          (panel === "chat" &&
            target &&
            group.items.some(
              ({ turn }) =>
                turn.id === target.id &&
                (turn.thread ?? mainThread) ===
                  (study.activeThread ?? mainThread),
            ))
            ? "chatPassage selectedPassage"
            : "chatPassage",
      }).range(group.at, group.at + group.text.length),
    );
  }
  const extensions = [
    ...liveMarkdown,
    imagePreview(draft.id),
    EditorView.decorations.of(Decoration.set(marks, true)),
    EditorView.domEventHandlers({
      click(event, view) {
        const link = (event.target as HTMLElement).closest<HTMLElement>(
          ".mdLink",
        )?.dataset;
        if (event.altKey && link?.editUrl && link.urlEnd) {
          view.dispatch({
            selection: {
              anchor: Number(link.editUrl),
              head: Number(link.urlEnd),
            },
          });
          view.focus();
          return true;
        }
        const url = link?.sourceUrl;
        if (url && (event.ctrlKey || event.metaKey)) {
          show("research", undefined, false, url);
          return true;
        }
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
  const patch = (v: Partial<Draft>, cursor?: Study["position"]) =>
    update({ ...draft, ...v, time: Date.now() }, cursor);
  useEffect(() => {
    if (showVersions) {
      show("versions");
      return;
    }
    const turn = inquiry && study.chat?.find((t) => t.id === inquiry);
    if (turn) {
      openTurn(turn);
      return;
    }
    if (inquiry && study.questions.some((q) => q.id === inquiry)) {
      openPanel({ id: inquiry });
      return;
    }
    if (study.origin && !draft.body && !study.chat?.length) {
      show("paths");
      return;
    }
    if (!draft.body && !draft.title && !study.goal) {
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) cm.current?.view?.focus();
      });
    }
  }, []);
  function show(next: typeof aux, item?: Split, growth = false, link = "") {
    setPanel(null);
    setAux(next);
    setSplit(item);
    setRecord(growth);
    setUrl(link);
    setMenu(undefined);
  }
  function picture(scene = "", thumbnail = false) {
    setArt({ scene, thumbnail });
    setTool("images");
  }
  function insert(text: string) {
    const v = cm.current?.view;
    if (!v) return;
    const at = v.state.selection.main.to;
    v.dispatch({
      changes: { from: at, insert: text },
      selection: { anchor: at + text.length },
      scrollIntoView: true,
    });
    setTool(null);
    requestAnimationFrame(() => v.focus());
  }
  function wrap(a: string, b: string) {
    const v = cm.current?.view;
    if (!v) return;
    if (a === b) {
      v.dispatch(toggleInline(v.state, a));
      v.focus();
      return;
    }
    const { from, to } = v.state.selection.main;
    const text = v.state.sliceDoc(from, to);
    v.dispatch({
      changes: { from, to, insert: a + text + b },
      selection: { anchor: from + a.length, head: to + a.length },
    });
    v.focus();
  }
  return (
    <div
      className="editor"
      onKeyDownCapture={(e) => {
        const v = cm.current?.view;
        if (
          v?.hasFocus &&
          (e.ctrlKey || e.metaKey) &&
          !e.altKey &&
          !e.shiftKey &&
          !e.nativeEvent.isComposing &&
          ["KeyB", "KeyI"].includes(e.code)
        ) {
          e.preventDefault();
          e.stopPropagation();
          const mark = e.code === "KeyB" ? "**" : "*";
          wrap(mark, mark);
          return;
        }
        if (
          v?.hasFocus &&
          e.altKey &&
          !e.ctrlKey &&
          !e.shiftKey &&
          !e.nativeEvent.isComposing &&
          ["ArrowUp", "ArrowDown"].includes(e.key)
        ) {
          e.preventDefault();
          e.stopPropagation();
          moveBy(
            v,
            v.state.selection.main.head,
            e.key === "ArrowDown" ? 1 : -1,
          );
        }
      }}
    >
      {!summary && !tool && (
        <SelectionMenu
          cm={cm}
          ask={(question, citation) => {
            askAI(question, citation);
            openPanel("chat");
          }}
          memo={(source, text) => {
            const next = addQuestion(
              { ...study, pending: { source, text, reason: "" } },
              crypto.randomUUID(),
              Date.now(),
            );
            saveStudy({ questions: next.questions });
            const view = cm.current?.view;
            if (view) {
              view.dispatch({
                selection: { anchor: view.state.selection.main.to },
              });
              view.focus();
            }
          }}
          act={(action, text, citation) => {
            if (action === "quote") {
              saveStudy(appendCitation(study, citation));
              openPanel("chat");
              requestAnimationFrame(() =>
                document
                  .querySelector<HTMLTextAreaElement>(".composeAI textarea")
                  ?.focus(),
              );
            } else if (action === "image") picture(text);
            else if (action === "split") show("paths", { question: text });
            else show("paths", undefined, true);
          }}
        />
      )}
      {info && (
        <FileInfo draft={draft} study={study} close={() => setInfo(false)} />
      )}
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
          initialScene={art.scene}
          thumbnail={art.thumbnail}
          knownTags={knownTags}
          insert={insert}
        />
      )}
      <div className="noteBar">
        <div className="inlineTools" role="group" aria-label="글자 서식">
          {(
            [
              [Bold, "굵게", "**"],
              [Italic, "기울임", "*"],
              [Strikethrough, "취소선", "~~"],
              [Code2, "인라인 코드", "`"],
            ] as const
          ).map(([Icon, label, mark]) => (
            <Button
              key={label}
              size="icon"
              title={label}
              aria-label={label}
              aria-pressed={pending === mark}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => wrap(mark, mark)}
            >
              <Icon />
            </Button>
          ))}
        </div>
        <div className="ml-auto" />
        <Button
          size="sm"
          aria-label="노트 버전"
          title="지금 쓴 내용 남기기 · 이전 버전과 비교"
          aria-pressed={aux === "versions"}
          onClick={() => {
            setVersion(undefined);
            show(aux === "versions" ? null : "versions");
          }}
        >
          <History />
          버전{study.versions?.length ? " " + study.versions.length : ""}
        </Button>
        <Button
          size="icon"
          title="참고 자료"
          aria-label="참고 자료"
          aria-pressed={aux === "research"}
          onClick={() => show(aux === "research" ? null : "research")}
        >
          <BookOpen />
        </Button>
        <Button
          size="sm"
          aria-pressed={panel === "chat"}
          onClick={() => openPanel(panel === "chat" ? null : "chat")}
        >
          <MessageCircleQuestion />
          Advisor
        </Button>
        <Button
          size="sm"
          aria-pressed={aux === "metadata"}
          onClick={() => show(aux === "metadata" ? null : "metadata")}
        >
          발행 준비
        </Button>
        <NoteMenu label="노트 메뉴" icon side="right" trigger={<Ellipsis />}>
          <div className="formats">
            {(
              [
                [Heading2, "소제목", "## ", ""],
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

          <Button size="sm" onClick={() => picture(selectedText())}>
            <ImagePlus />
            본문 이미지
          </Button>
          <Button size="sm" onClick={() => ask()}>
            <NotebookPen />
            {study.pending ? "쓰던 메모" : "구절 메모"}
          </Button>
          <Button size="sm" onClick={() => openPanel("list")}>
            <BookOpen />
            탐구 기록 {study.questions.length || ""}
          </Button>
          <Button size="sm" onClick={() => show("paths")}>
            <GitBranch />
            학습 흐름
          </Button>
          <Button size="sm" disabled={!onDelete} onClick={() => setInfo(true)}>
            <FileClock />
            파일 정보
          </Button>
          <Button
            size="sm"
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
          {onDelete && (
            <Button size="sm" className="deleteDraft" onClick={onDelete}>
              <Trash2 />
              원고 삭제
            </Button>
          )}
        </NoteMenu>
      </div>
      {hint && (
        <small role="status" className="studyHelp">
          {hint}
        </small>
      )}
      <div className={panel || aux ? "editGrid exploring" : "editGrid"}>
        <div className="paper">
          <input
            className="titleField"
            placeholder="노트 제목"
            aria-label="원고 제목"
            value={draft.title}
            onChange={(e) => patch({ title: e.target.value })}
          />
          <div className="cmWrap">
            {!tool && !summary && (
              <PassagePins
                {...flowProps}
                cm={cm}
                selected={selectedGroup}
                select={selectGroup}
              />
            )}
            {!tool && !summary && (
              <BlockTools
                cm={cm}
                body={draft.body}
                cursor={cursor}
                menu={menu}
                setMenu={setMenu}
                image={() => picture()}
              />
            )}
            <CodeMirror
              ref={cm}
              value={draft.body}
              height="100%"
              theme="none"
              placeholder="/ 로 블록 추가"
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
                    if (document.activeElement === document.body) v.focus();
                  });
              }}
              onUpdate={(vu) => {
                setPending(activeFormat(vu.state));
                if (vu.selectionSet || vu.docChanged) {
                  const { from, to } = vu.state.selection.main;

                  const before =
                    vu.docChanged &&
                    from === to &&
                    from > 0 &&
                    vu.state.sliceDoc(from - 1, from) === "/"
                      ? vu.state.sliceDoc(0, from)
                      : "";
                  const slash = slashRange(before);
                  if (from === to) setCursor(from);
                  setMenu(
                    slash === undefined
                      ? undefined
                      : { at: slash, mode: "slash" },
                  );
                }
                if (vu.selectionSet && !vu.docChanged) {
                  if (!vu.state.selection.main.empty) setHint("");
                  // A drag can produce dozens of intermediate ranges. Save only cursor moves.
                  if (draft.body && vu.state.selection.main.empty)
                    saveStudy({
                      position: position(
                        draft.body,
                        vu.state.selection.main.head,
                      ),
                    });
                }
              }}
              basicSetup={{
                syntaxHighlighting: false,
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
        </div>
        {aux === "versions" && (
          <VersionPanel
            draft={draft}
            study={study}
            initial={version}
            flush={flush}
            save={saveStudy}
            close={() => show(null)}
            openTurn={openTurn}
            review={(question, citation, number) => {
              askAI(question, citation, number);
              openPanel("chat");
            }}
          />
        )}
        {aux === "research" && (
          <Research
            initial={url}
            draft={draft}
            study={study}
            save={saveStudy}
            close={() => show(null)}
            insert={insert}
          />
        )}
        {aux === "paths" && (
          <Paths
            key={String(record) + (split?.turn ?? split?.question ?? "")}
            draft={draft}
            study={study}
            save={saveStudy}
            close={() => show(null)}
            insert={insert}
            workspace={workspace}
            branch={branch}
            split={split}
            selection={selectedText()}
            flow={!split && !record && <FlowIndex {...flowProps} />}
            focusGrowth={record}
          />
        )}
        {aux === "metadata" && (
          <Metadata
            draft={draft}
            study={study}
            save={saveStudy}
            close={() => show(null)}
            patch={patch}
            known={knownTags}
            art={(s) => picture(s, true)}
            publish={() => setTool("publish")}
          />
        )}
        {panel === "chat" && (
          <Chat
            key={target?.key}
            target={target?.id}
            openVersion={(n) => {
              setVersion(n);
              show("versions");
            }}
            flow={() => show("paths")}
            citationLink={(c) => {
              if (c.sourceTurn) {
                const parent = study.chat?.find((t) => t.id === c.sourceTurn);
                return parent ? () => openTurn(parent) : undefined;
              }
              const at = citationPosition(draft.body, c);
              if (at >= 0)
                return () =>
                  reveal({
                    at,
                    text: c.text === draft.body.trim() ? "" : c.text,
                  });
            }}
            study={study}
            save={saveStudy}
            request={request}
            ask={askAI}
            partial={partial}
            split={(s) => show("paths", s)}
            source={(u) => show("research", undefined, false, u)}
            close={() => {
              openPanel(null);
              cm.current?.view?.focus();
            }}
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
      </div>
    </div>
  );
}
