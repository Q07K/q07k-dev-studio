import { invalidateLimits } from "./limitsStore";
import { feedbackRequest } from "./versions";
import { linkFeedback, pendingLines } from "./feedback";
import { useEffect, useMemo, useRef, useState, lazy, Suspense } from "react";
import { Home, Growth } from "./Workspace";
import { Trash, fileStatus, stamp } from "./FileInfo";
import { words, type Origin } from "./learning";
import { Channel, invoke } from "@tauri-apps/api/core";
import { trackReply, type AdvisorEvent, type AdvisorStream } from "./advisor";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronRight,
  CornerDownLeft,
  FileText,
  Files,
  FolderOpen,
  History,
  PanelLeft,
  PenLine,
  Plus,
  RefreshCw,
  Search,
  SelfReviewIcon,
  Settings,
  Sparkles,
  SquareTerminal,
  StudyKeywordIcon,
  ChartNoAxesCombined,
  Trash2,
  Undo2,
  X,
} from "./icons";
import { Button, Group, Head, Hint, SaveStatus, StudioBrand } from "./ui";
import { SettingsPanel, SettingsSidebar, type SettingsPage } from "./Settings";
import { WindowBar } from "./WindowBar";
import { loadPanelFolded, savePanelFolded } from "./panelSplit";
import { Artwork } from "./Artwork";
import {
  type Citation,
  initialStudy,
  chatHistory,
  threadTurns,
  switchThread,
  mainThread,
  type Study,
} from "./study";
import {
  type Workspace,
  type Journal,
  type Draft,
  type Note,
  type Prompt,
  type RawLibrary,
  SaveQueue,
  day,
  when,
  prompts,
  forNote,
  promptKey,
  empty,
  loadJournal,
  library,
  parseDraft,
  draftText,
} from "./model";

const Editor = lazy(() =>
  import("./Editor").then((m) => ({ default: m.Editor })),
);

const labels = {
  home: "홈",
  notes: "학습 키워드",
  growth: "나의 성장",
  recall: "혼자 복습",
  history: "공부 기록",
  marks: "저장한 질문",
  drafts: "내 원고",
  edit: "글쓰기",
  read: "원문 보기",
  search: "검색 결과",
  related: "관련 노트",
};
type View = keyof typeof labels;
type Route = {
  view: View;
  id?: string;
  filter?: string;
  query?: string;
  inquiry?: string;
  showVersions?: boolean;
  blank?: Draft;
};
const uid = () => crypto.randomUUID();
const byTime = (a: { time: number }, b: { time: number }) => b.time - a.time;
const statuses = ["검증 전", "부분", "통과"];

