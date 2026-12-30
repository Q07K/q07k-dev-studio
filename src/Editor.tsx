import { FlowIndex, PassagePins } from "./QuestionFlow";
import { TopicPanel } from "./TopicPanel";
import type { TopicContext } from "./TopicWorkspace";
import { trackPassages, undoBlockMoves } from "./passageTracking";
import { groupFeedbackPins, latestReview } from "./feedback";
import { checkpoint, claimText } from "./reflection";
import { createPortal } from "react-dom";
import {
  PanelDivider,
  WritingControls,
  ToolView,
  type WritingTool,
} from "./WritingPanel";
import { SelectionMenu } from "./SelectionMenu";
import { showTitleAtStart } from "./editorViewport";
import { loadPanelFolded, savePanelFolded } from "./panelSplit";
import { imagePreview } from "./imagePreview";
import {
  Research,
  Paths,
  Metadata,
  Panel as ToolPanel,
  type WorkspaceActions,
} from "./Panels";
import { slashRange, type Origin, type Split } from "./learning";
import { BlockTools, moveBy, type MenuTarget } from "./BlockTools";
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import CodeMirror, {
  type ReactCodeMirrorRef,
  EditorView,
  Decoration,
} from "@uiw/react-codemirror";
import { handleMarkdownLink, liveMarkdown, toggleInline } from "./liveMarkdown";
import "./liveMarkdown.css";
import { Chat } from "./Chat";
import { VersionPanel } from "./VersionPanel";
import { FileInfo } from "./FileInfo";
import {
  StudyHistoryIcon,
  PanelRight,
  Heading2,
  CodeXml,
  List,
  Quote,
  Undo2,
  Redo2,
  Trash2,
  ImagePlus,
  PassageMemoIcon,
  LearningFlowIcon,
  FileClock,
  Check,
} from "./icons";
import { undo, redo } from "@codemirror/commands";
import type { Draft } from "./model";
import { Button } from "./ui";
import { BlogDialog } from "./BlogDialog";
import { GuideButton } from "./Guide";
import { editorGuide } from "./guideModel";
import { StudyPanel, WrapUp, type Panel } from "./StudyPanel";
import {
  appendCitation,
  citationPosition,
  questionFlow,
  switchThread,
  isPeerThread,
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
  revealChat,
  reading,
  topic,
  panelSlot,
  peerSetup,
  draft,
  workspace,
  inquiry,
  showVersions,
  branch,
  stream,
  knownTags,
  update,
  onDelete,
  flush,
  study,
  saveStudy,
  onFinish,
  request,
  askAI,
  feedback,
}: {
  revealChat?: boolean;
  topic?: TopicContext;
  reading: import("./topics").PublicReading;
  panelSlot: HTMLDivElement | null;
  peerSetup: import("./peerQuestions").PeerSetup;
  draft: Draft;
  workspace: WorkspaceActions;
  inquiry?: string;
  showVersions?: boolean;
  branch: (item: Omit<Origin, "time" | "parent">, later?: boolean) => void;
  stream?: import("./advisor").AdvisorStream;
  knownTags: string[];
  update: (d: Draft, edit?: (prior: Study) => Study) => void;
  onDelete?: () => void;
  flush: () => Promise<boolean>;
  study: Study;
  saveStudy: (patch: Partial<Study>) => void;
  onFinish: () => void;
  request?: string;
  askAI: (question: string, branch?: Citation, version?: number) => void;
  feedback: (question: string) => void;
}) {
  const [tool, setTool] = useState<"images" | "publish" | null>(null);
  const [art, setArt] = useState({ scene: "", thumbnail: false });
  const [version, setVersion] = useState<{ number: number; key: string }>();
  const startsInPaths = !!(study.origin && !draft.body && !study.chat?.length);
  const inEvidence = !!claimText(
    study.chat?.find((t) => t.thread === study.activeThread),
  );
  const focusConversation = isPeerThread(study.activeThread) || inEvidence;
  const [activeTool, setActiveTool] = useState<WritingTool>(
    topic ? "topic" : startsInPaths ? "paths" : "chat",
  );
  const [folded, setFolded] = useState(
    () =>
      !topic &&
      !revealChat &&
      !focusConversation &&
      (loadPanelFolded() ?? (!startsInPaths && window.innerWidth < 970)),
  );
  // A dedicated conversation can open full width. Switching from Advisor
  // inside an open manuscript keeps the current split until "대화만".
  const [focusedThread, setFocusedThread] = useState(
    focusConversation ? study.activeThread : undefined,
  );
  const peerFocus =
    !folded &&
    activeTool === "chat" &&
    focusConversation &&
    focusedThread === study.activeThread;
  const [source, setSource] = useState<{ url: string; key: string }>();
  const [path, setPath] = useState<{
    split?: Split;
    record?: boolean;
    key?: string;
  }>({});
  const [menu, setMenu] = useState<MenuTarget>();
  const [initial] = useState(() => resumeAt(draft.body, study.position));
  const [cursor, setCursor] = useState(initial);
  const cm = useRef<ReactCodeMirrorRef>(null);
  const [panel, setPanel] = useState<Panel>("list");
  function selectedText() {
    const state = cm.current?.view?.state;
    if (!state) return "";
    const { from, to } = state.selection.main;
    return state.sliceDoc(from, to).trim();
  }
  const [summary, setSummary] = useState(false);
  function wrapStudy() {
    const at = cm.current?.view?.state.selection.main.head ?? 0;
    saveStudy({ position: position(draft.body, at) });
    setSummary(true);
  }
  const [info, setInfo] = useState(false);
  const groups = useMemo(
    () => questionFlow(draft.body, study.chat),
    [draft.body, study.chat],
  );
  const [target, setTarget] = useState<{
    id: string;
    key: string;
    part?: number;
  }>();
  const toggleLabel = folded ? "오른쪽 패널 열기" : "오른쪽 패널 접기";
  const selectTool = useCallback((next: WritingTool) => {
    setActiveTool(next);
    setFolded(false);
    setMenu(undefined);
    setHint("");
  }, []);
  function fold() {
    setFolded(true);
    setMenu(undefined);
    requestAnimationFrame(() => cm.current?.view?.focus());
  }
  function togglePanel() {
    // Opening a passage or returning to the text is only a temporary change.
    savePanelFolded(!folded);
    if (folded) setFolded(false);
    else fold();
  }
  const [highlightedFeedback, setHighlightedFeedback] = useState<{
    id: string;
    part: number;
  }>();
  const pins = useMemo(() => {
    const latest = latestReview(study.chat);
    return groupFeedbackPins(draft.body, latest ? [latest] : []);
  }, [draft.body, study.chat]);
  const sourceLink = useCallback(
    (url: string) => {
      setSource({ url, key: crypto.randomUUID() });
      selectTool("research");
    },
    [selectTool],
  );
  function showPaths(split?: Split, record = false) {
    setPath(split || record ? { split, record, key: crypto.randomUUID() } : {});
    selectTool("paths");
  }
  const [selectedGroup, selectGroup] = useState<string>();
  function openTurn(turn: ChatTurn, part?: number) {
    setHighlightedFeedback(undefined);
    saveStudy(switchThread(study, turn.thread ?? mainThread));
    openPanel("chat");
    setTarget({ id: turn.id, key: crypto.randomUUID(), part });
    selectGroup(undefined);
  }
  function reveal(group: Pick<FlowGroup, "at" | "text">) {
    if (group.at < 0) return;
    const paper = cm.current?.view?.dom;
    if (paper && getComputedStyle(paper).visibility === "hidden") fold();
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
  function openPanel(p: Panel | "chat" | null) {
    if (p === null) {
      fold();
      return;
    }
    if (
      p !== "new" &&
      study.pending &&
      !study.pending.text &&
      !study.pending.reason
    )
      saveStudy({ pending: undefined });
    if (p === "chat") {
      setTarget(undefined);
      selectTool("chat");
    } else {
      setPanel(p);
      selectTool("study");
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
  for (const group of pins) {
    for (const { at, text, turn, part } of group.choices) {
      const current =
        selectedGroup === group.key ||
        (highlightedFeedback?.id === turn.id &&
          highlightedFeedback.part === part);
      marks.push(
        Decoration.mark({
          class: current ? "feedbackMark current" : "feedbackMark",
        }).range(at, at + text.length),
      );
    }
  }
  for (const group of groups) {
    if (group.at < 0) continue;
    marks.push(
      Decoration.mark({
        class:
          group.key === selectedGroup ||
          (!folded &&
            activeTool === "chat" &&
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
    showTitleAtStart,
    undoBlockMoves,
    imagePreview(draft.id),
    EditorView.decorations.of(Decoration.set(marks, true)),
    EditorView.domEventHandlers({
      click(event, view) {
        if (handleMarkdownLink(event, view, sourceLink)) return true;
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
  const patch = (v: Partial<Draft>, edit?: (prior: Study) => Study) =>
    update({ ...draft, ...v, time: Date.now() }, edit);
  useEffect(() => {
    if (showVersions) {
      selectTool("versions");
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
    if (startsInPaths && !folded) return;
    if (
      !isPeerThread(study.activeThread) &&
      !draft.body &&
      !draft.title &&
      !study.goal
    ) {
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) cm.current?.view?.focus();
      });
    }
  }, []);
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
    if (getComputedStyle(v.dom).visibility === "hidden") fold();
    else requestAnimationFrame(() => v.focus());
  }
  function wrap(a: string, b: string) {
    const v = cm.current?.view;
    if (!v) return;
    if (getComputedStyle(v.dom).visibility === "hidden") fold();
    if (a === b) {
      v.dispatch(toggleInline(v.state, a));
      v.focus();
      return;
    }
    const { from, to } = v.state.selection.main;
    v.dispatch({
      changes: [
        { from, insert: a },
        { from: to, insert: b },
      ],
      selection: { anchor: from + a.length, head: to + a.length },
    });
    v.focus();
  }
  return (
    <div
      className="editor"
      onKeyDownCapture={(e) => {
        const v = cm.current?.view;
        // CodeMirror can match Ctrl+z first if the keyboard reports a lowercase z with Shift.
        if (
          v?.hasFocus &&
          e.ctrlKey &&
          e.shiftKey &&
          !e.altKey &&
          !e.metaKey &&
          !e.nativeEvent.isComposing &&
          e.code === "KeyZ"
        ) {
          e.preventDefault();
          e.stopPropagation();
          redo(v);
          return;
        }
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
                  .querySelector<HTMLElement>(".composeAI .cm-content")
                  ?.focus(),
              );
            } else if (action === "image") picture(text);
            else if (action === "split") showPaths({ question: text });
            else showPaths(undefined, true);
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
          finish={async (question) => {
            saveStudy(checkpoint(study, question, Date.now()));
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
          reading={reading}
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
      {panelSlot &&
        createPortal(
          <>
            <GuideButton
              chapter={editorGuide(
                !!topic,
                !!draft.body.trim(),
                folded ? undefined : activeTool,
              )}
            />
            <Button
              className="panelToggle"
              size="icon"
              aria-label={toggleLabel}
              title={toggleLabel}
              aria-expanded={!folded}
              onClick={togglePanel}
            >
              <PanelRight />
            </Button>
          </>,
          panelSlot,
        )}
      <WritingControls.Provider value={{ select: selectTool, topic: !!topic }}>
        <div
          className={
            folded
              ? "editGrid"
              : peerFocus
                ? "editGrid exploring peerFocus"
                : "editGrid exploring"
          }
        >
          <div className="manuscript" id="manuscript">
            <div className="noteScroll">
              <div className="paper">
                {hint && (
                  <small role="status" className="studyHelp">
                    {hint}
                  </small>
                )}

                <input
                  className="titleField"
                  placeholder="노트 제목"
                  aria-label="원고 제목"
                  value={draft.title}
                  onChange={(e) => patch({ title: e.target.value })}
                />
                <div className={pins.length ? "cmWrap withFeedback" : "cmWrap"}>
                  {!tool && !summary && (
                    <PassagePins
                      {...flowProps}
                      feedback={pins}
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
                    theme="none"
                    placeholder="/ 로 블록 추가"
                    extensions={extensions}
                    selection={{ anchor: initial }}
                    onCreateEditor={(v) => {
                      if (restoreOnOpen)
                        requestAnimationFrame(() => {
                          if (!v.dom.isConnected) return;
                          v.dispatch({
                            effects: EditorView.scrollIntoView(initial, {
                              y: "center",
                            }),
                          });
                          if (document.activeElement === document.body)
                            v.focus();
                        });
                    }}
                    onUpdate={(vu) => {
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
                      patch({ body }, (prior) => {
                        const next = vu.transactions.reduce(
                          trackPassages,
                          prior,
                        );
                        return topic
                          ? {
                              ...next,
                              position: position(
                                body,
                                vu.state.selection.main.head,
                              ),
                            }
                          : next;
                      });
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
          <PanelDivider />
          {topic && !folded && activeTool === "topic" && (
            <TopicPanel
              ctx={topic}
              draft={draft}
              insert={insert}
              selection={() => {
                const state = cm.current?.view?.state;
                const offset = state?.selection.main.from ?? 0;
                return {
                  text: state?.sliceDoc(offset, state.selection.main.to) ?? "",
                  offset,
                };
              }}
            />
          )}
          {!folded && activeTool === "tools" && (
            <ToolPanel tool="tools">
              <div className="formats">
                {(
                  [
                    [Heading2, "소제목", "## ", ""],
                    [List, "목록", "- ", ""],
                    [Quote, "인용", "> ", ""],
                    [
                      CodeXml,
                      "코드",
                      "\u0060\u0060\u0060\n",
                      "\n\u0060\u0060\u0060",
                    ],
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
                  title="실행 취소 (Ctrl+Z)"
                  onClick={() => cm.current?.view && undo(cm.current.view)}
                >
                  <Undo2 />
                </Button>
                <Button
                  size="icon"
                  aria-label="다시 실행"
                  title="다시 실행 (Ctrl+Shift+Z 또는 Ctrl+Y)"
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
                <PassageMemoIcon />
                {study.pending ? "쓰던 메모" : "구절 메모"}
              </Button>
              <Button size="sm" onClick={() => openPanel("list")}>
                <StudyHistoryIcon />
                탐구 기록 {study.questions.length || ""}
              </Button>
              <Button size="sm" onClick={() => showPaths()}>
                <LearningFlowIcon />
                학습 흐름
              </Button>
              <Button
                size="sm"
                disabled={!onDelete}
                onClick={() => setInfo(true)}
              >
                <FileClock />
                파일 정보
              </Button>
              <Button size="sm" disabled={!onDelete} onClick={wrapStudy}>
                <Check />
                오늘은 여기까지
              </Button>
              {onDelete && (
                <Button size="sm" className="deleteDraft" onClick={onDelete}>
                  <Trash2 />
                  원고 삭제
                </Button>
              )}
            </ToolPanel>
          )}
          <ToolView visible={!folded && activeTool === "versions"}>
            <VersionPanel
              key={version?.key}
              draft={draft}
              study={study}
              initial={version?.number}
              flush={flush}
              save={saveStudy}
              openTurn={openTurn}
              review={(question, citation, number) => {
                askAI(question, citation, number);
                openPanel("chat");
              }}
            />
          </ToolView>
          <ToolView visible={!folded && activeTool === "research"}>
            <Research
              key={source?.key}
              back={inEvidence ? () => selectTool("chat") : undefined}
              initial={source?.url ?? ""}
              draft={draft}
              study={study}
              save={saveStudy}
              insert={insert}
            />
          </ToolView>
          <ToolView visible={!folded && activeTool === "paths"}>
            <Paths
              key={path.key}
              draft={draft}
              study={study}
              save={saveStudy}
              close={fold}
              insert={insert}
              workspace={workspace}
              branch={branch}
              split={path.split}
              selection={selectedText()}
              flow={!path.split && !path.record && <FlowIndex {...flowProps} />}
              focusGrowth={!!path.record}
            />
          </ToolView>
          <ToolView visible={!folded && activeTool === "metadata"}>
            <Metadata
              draft={draft}
              study={study}
              save={saveStudy}
              patch={patch}
              known={knownTags}
              art={(s) => picture(s, true)}
              publish={() => setTool("publish")}
            />
          </ToolView>
          <ToolView visible={!folded && activeTool === "chat"}>
            <Chat
              key={target?.key}
              finish={wrapStudy}
              openTurn={openTurn}
              peerSetup={peerSetup}
              peerFocus={peerFocus}
              showPaper={(show) =>
                setFocusedThread(show ? undefined : study.activeThread)
              }
              insertReply={insert}
              draft={draft}
              feedback={feedback}
              targetPart={target?.part}
              jumpFeedback={(turn, part, target) => {
                setHighlightedFeedback({ id: turn.id, part });
                reveal(target);
              }}
              target={target?.id}
              openVersion={(n) => {
                setVersion({ number: n, key: crypto.randomUUID() });
                selectTool("versions");
              }}
              flow={() => showPaths()}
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
              stream={stream}
              split={showPaths}
              source={sourceLink}
            />
          </ToolView>
          {!folded && activeTool === "study" && (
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
      </WritingControls.Provider>
    </div>
  );
}
