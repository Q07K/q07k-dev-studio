import { useEffect, useMemo, useRef, useState, lazy, Suspense } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronRight,
  CornerDownLeft,
  Ellipsis,
  FileText,
  Files,
  FolderOpen,
  History,
  NotebookPen,
  PanelLeft,
  PenLine,
  Plus,
  RefreshCw,
  Search,
  Server,
  Settings,
  Sparkles,
  SquareTerminal,
  Tag,
  Timer,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { Button, Group, Head, StudioBrand } from "./ui";
import { SettingsPanel, SettingsSidebar, type SettingsPage } from "./Settings";
import { WindowBar } from "./WindowBar";
import { Artwork } from "./Artwork";
import { initialStudy, outstanding, type Study } from "./study";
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
const Markdown = lazy(() =>
  import("./Editor").then((m) => ({ default: m.Markdown })),
);
const labels = {
  home: "홈",
  notes: "공부 노트",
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
  blank?: Draft;
};
const uid = () => crypto.randomUUID();
const byTime = (a: { time: number }, b: { time: number }) => b.time - a.time;
const statuses = ["검증 전", "부분", "통과"];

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
        <strong>{draft.title.trim() || "제목 없는 글"}</strong>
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
  const [closed, setClosed] = useState(false),
    [more, setMore] = useState(false),
    [reveal, setReveal] = useState(false),
    [just, setJust] = useState(false);
  const [settings, setSettings] = useState<SettingsPage | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Draft | null>(null);
  const settingsTrigger = useRef<HTMLButtonElement | null>(null);
  const [activity, setActivity] = useState(false);
  const search = useRef<HTMLInputElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    main = useRef<HTMLElement>(null);
  const notes = lib.notes;
  const deck = useMemo(() => prompts(notes), [notes]);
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
  const last = journal.history[0];
  const recentDraft =
    drafts.find((d) => d.id === journal.lastDraft && journal.studies?.[d.id]) ??
    drafts
      .filter((d) => journal.studies?.[d.id]?.finishedAt)
      .sort(
        (a, b) =>
          journal.studies![b.id].finishedAt! -
          journal.studies![a.id].finishedAt!,
      )[0];
  const recentStudy = recentDraft && journal.studies?.[recentDraft.id];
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
    (d.title + " " + d.body).toLowerCase().includes(term),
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
    else if (to !== view || to === "read") history.current.push(route);
    change({ view: to, ...opts });
  }
  function back() {
    change(history.current.pop() || { view: "home" });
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
    go("home");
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
  function writeDraft(d: Draft, position?: Study["position"]) {
    queue.put(d.id + ".md", draftText(d));
    setDrafts((old) => [d, ...old.filter((x) => x.id !== d.id)]);
    const studies = state.current.studies;
    const prior = studies?.[d.id] ?? initialStudy;
    update(
      {
        lastDraft: d.id,
        writing: true,
        ...(position
          ? {
              studies: {
                ...studies,
                [d.id]: { ...prior, finishedAt: undefined, position },
              },
            }
          : {}),
      },
      "원고 작성",
    );
  }
  function saveStudy(d: Draft, patch: Partial<Study>) {
    const studies = state.current.studies;
    const prior = studies?.[d.id] ?? initialStudy;
    const next = { ...prior, finishedAt: undefined, ...patch };
    if (!savedDraft) {
      if (
        !next.goal.trim() &&
        !next.pending?.text.trim() &&
        !next.pending?.reason.trim() &&
        !next.questions.length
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
      patch.questions ? "탐구 기록" : undefined,
    );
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
    const d = { title, body: content, refs, time: Date.now(), id: uid() };
    if (title || content || refs.length) {
      writeDraft(d);
      go("edit", { id: d.id });
    } else {
      go("edit", { id: d.id, blank: d });
    }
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
        setClosed(false);
        requestAnimationFrame(() => {
          search.current?.focus();
          search.current?.select();
        });
      }
      if (mod && key === "b" && view !== "edit") {
        e.preventDefault();
        setClosed((x) => !x);
      }
      if (e.key === "Escape") {
        if (view === "search" || document.activeElement === search.current) {
          e.preventDefault();
          search.current?.blur();
          if (view === "search") back();
        } else if (activity) setActivity(false);
        else if (view === "home" && own) update({ own: false });
      }
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });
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
        {!items.length && <p className="empty">표시할 공부 노트가 없어요.</p>}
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
                <strong>{d.title || "제목 없는 글"}</strong>
                <small>
                  {when(d.time)} 수정 ·{" "}
                  {d.refs.length
                    ? "참고 노트 " + d.refs.length + "개"
                    : d.body.length + "자"}
                </small>
              </span>
            </button>
            <Button
              size="icon"
              className="deleteDraft"
              title="원고 삭제"
              aria-label={(d.title.trim() || "제목 없는 글") + " 원고 삭제"}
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
        {!entries.length && (
          <p className="empty">첫 질문이나 생각을 남기면 이곳에 쌓입니다.</p>
        )}
      </div>
    );
  }

  const home = (
    <>
      <section className="studyHome">
        <span className="studySymbol">
          <NotebookPen />
        </span>
        {recentStudy && recentDraft ? (
          <>
            <div className="words">
              <small>
                지난 학습 · {recentDraft.title || "제목 없는 글"}
                {outstanding(recentStudy).length > 0
                  ? " · 남은 질문 " + outstanding(recentStudy).length + "개"
                  : ""}
              </small>
              <strong>
                {recentStudy.goal ||
                  recentStudy.position?.excerpt ||
                  recentStudy.questions.at(-1)?.text ||
                  "쓰던 자리에서 계속하기"}
              </strong>
            </div>
            <Button
              size="sm"
              variant="primary"
              onClick={() => go("edit", { id: recentDraft.id })}
            >
              이어 쓰기
              <ArrowRight />
            </Button>
          </>
        ) : (
          <>
            <div className="words">
              <strong>공부하며 쓰기</strong>
              <small>
                쓰다가 생긴 질문은 문장에 남기고, 그 자리에서 이어 가세요.
              </small>
            </div>
            <Button size="sm" variant="outline" onClick={() => create()}>
              노트 시작
              <ArrowRight />
            </Button>
          </>
        )}
      </section>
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
          SiloRoot 공부 노트를 연결하면 이전에 공부한 주제로 시작할 수 있어요.
          <Button
            variant="outline"
            onClick={() => reload(true)}
            disabled={busy}
          >
            공부 폴더 선택
          </Button>
        </div>
      )}
      {last && !just && !journal.done && (
        <section>
          <Head title="최근 공부 기록" more={() => go("history")} />
          {records(false)}
        </section>
      )}
      <section>
        <Head
          title={drafts.length ? "이어서 쓰기" : "내 원고"}
          more={() => go("drafts")}
        />
        {draftList(drafts.slice(0, 2))}
      </section>
      <section>
        <Head title="공부 노트" more={() => go("notes")} />
        {noteList(notes.slice(0, 3))}
      </section>
    </>
  );
  const workspaceTools = (
    <>
      <Button
        size="icon"
        aria-label="사이드바 전환"
        title="사이드바 전환"
        onClick={() => setClosed(!closed)}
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
      <small role="status" className={fails ? "red" : ""}>
        {fails ? "저장 실패" : status}
      </small>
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
            <h4>메뉴</h4>
            <Group
              name="작업실"
              icon={<SquareTerminal />}
              open
              onClick={() => go("home")}
            >
              <button
                className={view === "home" ? "selected" : ""}
                onClick={() => go("home")}
              >
                홈
              </button>
              <button
                className={view === "history" ? "selected" : ""}
                onClick={() => go("history")}
              >
                공부 기록<small>{journal.history.length || ""}</small>
              </button>
              <button
                className={view === "marks" ? "selected" : ""}
                onClick={() => go("marks")}
              >
                저장한 질문<small>{journal.pins.length || ""}</small>
              </button>
            </Group>
            <Group
              name="공부 노트"
              icon={<BookOpen />}
              count={notes.length}
              active={study && !filter}
              onClick={() => go("notes")}
            >
              {statuses.map((s) => (
                <button
                  key={s}
                  className={filter === s ? "selected" : ""}
                  onClick={() => go("notes", { filter: s })}
                >
                  {s}
                  <small>{notes.filter((n) => n.status === s).length}</small>
                </button>
              ))}
            </Group>
            <Group
              name="내 원고"
              icon={<Files />}
              count={drafts.length}
              active={view === "drafts" || view === "edit"}
              onClick={() => go("drafts")}
            >
              {drafts.slice(0, 4).map((d) => (
                <button key={d.id} onClick={() => go("edit", { id: d.id })}>
                  <span>{d.title || "제목 없는 글"}</span>
                </button>
              ))}
              <button onClick={() => create()}>
                <Plus />새 원고
              </button>
            </Group>
            {!!themes.length && <h4>주제별 탐색</h4>}
            {themes.slice(0, more ? undefined : 4).map(([t, num], i) => (
              <button
                key={t}
                className={filter === t ? "selected" : ""}
                onClick={() => go("notes", { filter: t })}
              >
                {i === 0 ? <Server /> : <Tag />}
                {t}
                <small>{num}</small>
              </button>
            ))}
            {themes.length > 4 && (
              <button className="less" onClick={() => setMore(!more)}>
                <Ellipsis />
                {more ? "접기" : "더 보기"}
              </button>
            )}
          </nav>
          <div className="railFoot">
            <button onClick={() => go("history")}>
              <Timer />
              학습 활동<small>{Object.keys(journal.days).length}일</small>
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
      <div className="sheet">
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
            {view === "drafts" && (
              <section>
                <Head title={"내 원고 · " + drafts.length}>
                  <Button size="sm" onClick={openFolder}>
                    <FolderOpen />
                    폴더 열기
                  </Button>
                </Head>
                {draftList(drafts)}
              </section>
            )}
            {view === "edit" && active && (
              <Editor
                key={id}
                draft={active}
                study={journal.studies?.[active.id] ?? initialStudy}
                saveStudy={(patch) => saveStudy(active, patch)}
                onFinish={() => go("home")}
                notes={notes}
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
                <Head title="저장한 질문" />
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
                  {!journal.pins.length && (
                    <p className="empty">
                      홈에서 다시 보고 싶은 질문의 책갈피를 눌러 보세요.
                    </p>
                  )}
                </div>
              </section>
            )}
            {view === "notes" && (
              <section>
                <Head title={(filter || "공부 노트") + " · " + results.length}>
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
                    aria-label="주제"
                    value={themes.some(([t]) => t === filter) ? filter : ""}
                    onChange={(e) => go("notes", { filter: e.target.value })}
                  >
                    <option value="">모든 주제</option>
                    {themes.map(([t]) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>
                {noteList(results)}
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
                      onClick={() => create(note.title, "", [note.id])}
                    >
                      <NotebookPen />이 주제로 쓰기
                    </Button>
                  </div>
                  <Markdown body={note.body} />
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
                  <Head title={"공부 노트 · " + results.length} />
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