function draftLabel(d: Draft) {
  return (
    d.title.trim() ||
    d.body
      .trimStart()
      .match(/^#\s+([^\n]+)/)?.[1]
      ?.trim() ||
    "제목 없는 글"
  );
}

function DeleteDraftDialog({
  draft,
  cancel,
  confirm,
}: {
  draft: Draft;
  cancel: () => void;
  confirm: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    cancelButton.current?.focus();
    return () => el.close();
  }, []);
  async function submit() {
    setDeleting(true);
    setError("");
    try {
      await confirm();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setDeleting(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="deleteDialog"
      aria-labelledby="delete-title"
      aria-describedby="delete-description"
      onCancel={(event) => {
        event.preventDefault();
        if (!deleting) cancel();
      }}
    >
      <h2 id="delete-title">원고를 삭제할까요?</h2>
      <div id="delete-description">
        <strong>{draftLabel(draft)}</strong>
        <small>
          {when(draft.time)} 수정 · {draft.body.length.toLocaleString()}자
        </small>
        <p>
          원고를 저장 폴더 안의 <code>trash</code> 폴더로 옮겨요. 참고 노트와
          공부 기록은 그대로 남아요.
        </p>
        {draft.blog?.published && (
          <p className="red">
            블로그의 공개 글은 남아요. 공개 글도 내리려면 먼저 편집 화면의 ‘발행
            관리’에서 ‘공개 삭제’를 선택하세요.
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="red">
          {error}
        </p>
      )}
      <div className="actions">
        <Button
          ref={cancelButton}
          variant="outline"
          disabled={deleting}
          onClick={cancel}
        >
          취소
        </Button>
        <Button variant="primary" disabled={deleting} onClick={submit}>
          {deleting ? "삭제 중…" : "삭제"}
        </Button>
      </div>
    </dialog>
  );
}

export function initialize(ws: Workspace) {
  const file = ws.documents.find((f) => f.name === "studio.json");
  const journal = file ? loadJournal(file.text) : empty();
  for (const study of Object.values(journal.studies ?? {})) {
    if (study.chat)
      study.chat = study.chat.map((turn) => linkFeedback(turn, study.versions));
  }
  const drafts = ws.documents
    .filter((f) => f.name.endsWith(".md"))
    .map(parseDraft)
    .sort(byTime);
  return { journal, drafts, lib: library(ws.library), ws };
}

export function App({ data }: { data: ReturnType<typeof initialize> }) {
  const [lib, setLib] = useState(data.lib),
    [drafts, setDrafts] = useState(data.drafts);
  const [journal, setJournal] = useState(data.journal),
    state = useRef(journal);
  const [route, setRoute] = useState<Route>(() =>
    journal.writing && drafts.some((d) => d.id === journal.lastDraft)
      ? { view: "edit", id: journal.lastDraft! }
      : { view: "home" },
  );
  const { view, id, filter = "", query = "" } = route;
  const history = useRef<Route[]>([]);
  const [status, setStatus] = useState("저장됨"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [queue] = useState(
    () =>
      new SaveQueue(
        data.ws.documents,
        (name, text, revision) =>
          invoke("save_document", { name, text, revision }),
        setStatus,
      ),
  );
  const [closed, setClosed] = useState(() => loadPanelFolded("sidebar") ?? false),
    [reveal, setReveal] = useState(false),
    [just, setJust] = useState(false);
  const [settings, setSettings] = useState<SettingsPage | null>(null);
  const [panelSlot, setPanelSlot] = useState<HTMLDivElement | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Draft | null>(null);
  const [trash, setTrash] = useState(false);
  const settingsTrigger = useRef<HTMLButtonElement | null>(null);
  const [activity, setActivity] = useState(false);
  const search = useRef<HTMLInputElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    main = useRef<HTMLElement>(null);
  const notes = lib.notes;
  const deck = useMemo(() => prompts([]), []);
  const themes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of notes)
      for (const t of n.tags) counts.set(t, (counts.get(t) || 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]);
  }, [notes]);
  const current = journal.prompt || deck[0];
  const key = promptKey(current),
    own = journal.own,
    k = own ? "own" : key;
  const body = journal.scratch[k] || "";
  const previous = journal.history.find((e) => promptKey(e.prompt) === key);
  const savedDraft = drafts.find((d) => d.id === id),
    active = savedDraft ?? route.blank,
    note = notes.find((n) => n.id === id);
  const pinned = journal.pins.some((p) => promptKey(p) === key);
  const visibleRefs = notes.filter((n) => current.refs.includes(n.id));
  const fails = status.startsWith("저장 실패");
  async function recover() {
    try {
      if (!(await queue.flush())) {
        await invoke("save_recovery", { files: queue.unsaved() });
        await invoke("open_folder");
      }
      await getCurrentWindow().destroy();
    } catch (e) {
      setError(String(e));
    }
  }
  const term = query.toLocaleLowerCase().trim();
  const results = notes.filter(
    (n) =>
      (!filter || n.tags.includes(filter) || n.status === filter) &&
      (!term ||
        [n.title, ...n.tags, n.body].join(" ").toLowerCase().includes(term)),
  );
  const texts = drafts.filter((d) =>
    [
      d.title,
      d.body,
      ...(journal.studies?.[d.id]?.keywords ?? []).flatMap((k) => [
        k.word,
        k.meaning,
      ]),
      journal.studies?.[d.id]?.origin?.question,
      journal.studies?.[d.id]?.origin?.reason,
      ...(journal.studies?.[d.id]?.sources ?? []).map(
        (s) => s.title + " " + s.url,
      ),
    ]
      .join(" ")
      .toLowerCase()
      .includes(term),
  );
  const entries = journal.history.filter((e) =>
    (e.prompt.text + " " + e.body).toLowerCase().includes(term),
  );

  function update(patch: Partial<Journal>, event?: string) {
    const j = { ...state.current, ...patch };
    if (event) {
      const date = day();
      j.days = {
        ...j.days,
        [date]: [...new Set([...(j.days[date] || []), event])],
      };
    }
    state.current = j;
    setJournal(j);
    queue.put("studio.json", JSON.stringify(j, null, 2));
  }
  function change(dest: Route) {
    const writing =
      dest.view === "edit" &&
      (!dest.blank || drafts.some((d) => d.id === dest.id));
    if (state.current.writing || writing)
      update({
        writing,
        ...(writing ? { lastDraft: dest.id } : {}),
      });
    setRoute(dest);
    setReveal(false);
    setJust(false);
    setActivity(false);
    if (main.current) main.current.scrollTop = 0;
    void queue.flush();
  }
  function go(to: View, opts: Omit<Route, "view"> = {}) {
    if (to === "home") history.current = [];
    else if (to !== view || to === "read" || (to === "edit" && opts.id !== id))
      history.current.push(route);
    change({ view: to, ...opts });
  }
  function back() {
    change(history.current.pop() || { view: "home" });
  }
  function toggleSidebar() {
    setClosed(!closed);
    savePanelFolded(!closed, "sidebar");
  }
  function openSettings(trigger: HTMLButtonElement) {
    settingsTrigger.current = trigger;
    setSettings("profile");
    void queue.flush();
  }
  function exitSettings() {
    setSettings(null);
    requestAnimationFrame(() =>
      settingsTrigger.current?.focus({ preventScroll: true }),
    );
  }
  function openFolder() {
    void invoke("open_folder").catch((e) => setError(String(e)));
  }
  function choose(p: Prompt) {
    update({ prompt: p, done: false, own: false });
    go("recall");
    requestAnimationFrame(() => input.current?.focus());
  }
  function next() {
    const index = deck.findIndex((p) => promptKey(p) === key);
    const questions =
      deck.length === 1
        ? [
            ...deck,
            {
              text: "다른 상황에서도 같은 방법을 선택할까?",
              refs: deck[0].refs,
            },
          ]
        : deck;
    choose(questions[(index + 1) % questions.length]);
  }
  function pin(p: Prompt) {
    const rest = journal.pins.filter((x) => promptKey(x) !== promptKey(p));
    update({ pins: rest.length === journal.pins.length ? [p, ...rest] : rest });
  }
  function writeDraft(d: Draft, edit?: (prior: Study) => Study) {
    queue.put(d.id + ".md", draftText(d));
    setDrafts((old) => [d, ...old.filter((x) => x.id !== d.id)]);
    const studies = state.current.studies;
    const prior = studies?.[d.id] ?? initialStudy;
    update(
      {
        lastDraft: d.id,
        writing: true,
        ...(edit ? { studies: { ...studies, [d.id]: edit(prior) } } : {}),
      },
      "원고 작성",
    );
  }
  function saveStudy(d: Draft, patch: Partial<Study>) {
    const studies = state.current.studies;
    const prior = studies?.[d.id] ?? initialStudy;
    const working =
      !!patch.chat ||
      (!patch.activeThread &&
        Object.keys(patch).some((key) => key !== "position"));
    const next = {
      ...prior,
      finishedAt: undefined,
      ...(working ? { workedAt: Date.now() } : {}),
      ...patch,
    };
    if (!savedDraft) {
      if (
        !next.quote &&
        !next.message?.trim() &&
        !next.chat?.length &&
        !next.goal.trim() &&
        !next.readerQuestion?.trim() &&
        !next.pending?.text.trim() &&
        !next.pending?.reason.trim() &&
        !next.questions.length &&
        !next.sources?.length &&
        !next.keywords?.length &&
        !next.milestones?.length &&
        !next.versions?.length &&
        !next.scene
      )
        return;
      writeDraft(d);
    }
    update(
      {
        studies: { ...studies, [d.id]: next },
        lastDraft: d.id,
        writing: !next.finishedAt,
      },
      patch.versions
        ? "노트 버전"
        : patch.questions
          ? "탐구 기록"
          : patch.milestones
            ? "성장 기록"
            : patch.origin
              ? "탐구 연결"
              : patch.sources
                ? "자료 조사"
                : undefined,
    );
  }
  const requests = useRef(new Map<string, string>());
  const [streams, setStreams] = useState<Record<string, AdvisorStream>>({});
  const currentRequest = active
    ? requests.current.get(
        active.id +
          "/" +
          (journal.studies?.[active.id]?.activeThread ?? mainThread),
      )
    : undefined;
  async function askAI(
    draft: Draft,
    question: string,
    inline?: Citation,
    reviewVersion?: number,
    feedback = false,
  ) {
    const id = draft.id;
    const study = state.current.studies?.[id] ?? initialStudy;
    const thread = inline ? uid() : (study.activeThread ?? mainThread);
    const key = id + "/" + thread;
    if (!question.trim() || requests.current.has(key)) return;
    const attached = feedback
      ? feedbackRequest(draft, study.versions)
      : undefined;
    if (feedback && (!attached || study.quote || inline || reviewVersion))
      return;
    const request = uid();
    const tracker = trackReply(performance.now());
    const initial = tracker.snapshot();
    setStreams((prev) => ({ ...prev, [request]: initial }));
    const history = chatHistory(threadTurns(study, thread));
    const citations = inline
      ? [inline]
      : (study.citations ?? (study.quote ? [{ text: study.quote }] : []));
    requests.current.set(key, request);
    saveStudy(draft, {
      ...switchThread(study, thread),
      ...(attached && { versions: attached.versions }),
      chat: [
        ...(study.chat ?? []),
        {
          id: request,
          thread,
          reviewVersion,
          feedbackVersion: attached?.number,
          feedbackLines: attached && pendingLines(attached.manuscript.body),
          question,
          citations,
          sourceTurn: citations.find((c) => c.sourceTurn)?.sourceTurn,
        },
      ],
      message: "",
      quote: undefined,
      citations: undefined,
    });
    let result;
    try {
      if (attached && !(await queue.flush()))
        throw new Error(
          "원고를 저장하지 못해 전송하지 않았어요. 저장 후 다시 시도하세요.",
        );
      const stream = new Channel<AdvisorEvent>();
      stream.onmessage = (event) => {
        if (requests.current.get(key) !== request) return;
        const next = tracker.receive(event, performance.now());
        setStreams((prev) => ({ ...prev, [request]: next }));
      };
      const answer = await invoke<string>("ask_codex", {
        stream,
        review: !!reviewVersion,
        manuscript: attached?.manuscript,
        request,
        question,
        history,
      });
      result = { answer };
    } catch (e) {
      result = { error: String(e) };
    }
    const timing = tracker.finish(performance.now(), !!result.answer);
    invalidateLimits();
    requests.current.delete(key);
    setStreams((prev) => {
      const next = { ...prev };
      delete next[request];
      return next;
    });
    // A reply can arrive while editing another document. Merge only this turn.
    const studies = state.current.studies;
    const prior = studies?.[id];
    if (!prior?.chat) return;
    update({
      studies: {
        ...studies,
        [id]: {
          ...prior,
          chat: prior.chat.map((t) =>
            t.id === request
              ? linkFeedback({ ...t, ...result, timing }, prior.versions)
              : t,
          ),
        },
      },
    });
    void queue.flush();
  }
  async function deleteDraft(draft: Draft) {
    await queue.deleteDraft(draft.id, (name, revision) =>
      invoke<void>("delete_draft", { name, revision }),
    );
    setDrafts((old) => old.filter((d) => d.id !== draft.id));
    history.current = history.current.filter(
      (r) => r.view !== "edit" || r.id !== draft.id,
    );
    if (state.current.lastDraft === draft.id) {
      update({ lastDraft: null, writing: false });
      void queue.flush();
    }
    if (view === "edit") {
      if (history.current.at(-1)?.view === "drafts") history.current.pop();
      change({ view: "drafts" });
    }
    setDeleteTarget(null);
  }
  function create(title = "", content = "", refs: string[] = []) {
    const time = Date.now();
    const d = { title, body: content, refs, time, created: time, id: uid() };
    if (title || content || refs.length) {
      writeDraft(d);
      go("edit", { id: d.id });
    } else {
      go("edit", { id: d.id, blank: d });
    }
  }
  function branch(
    parent: Draft,
    item: Omit<Origin, "time" | "parent">,
    later = false,
  ) {
    if (!drafts.some((d) => d.id === parent.id)) writeDraft(parent);
    const time = Date.now();
    const child = {
      id: uid(),
      title: "",
      body: "",
      time,
      created: time,
      refs: [],
    };
    if (later) {
      queue.put(child.id + ".md", draftText(child));
      setDrafts((old) => [child, ...old]);
    } else writeDraft(child);
    update(
      {
        studies: {
          ...state.current.studies,
          [child.id]: {
            ...initialStudy,
            origin: { ...item, parent: parent.id, time: child.time },
          },
        },
      },
      "탐구 분리",
    );
    if (!later) go("edit", { id: child.id });
  }
  function learn(word: string, meaning: string) {
    const time = Date.now();
    const d = { id: uid(), title: "", body: "", time, created: time, refs: [] };
    writeDraft(d);
    update(
      {
        studies: {
          ...state.current.studies,
          [d.id]: {
            ...initialStudy,
            goal: [word, meaning].filter(Boolean).join(" · "),
            keywords: [{ word, meaning }],
          },
        },
      },
      "학습 키워드",
    );
    go("edit", { id: d.id });
  }
  function record() {
    if (!body.trim()) return;
    const prompt = own ? { text: body.trim(), refs: [] } : current;
    const entry = {
      id: uid(),
      prompt,
      body: own ? "" : body.trim(),
      time: Date.now(),
    };
    const scratch = { ...journal.scratch };
    delete scratch[k];
    update(
      {
        scratch,
        history: [entry, ...journal.history],
        prompt,
        own: false,
        done: false,
      },
      own ? "질문" : "한 줄 기록",
    );
    setJust(true);
    setReveal(false);
    void queue.flush();
  }
  async function reload(pick: boolean) {
    setBusy(true);
    setError("");
    try {
      const raw = await invoke<RawLibrary | null>("read_library", { pick });
      if (raw) {
        const nextLib = library(raw);
        setLib(nextLib);
        if (raw.folder !== lib.folder) {
          update({ prompt: null, own: false, done: false });
          setJust(false);
          setReveal(false);
        }
        if (!nextLib.notes.length)
          setError(
            "type이 study인 Markdown 노트가 없습니다. 공부 폴더를 확인해 주세요.",
          );
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const win = getCurrentWindow();
    let closing = false;
    const stop = win.onCloseRequested(async (e) => {
      e.preventDefault();
      if (closing || document.querySelector("dialog[data-sending]")) return;
      closing = true;
      if (await queue.flush()) await win.destroy();
      closing = false;
    });
    const blur = () => void queue.flush();
    window.addEventListener("blur", blur);
    return () => {
      void stop.then((fn) => fn());
      window.removeEventListener("blur", blur);
    };
  }, [queue]);
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (e.isComposing || e.keyCode === 229) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (deleteTarget || document.querySelector("dialog[open]")) {
        if (mod && ["s", "k", "b"].includes(key)) e.preventDefault();
        return;
      }
      if (mod && key === "s") {
        e.preventDefault();
        void queue.flush();
      }
      if (settings) {
        if (e.key === "Escape") exitSettings();
        if (mod && (key === "k" || key === "b")) e.preventDefault();
        return;
      }
      if (mod && key === "k") {
        e.preventDefault();
        // Revealing search should not change the saved sidebar preference.
        setClosed(false);
        requestAnimationFrame(() => {
          search.current?.focus();
          search.current?.select();
        });
      }
      if (mod && key === "b" && view !== "edit") {
        e.preventDefault();
        toggleSidebar();
      }
      if (e.key === "Escape") {
        if (view === "search" || document.activeElement === search.current) {
          e.preventDefault();
          search.current?.blur();
          if (view === "search") back();
        } else if (activity) setActivity(false);
        else if (view === "recall" && own) update({ own: false });
      }
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });
  const personalKeywords = drafts.flatMap((d) =>
    (journal.studies?.[d.id]?.keywords ?? [])
      .filter((k) => !filter || k.word === filter)
      .map((k) => ({ k, d })),
  );
  function noteList(items: Note[]) {
    return (
      <div className="notes">
        {items.map((n) => (
          <button
            key={n.id}
            className="noteRow"
            onClick={() => go("read", { id: n.id })}
          >
            <FileText />
            <span>{n.title}</span>
            <small>{n.tags[0]}</small>
            <small className="level" data-level={n.status}>
              {n.status}
            </small>
            <small>{n.date.slice(5).replace("-", ".")}</small>
          </button>
        ))}
        {!items.length && <p className="empty">표시할 학습 키워드가 없어요.</p>}
      </div>
    );
  }
  function draftList(items: Draft[]) {
    return (
      <div className="cards">
        {items.map((d, i) => (
          <div className="draftCard" key={d.id}>
            <button className="draft" onClick={() => go("edit", { id: d.id })}>
              <span className={"book cover" + (i % 3)} />
              <span className="words">
                <strong>{draftLabel(d)}</strong>
                <small className="draftStatus">
                  {fileStatus(d)} ·{" "}
                  {d.refs.length
                    ? "기존 노트 연결 " + d.refs.length + "개"
                    : d.body.length + "자"}
                </small>
                <span className="draftDates">
                  수정　{stamp(d.time)}
                  <br />
                  생성　{stamp(d.created)}
                </span>
              </span>
            </button>
            <Button
              size="icon"
              className="deleteDraft"
              title="원고 삭제"
              aria-label={draftLabel(d) + " 원고 삭제"}
              onClick={() => setDeleteTarget(d)}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        {!items.length && (
          <button className="newCard" onClick={() => create()}>
            <Plus />새 원고 시작하기
          </button>
        )}
      </div>
    );
  }
  function records(full: boolean) {
    return (
      <div className="records">
        {(full ? entries : entries.slice(0, 1)).map((e) => (
          <div key={e.id} className="record">
            <span className="round">
              <History />
            </span>
            <div className="words">
              <strong>{e.prompt.text}</strong>
              <small>
                {when(e.time)} · {e.body ? "내 생각" : "내 질문"}
              </small>
              {full && e.body && <p>{e.body}</p>}
            </div>
            <div className="stack">
              {full && (
                <Button
                  size="sm"
                  onClick={() => create(e.prompt.text, e.body, e.prompt.refs)}
                >
                  <PenLine />
                  원고로
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => choose(e.prompt)}
              >
                이어가기
                <ArrowRight />
              </Button>
            </div>
          </div>
        ))}
      </div>
    );
  }

  const workspace = {
    drafts,
    journal,
    edit: (id: string, inquiry?: string) => go("edit", { id, inquiry }),
  };
  const home = (
    <Home {...workspace} show={(v) => go(v)} create={() => create()} />
  );
  const recall = (
    <>
      <section className="hero">
        <Artwork />
        {!own && (
          <Button
            size="icon"
            className="pin"
            title="질문 저장"
            aria-label="질문 저장"
            aria-pressed={pinned}
            onClick={() => pin(current)}
          >
            <Bookmark fill={pinned ? "currentColor" : "none"} />
          </Button>
        )}
        <div className="lead">
          <div className="eyebrow">
            {journal.done || just ? <Check /> : <Sparkles />}
            {journal.done
              ? "오늘은 여기까지"
              : just
                ? "기록을 남겼어요"
                : own
                  ? "내 질문"
                  : previous
                    ? "이어서 생각하기"
                    : "오늘의 질문"}
          </div>
          <h1>{own ? "오늘 어떤 점이 궁금했나요?" : current.text}</h1>
          {!just && !journal.done && (
            <div className="tools">
              {own ? (
                <button onClick={() => update({ own: false })}>
                  <ArrowLeft />
                  돌아가기
                </button>
              ) : (
                <>
                  <button onClick={next}>
                    <RefreshCw />
                    다른 질문
                  </button>
                  <button
                    onClick={() => {
                      update({ own: true });
                      setReveal(false);
                      input.current?.focus();
                    }}
                  >
                    <PenLine />내 질문 적기
                  </button>
                  {previous?.body && (
                    <button onClick={() => setReveal(!reveal)}>
                      <History />
                      {reveal ? "지난 답 가리기" : "지난 답 보기"}
                    </button>
                  )}
                  {!!visibleRefs.length && (
                    <button onClick={() => go("related")}>
                      <BookOpen />
                      관련 노트 {visibleRefs.length}개
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
        {!own && (just || reveal) && previous?.body && (
          <p className="answer">{previous.body}</p>
        )}
        {journal.done ? (
          <div className="actions">
            <Button variant="outline" onClick={() => choose(current)}>
              <History />
              다시 생각하기
            </Button>
            <Button onClick={next}>다른 질문</Button>
            <Button onClick={() => update({ own: true, done: false })}>
              내 질문 적기
            </Button>
          </div>
        ) : just ? (
          <div className="actions">
            <Button
              variant="primary"
              onClick={() => {
                setJust(false);
                update({ done: true });
                void queue.flush();
              }}
            >
              오늘은 여기까지
              <Check />
            </Button>
            <Button
              onClick={() => {
                setJust(false);
                setReveal(true);
              }}
            >
              더 생각하기
            </Button>
            <Button
              onClick={() => create(current.text, previous?.body, current.refs)}
            >
              원고로 이어 쓰기
              <ArrowRight />
            </Button>
          </div>
        ) : (
          <div className="entry">
            <textarea
              ref={input}
              rows={1}
              placeholder={
                own
                  ? "오늘 풀고 싶은 질문을 적어 보세요."
                  : "내 생각이나 막힌 부분을 한 줄로 남겨 보세요."
              }
              aria-label={own ? "내 질문" : "내 생각"}
              value={body}
              onChange={(e) =>
                update({ scratch: { ...journal.scratch, [k]: e.target.value } })
              }
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  e.keyCode !== 229
                ) {
                  e.preventDefault();
                  record();
                }
              }}
            />
            <Button variant="primary" disabled={!body.trim()} onClick={record}>
              기록하기
              <CornerDownLeft />
            </Button>
          </div>
        )}
      </section>
      {!notes.length && (
        <div className="notice">
          <Button
            variant="outline"
            onClick={() => reload(true)}
            disabled={busy}
          >
            공부 폴더 선택
          </Button>
        </div>
      )}
    </>
  );
  const workspaceTools = (
    <>
      <Button
        size="icon"
        aria-label="사이드바 전환"
        aria-expanded={!closed}
        title="사이드바 전환"
        onClick={toggleSidebar}
      >
        <PanelLeft />
      </Button>
      <i />
      {view !== "home" && (
        <Button size="icon" aria-label="뒤로" onClick={back}>
          <ArrowLeft />
        </Button>
      )}
      <button className="crumb" onClick={() => go("home")}>
        작업실
      </button>
      <ChevronRight className="crumb" />
      <b>{labels[view]}</b>
      <SaveStatus status={status} />
      {view === "edit" && active && (
        <div className="panelSlot" ref={setPanelSlot} />
      )}
    </>
  );
  const study = view === "notes" || view === "read" || view === "related";
  return (
    <div className={"shell " + (closed ? "collapsed" : "")}>
      {!closed && (
        <aside className="rail" hidden={!!settings}>
          <button
            className="brand-home"
            aria-label="Q07K.dev Studio 홈"
            onClick={() => go("home")}
          >
            <StudioBrand />
          </button>
          <button className="compose" onClick={() => create()}>
            <Plus />새 글 쓰기
          </button>
          <label className="search">
            <Search />
            <input
              type="search"
              ref={search}
              aria-label="검색"
              aria-keyshortcuts="Control+k"
              value={query}
              onChange={(e) => {
                if (e.target.value) go("search", { query: e.target.value });
                else if (view === "search") back();
              }}
              placeholder="검색"
            />
            <kbd aria-hidden="true">Ctrl K</kbd>
          </label>
          <nav>
            <button
              className={view === "home" ? "selected" : ""}
              onClick={() => go("home")}
            >
              <SquareTerminal />홈
            </button>
            <Group
              name="내 원고"
              icon={<Files />}
              count={drafts.length}
              active={view === "drafts" || view === "edit"}
              onClick={() => go("drafts")}
            >
              {drafts.slice(0, 4).map((d) => (
                <button key={d.id} onClick={() => go("edit", { id: d.id })}>
                  <span>{draftLabel(d)}</span>
                </button>
              ))}
              <button onClick={() => create()}>
                <Plus />새 원고
              </button>
            </Group>
            <button
              className={study ? "selected" : ""}
              onClick={() => go("notes")}
            >
              <StudyKeywordIcon />
              학습 키워드
            </button>
            <Group
              name="혼자 복습"
              icon={<SelfReviewIcon />}
              active={
                view === "recall" || view === "marks" || view === "history"
              }
              onClick={() => go("recall")}
            >
              <button onClick={() => go("history")}>공부 기록</button>
              <button onClick={() => go("marks")}>저장한 질문</button>
            </Group>
          </nav>
          <div className="railFoot">
            <button
              className={view === "growth" ? "selected" : ""}
              onClick={() => go("growth")}
            >
              <ChartNoAxesCombined />
              나의 성장<small>{Object.keys(journal.days).length}일</small>
            </button>
            <hr />
            <button onClick={(e) => openSettings(e.currentTarget)}>
              <Settings />
              설정 및 프로필
              <ChevronRight className="ml-auto" />
            </button>
          </div>
        </aside>
      )}
      {settings && (
        <SettingsSidebar
          page={settings}
          select={setSettings}
          onExit={exitSettings}
        />
      )}
      <WindowBar>
        {settings ? (
          <>
            <Settings />
            <b>설정 및 프로필</b>
          </>
        ) : (
          workspaceTools
        )}
      </WindowBar>
      <div
        className={
          view === "edit" && !settings ? "sheet writingSheet" : "sheet"
        }
      >
        {fails && (
          <div className="notice red" role="alert">
            {status}
            <Button variant="outline" onClick={() => void queue.flush()}>
              재시도
            </Button>
            <Button variant="outline" onClick={recover}>
              복구 사본 저장 후 닫기
            </Button>
          </div>
        )}
        {error && (
          <div className="notice" role="alert">
            {error}
            <Button size="icon" aria-label="닫기" onClick={() => setError("")}>
              <X />
            </Button>
          </div>
        )}
        {settings && (
          <SettingsPanel
            page={settings}
            library={lib}
            path={data.ws.path}
            busy={busy}
            reload={reload}
            openFolder={openFolder}
          />
        )}
        {/* Keep the editor, undo history and scroll position mounted behind settings. */}
        <main
          ref={main}
          hidden={!!settings}
          className={view === "edit" ? "editing" : ""}
        >
          <Suspense fallback={<p>열고 있습니다…</p>}>
            {view === "home" && home}
            {view === "growth" && (
              <Growth
                {...workspace}
                versions={(id) => go("edit", { id, showVersions: true })}
              />
            )}
            {view === "recall" && recall}
            {view === "drafts" && (
              <section>
                <Head title={"내 원고 · " + drafts.length}>
                  <div className="actions">
                    <Button size="sm" onClick={() => setTrash(true)}>
                      <Trash2 />
                      휴지통
                    </Button>
                    <Button size="sm" onClick={openFolder}>
                      <FolderOpen />
                      폴더 열기
                    </Button>
                  </div>
                </Head>
                {trash && <Trash close={() => setTrash(false)} />}
                {draftList(drafts)}
              </section>
            )}
            {view === "edit" && active && (
              <Editor
                key={id}
                panelSlot={panelSlot}
                draft={active}
                request={currentRequest}
                askAI={(question, inline, version) =>
                  void askAI(active, question, inline, version)
                }
                feedback={(question) =>
                  void askAI(active, question, undefined, undefined, true)
                }
                study={journal.studies?.[active.id] ?? initialStudy}
                saveStudy={(patch) => saveStudy(active, patch)}
                onFinish={() => go("home")}
                stream={streams[currentRequest ?? ""]}
                knownTags={words(
                  drafts.flatMap((d) => d.blog?.topics ?? "").join(","),
                )}
                workspace={workspace}
                inquiry={route.inquiry}
                showVersions={route.showVersions}
                branch={(item, later) => branch(active, item, later)}
                update={writeDraft}
                flush={() => queue.flush()}
                onDelete={
                  savedDraft ? () => setDeleteTarget(savedDraft) : undefined
                }
              />
            )}
            {view === "history" && (
              <>
                <section>
                  <Head title="학습 활동">
                    <Button size="sm" onClick={() => setActivity(!activity)}>
                      {activity ? "접기" : "날짜별 보기"}
                    </Button>
                  </Head>
                  <div className="stats">
                    {[
                      ["활동한 날", Object.keys(journal.days).length],
                      [
                        "남긴 질문",
                        journal.history.filter((h) => !h.body).length,
                      ],
                      [
                        "직접 쓴 답",
                        journal.history.filter((h) => h.body).length,
                      ],
                    ].map(([s, n]) => (
                      <div key={s}>
                        {s}
                        <strong>{n}</strong>
                      </div>
                    ))}
                  </div>
                  {activity &&
                    Object.entries(journal.days)
                      .sort(([a], [b]) => b.localeCompare(a))
                      .map(([date, events]) => (
                        <div key={date} className="activity">
                          {date}
                          <small>{events.join(" · ")}</small>
                        </div>
                      ))}
                </section>
                <section>
                  <Head title="공부 기록" />
                  {records(true)}
                </section>
              </>
            )}
            {view === "marks" && (
              <section>
                <Head title="저장한 질문">
                  {!journal.pins.length && (
                    <Hint text="혼자 복습에서 책갈피를 누르면 질문이 저장됩니다." />
                  )}
                </Head>
                <div className="records">
                  {journal.pins.map((p) => (
                    <div className="record" key={promptKey(p)}>
                      <Button
                        size="icon"
                        aria-label="저장 해제"
                        onClick={() => pin(p)}
                      >
                        <Bookmark fill="currentColor" />
                      </Button>
                      <strong className="words">{p.text}</strong>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => choose(p)}
                      >
                        생각 적기
                      </Button>
                    </div>
                  ))}
                </div>
              </section>
            )}
            {view === "notes" && (
              <section>
                <Head
                  title={
                    (filter || "학습 키워드") +
                    " · " +
                    (results.length + personalKeywords.length)
                  }
                >
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => reload(false)}
                  >
                    <RefreshCw />
                    {busy ? "읽는 중" : "새로고침"}
                  </Button>
                </Head>

                <div className="filters">
                  {["", ...statuses].map((s) => (
                    <Button
                      key={s}
                      size="sm"
                      variant={filter === s ? "muted" : "outline"}
                      onClick={() => go("notes", { filter: s })}
                    >
                      {s || "전체"}
                    </Button>
                  ))}
                  <select
                    className="field"
                    aria-label="태그"
                    value={themes.some(([t]) => t === filter) ? filter : ""}
                    onChange={(e) => go("notes", { filter: e.target.value })}
                  >
                    <option value="">모든 태그</option>
                    {themes.map(([t]) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>
                {personalKeywords.map(({ d, k }, i) => (
                  <div key={d.id + i} className="record">
                    <button
                      className="words text-left"
                      onClick={() => go("edit", { id: d.id })}
                    >
                      <strong>{k.word}</strong>
                      <small>{k.meaning}</small>
                    </button>
                    <Button size="sm" onClick={() => learn(k.word, k.meaning)}>
                      새 노트
                    </Button>
                  </div>
                ))}
                {(results.length > 0 || !personalKeywords.length) &&
                  noteList(results)}
              </section>
            )}
            {view === "related" && (
              <section>
                <Head title={current.text} />
                {noteList(visibleRefs)}
              </section>
            )}
            {view === "read" &&
              (note ? (
                <section className="reader">
                  <div className="actions">
                    <small>
                      {note.status} · {note.date} · 읽기 전용
                    </small>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => choose(forNote(note, notes))}
                    >
                      <Undo2 />
                      다시 풀기
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() =>
                        learn(note.title, note.body || note.tags.join(" · "))
                      }
                    >
                      <PenLine />이 주제로 쓰기
                    </Button>
                  </div>
                  <h1>{note.title}</h1>
                  <p>
                    {note.body ||
                      note.tags.join(" · ") ||
                      "남겨 둔 맥락이 없습니다."}
                  </p>
                  {!!note.related.length && (
                    <>
                      <Head title="함께 볼 노트" />
                      {noteList(
                        notes.filter((n) => note.related.includes(n.id)),
                      )}
                    </>
                  )}
                </section>
              ) : (
                <p>현재 연결된 폴더에 해당 노트가 없어요.</p>
              ))}
            {view === "search" && (
              <>
                {!!texts.length && (
                  <section>
                    <Head title={"내 원고 · " + texts.length} />
                    {draftList(texts)}
                  </section>
                )}
                {!!entries.length && (
                  <section>
                    <Head title={"공부 기록 · " + entries.length} />
                    {records(true)}
                  </section>
                )}
                <section>
                  <Head title={"학습 키워드 · " + results.length} />
                  {noteList(results)}
                </section>
              </>
            )}
          </Suspense>
        </main>
      </div>
      {deleteTarget && (
        <DeleteDraftDialog
          draft={deleteTarget}
          cancel={() => setDeleteTarget(null)}
          confirm={() => deleteDraft(deleteTarget)}
        />
      )}
    </div>
  );
}
