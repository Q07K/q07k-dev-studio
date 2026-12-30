import { useEffect, useRef, useState, type ReactNode } from "react";
import { Markdown } from "./Markdown";
import { GuideButton } from "./Guide";
import { ArticleMap } from "./ArticleMap";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bookmark,
  FileText,
  GitBranch,
  Link2,
  MessageSquareText,
  Network,
  PenLine,
  Plus,
  Send,
  Square,
  Sparkles,
  StudyHistoryIcon,
} from "./icons";
import { Button } from "./ui";
import { when, type Draft, type Journal } from "./model";
import {
  ancestry,
  article,
  articleName,
  draftName,
  fromDraft,
  linkDraft,
  newTopic,
  patchArticle,
  patchQuestion,
  question,
  readyDraft,
  toggleRef,
  branchOptions,
  branchNotes,
  appendExcerpt,
  inheritedStudy,
  extractionPrompt,
  retryAsked,
  questionKey,
  streamStudyBody,
  parseSuggestions,
  suggestPrompt,
  locateLink,
  type Topic,
  type Article,
  type Stage,
  type TopicQuestion,
} from "./topics";
import { askStudy, type TopicTask, type TopicChange } from "./useTopicAdvisor";
import "./topics.css";

export type TopicContext = {
  weave: () => void;
  t: Topic;
  stage: Stage;
  drafts: Draft[];
  journal: Journal;
  change: (edit: TopicChange) => void;
  nav: (stage: Stage, plan?: string) => void;
  open: (id: string, turn?: string) => void;
  task: (key: string, editorial?: boolean) => TopicTask;
  returnPlan?: string;
};
type HubProps = {
  weave: () => void;
  topics: Topic[];
  drafts: Draft[];
  journal: Journal;
  enter: (t: Topic, create?: boolean, draftId?: string) => void;
  start: (t: Topic) => void;
  all: () => void;
  fresh?: boolean;
};
export function TopicHome({
  weave,
  topics,
  drafts,
  journal,
  enter,
  start,
  all,
  fresh,
}: HubProps) {
  const [adding, setAdding] = useState(!!fresh || !topics.length);
  const [title, setTitle] = useState(""),
    [first, setFirst] = useState("");
  const [legacy, setLegacy] = useState("");
  const tooLong = first.trim().length > 3400;
  const valid = !tooLong && !!(title.trim() || first.trim());
  const last = topics.find((t) => t.id === journal.lastTopic) || topics[0];
  const here = last?.questions.find((q) => q.id === last.focus);
  const d = drafts.find((v) => v.id === legacy);
  return (
    <section className="topicHome">
      <div className="topicRow">
        <div className="topicKicker">
          <BookOpen />내 학습 주제
        </div>
        <div className="actions">
          <Button size="sm" variant="outline" onClick={weave}>
            <PenLine />
            {journal.weaves?.length
              ? "기록으로 쓰기 · 이어서"
              : "기록으로 쓰기"}
          </Button>
          {!!topics.length && !adding && (
            <Button size="sm" onClick={() => setAdding(true)}>
              <Plus />새 주제
            </Button>
          )}
          {!!topics.length && !fresh && (
            <Button size="sm" onClick={all}>
              모두 보기 · {topics.length}
            </Button>
          )}
        </div>
      </div>
      {adding ? (
        <form
          className="topicStart"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) start(newTopic(title, first));
          }}
        >
          <h1>무엇이 궁금한가요?</h1>
          <input
            className="field"
            aria-label="학습 주제 이름"
            placeholder="학습 주제 · 예를 들어 LLM 개발 (선택)"
            value={title}
            maxLength={280}
            onChange={(e) => setTitle(e.target.value)}
          />
          <textarea
            className="field"
            aria-label="첫 질문"
            rows={4}
            placeholder="첫 질문을 적어 보세요. 예를 들어 Transformer란? 줄을 바꿔 배경이나 예시도 덧붙일 수 있어요."
            value={first}
            onChange={(e) => setFirst(e.target.value)}
          />
          {tooLong && (
            <small role="alert" className="red">
              첫 질문을 3,400자 이내로 줄여 주세요. 현재 {first.trim().length}
              자예요.
            </small>
          )}
          <small>
            {!first.trim()
              ? "첫 질문을 비워 두면 주제를 그대로 Codex에 물어봐요."
              : first.includes("\n")
                ? "여러 줄도 한 메시지로 Codex에 보내요. 답변을 읽고 따로 공부할 질문을 고를 수 있어요."
                : "시작하면 주제와 첫 질문을 Codex에 보내요."}{" "}
            학습 기록은 비공개예요.
          </small>
          <div className="actions">
            <Button type="submit" variant="primary" disabled={!valid}>
              공부 시작하기 <ArrowRight />
            </Button>
            <Button
              type="button"
              disabled={!valid}
              onClick={() => enter(newTopic(title, first), true)}
            >
              보내지 않고 저장
            </Button>
            {last && (
              <Button type="button" onClick={() => setAdding(false)}>
                취소
              </Button>
            )}
          </div>
        </form>
      ) : (
        last && (
          <div className="topicStart">
            <h1>{last.title}</h1>
            {here && here.title !== last.title && <p>{here.title}</p>}
            <div className="actions">
              <Button variant="primary" onClick={() => enter(last)}>
                이어서 공부하기 <ArrowRight />
              </Button>
              <small>
                질문 {last.questions.length}개 · 글 후보 {last.plans.length}편 ·{" "}
                {when(last.at)}
              </small>
            </div>
          </div>
        )
      )}
      {fresh && <TopicList topics={topics} enter={enter} />}
      {!!drafts.length && (
        <details className="topicImport">
          <summary>기존 원고와 공부 기록에서 시작하기</summary>
          <div className="topicRow">
            <select
              className="field"
              aria-label="기존 원고 선택"
              value={legacy}
              onChange={(e) => setLegacy(e.target.value)}
            >
              <option value="">원고 선택</option>
              {drafts.map((v, i) => (
                <option value={v.id} key={v.id}>
                  {i + 1}. {draftName(v, journal.studies?.[v.id])} ·{" "}
                  {when(v.time)}
                </option>
              ))}
            </select>
            <Button
              variant="outline"
              disabled={!d}
              onClick={() => {
                if (!d) return;
                const match = topics.find((t) =>
                  t.plans.some((p) => p.draft === d.id),
                );
                if (match) enter(match, false, d.id);
                else enter(fromDraft(d, drafts, journal), true);
              }}
            >
              {topics.some((t) => t.plans.some((p) => p.draft === legacy))
                ? "연결된 주제 열기"
                : "주제로 이어가기"}
            </Button>
          </div>
          <small>원본은 유지하고 파생 원고와 직접 남긴 설명을 연결해요.</small>
        </details>
      )}
    </section>
  );
}
export function TopicList({
  topics,
  enter,
}: Pick<HubProps, "topics" | "enter">) {
  return (
    <div className="topicList">
      {topics.map((t) => (
        <button key={t.id} onClick={() => enter(t)}>
          <BookOpen />
          <span>
            {t.title}
            <small>
              질문 {t.questions.length}개 · 글 후보 {t.plans.length}편
            </small>
          </span>
          <ArrowRight />
        </button>
      ))}
    </div>
  );
}
export function TaskState({ job }: { job: TopicTask }) {
  return (
    <>
      {job.busy && (
        <div className="topicRow">
          <span role="status">{job.stream?.status || "답변 준비 중…"}</span>
          <Button size="sm" onClick={() => void job.stop()}>
            <Square />
            중지
          </Button>
        </div>
      )}
      {job.error && (
        <p role="alert" className="red">
          {job.error}
        </p>
      )}
    </>
  );
}
export function TopicSide({ ctx }: { ctx: TopicContext }) {
  const { t, stage, drafts, nav, change } = ctx;
  const [rename, setRename] = useState(false);
  return (
    <div className="topicSide">
      <div className="topicRow">
        <h3>{t.title}</h3>
        <Button
          size="icon"
          aria-label="주제 이름 수정"
          onClick={() => setRename(!rename)}
        >
          <PenLine />
        </Button>
      </div>
      {rename && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const title = String(
              new FormData(e.currentTarget).get("name"),
            ).trim();
            if (title) change((a) => ({ ...a, title }));
            setRename(false);
          }}
        >
          <input
            className="field"
            name="name"
            aria-label="바꿀 주제 이름"
            defaultValue={t.title}
            maxLength={280}
          />
          <Button size="sm">저장</Button>
        </form>
      )}
      <small>
        {stage === "study"
          ? "질문 " + t.questions.length + "개"
          : "글 후보 " + t.plans.length + "편"}
      </small>
      {stage === "study"
        ? t.questions.map((q, i) => (
            <button
              key={q.id}
              title={q.title}
              style={
                q.parent
                  ? {
                      paddingLeft:
                        10 + Math.min(3, ancestry(t, q.id).length - 1) * 12,
                    }
                  : undefined
              }
              className={q.id === t.focus ? "selected" : ""}
              onClick={() => change((a) => ({ ...a, focus: q.id }))}
            >
              <span className="topicSerial">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>{q.title}</span>
              {q.note.trim() && <Bookmark />}
            </button>
          ))
        : t.plans.map((p, i) => (
            <button
              className={p.id === t.plan ? "selected" : ""}
              key={p.id}
              onClick={() =>
                nav(
                  stage === "write" && readyDraft(p, drafts)
                    ? "write"
                    : stage === "reader" || stage === "map"
                      ? stage
                      : "plan",
                  p.id,
                )
              }
            >
              {stage === "map" ? (
                <span className="topicSerial">
                  {String(i + 1).padStart(2, "0")}
                </span>
              ) : (
                <FileText />
              )}
              <span>{articleName(p, drafts)}</span>
            </button>
          ))}
    </div>
  );
}
export function TopicTabs({
  ctx,
  collapsed,
}: {
  ctx: TopicContext;
  collapsed: boolean;
}) {
  const { t, nav, stage, change, drafts } = ctx;
  const items = stage === "study" ? t.questions : t.plans;
  const current = t.plans.find((p) => p.id === t.plan) ?? t.plans[0];
  const canPlan =
    t.plans.length > 0 ||
    stage !== "study" ||
    t.questions.some((q) => q.chat?.length || q.note.trim() || q.source);
  return (
    <nav className="topicTabs" aria-label="학습 주제 안에서 이동">
      {collapsed && (
        <select
          className="field"
          aria-label="주제 항목 선택"
          value={stage === "study" ? t.focus : t.plan || ""}
          onChange={(e) => {
            const id = e.target.value;
            if (stage === "study") change((a) => ({ ...a, focus: id }));
            else nav(stage === "write" ? "plan" : stage, id);
          }}
        >
          {items.map((q) => (
            <option key={q.id} value={q.id}>
              {"links" in q ? articleName(q, drafts) : q.title}
            </option>
          ))}
        </select>
      )}
      {(
        [
          ["study", "공부하기", BookOpen],
          ["plan", "글로 엮기", StudyHistoryIcon],
          ["map", "글 관계도", Network],
          ["write", "원고 쓰기", PenLine],
          ["reader", "독자 화면", FileText],
        ] as const
      )
        .filter(
          ([v]) =>
            v === "study" ||
            (v === "plan"
              ? canPlan
              : v === "map"
                ? t.plans.length > 0
                : t.plans.some((p) => readyDraft(p, drafts))),
        )
        .map(([v, label, Icon]) => (
          <Button
            size="sm"
            key={v}
            aria-pressed={stage === v}
            disabled={
              (v === "write" || v === "reader") &&
              (!current || !readyDraft(current, drafts))
            }
            title={
              v === "write" && !current?.draft
                ? "글로 엮기에서 원고를 시작하세요"
                : undefined
            }
            onClick={() => nav(v)}
          >
            <Icon />
            {label}
          </Button>
        ))}
      <Button size="sm" variant="outline" onClick={ctx.weave}>
        <PenLine />
        {stage === "write" ? "기록으로 이어 쓰기" : "기록으로 쓰기"}
      </Button>
    </nav>
  );
}
export function TopicBody({
  ctx,
  children,
}: {
  ctx: TopicContext;
  children?: ReactNode;
}) {
  const { t, stage } = ctx;
  const q = t.questions.find((x) => x.id === t.focus) || t.questions[0];
  const p = t.plans.find((x) => x.id === t.plan) || t.plans[0];
  return (
    <div className="topicBody">
      {stage === "study" && q ? (
        <StudyRoom key={q.id} ctx={ctx} q={q} />
      ) : stage === "map" ? (
        <ArticleMap key={t.id} ctx={ctx} selected={p} />
      ) : stage === "reader" && p ? (
        <Reader key={p.id} ctx={ctx} first={p} />
      ) : stage === "write" && children ? (
        children
      ) : (
        <Planning ctx={ctx} p={p} />
      )}
    </div>
  );
}
function BringNote({
  notes,
  message,
  note,
  apply,
}: {
  notes: ReturnType<typeof branchNotes>;
  message: string;
  note: string;
  apply: (field: "message" | "note", value: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const source = useRef<HTMLTextAreaElement>(null);
  const [id, setId] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const current = notes.find((n) => n.id === id) ?? notes[0];
  const selected = current.note.includes(excerpt) ? excerpt : "";
  const toQuestion = appendExcerpt(message, selected);
  const toNote = appendExcerpt(note, selected);
  const tooLong = !!toQuestion && toQuestion.length > 3400;
  function insert(field: "message" | "note", value?: string) {
    if (!value || (field === "message" && tooLong)) return;
    dialog.current?.close();
    apply(field, value);
  }
  return (
    <>
      <Button
        size="sm"
        className="self-start"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Bookmark />
        분리한 질문에서 내 기록 가져오기
      </Button>
      <dialog
        ref={dialog}
        className="bringNote"
        aria-label="분리한 질문에서 내 기록 가져오기"
        onClose={() => {
          setExcerpt("");
          setId("");
        }}
      >
        <div className="topicBlock">
          <div className="topicRow">
            <h2>가져올 내 학습 기록</h2>
            <GuideButton chapter="study" />
            <Button size="sm" onClick={() => dialog.current?.close()}>
              닫기
            </Button>
          </div>
          <select
            className="field"
            aria-label="기록을 가져올 질문"
            value={current.id}
            onChange={(e) => {
              setId(e.target.value);
              setExcerpt("");
            }}
          >
            {notes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.title}
              </option>
            ))}
          </select>
          <div className="topicRow">
            <small>아래에서 필요한 문장만 선택하세요.</small>
            <Button
              size="sm"
              onClick={() => {
                source.current?.focus();
                source.current?.select();
                setExcerpt(current.note.trim());
              }}
            >
              전체 선택
            </Button>
          </div>
          <textarea
            key={current.id}
            ref={source}
            aria-label="분리한 질문의 내 학습 기록"
            className="field"
            rows={7}
            value={current.note}
            readOnly
            onSelect={(e) => {
              const el = e.currentTarget;
              setExcerpt(
                el.value.slice(el.selectionStart, el.selectionEnd).trim(),
              );
            }}
          />
          <small role="status">
            {!selected
              ? "원래 기록과 대화는 그대로 남아요."
              : `${selected.length}자 선택 · 기존 내용 뒤에 붙이며 자동 전송하지 않아요.`}
          </small>
          {selected && !toNote && <small>내 학습 기록에 이미 있어요.</small>}
          {selected && !toQuestion && <small>질문 입력칸에 이미 있어요.</small>}
          {tooLong && (
            <small>질문이 3,400자를 넘어요. 더 짧게 선택하세요.</small>
          )}
          <div className="actions">
            <Button
              variant="outline"
              disabled={!toQuestion || tooLong}
              onClick={() => insert("message", toQuestion)}
            >
              질문 입력칸에 붙이기
            </Button>
            <Button
              variant="primary"
              disabled={!toNote}
              onClick={() => insert("note", toNote)}
            >
              내 학습 기록에 붙이기
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
function StudyRoom({ ctx, q }: { ctx: TopicContext; q: TopicQuestion }) {
  const { t, change, nav, task, open, journal, drafts, returnPlan } = ctx;
  const job = task(q.id),
    chain = ancestry(t, q.id),
    parent = chain.at(-2);
  const [next, setNext] = useState(""),
    [origin, setOrigin] = useState<{ id: string; from: string }>(),
    [picked, setPicked] = useState<string[]>([]);
  const from = origin?.from;
  const [error, setError] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const notes = branchNotes(t, q.id);
  const source = q.source && drafts.find((d) => d.id === q.source);
  const [showSource, setShowSource] = useState(false);
  const patch = (v: Partial<TopicQuestion>) =>
    change((a) => patchQuestion(a, q.id, v));
  const move = (focus: string) => change((a) => ({ ...a, focus }));
  const message = q.message ?? (q.chat?.length ? "" : q.title.slice(0, 3400));
  const child = t.questions.filter((x) => x.parent === q.id);
  const inherited = inheritedStudy(t, q);
  const [showHistory, setShowHistory] = useState(false);
  const turn = q.chat?.find((x) => x.id === origin?.id);
  const options = turn
    ? branchOptions(turn, child)
    : { asked: [], original: [], suggested: [] };
  const extraction = task("extract-" + origin?.id, true);
  const available = [
    ...options.asked.map((x) => x.text),
    ...options.original,
    ...options.suggested,
  ];
  const selected = picked.filter((text) => available.includes(text));
  const duplicate =
    !!next.trim() &&
    [...child.map((c) => c.title), ...selected].some(
      (text) => questionKey(text) === questionKey(next),
    );
  if (next.trim()) selected.push(next.trim());
  function extractTurn() {
    if (!turn || extraction.busy) return;
    const turns = q.chat ?? [];
    const prior = turns[turns.indexOf(turn) - 1];
    void extraction.run(
      extractionPrompt(t.title, turn, prior),
      [],
      (a, raw) => {
        const latest = a.questions.find((x) => x.id === q.id);
        if (!latest) return a;
        const asked = retryAsked(raw, turn.question);
        return patchQuestion(a, q.id, {
          chat: latest.chat?.map((x) =>
            x.id === turn.id ? { ...x, asked } : x,
          ),
        });
      },
    );
  }
  function option(text: string, quote?: string) {
    return (
      <label key={text} className="topicCheck">
        <input
          type="checkbox"
          aria-label={text}
          disabled={extraction.busy}
          checked={picked.includes(text)}
          onChange={() => setPicked((old) => toggleRef(old, text))}
        />
        <span>
          {text}
          {quote && quote !== text && <small>“{quote}”</small>}
        </span>
      </label>
    );
  }
  const sourceChat = source ? journal.studies?.[source.id]?.chat || [] : [];
  const kept = sourceChat.filter((x) => !q.sourceTurn || x.id === q.sourceTurn);
  useEffect(() => {
    const el = bottom.current;
    if (!el) return;
    // Keep the beginning of a long answer visible. Streaming must not pull the
    // reader down again when they scroll up to a previous turn.
    const turn = el
      .querySelectorAll<HTMLElement>(".topicTurn")
      .item((q.chat?.length ?? 0) - (job.busy ? 0 : 1));
    if (turn)
      el.scrollTop +=
        turn.getBoundingClientRect().top - el.getBoundingClientRect().top - 16;
  }, [q.chat?.length, job.busy]);
  function send(text = message) {
    askStudy(job, t, q, text);
  }
  function branch(ask: boolean) {
    if (
      !turn ||
      !selected.length ||
      duplicate ||
      (ask && selected.length !== 1)
    )
      return;
    const created = selected.map((text): TopicQuestion => {
      const match = options.asked.find((row) => row.text === text);
      const quoted =
        match?.quote || (options.original.includes(text) ? text : undefined);
      const kind = quoted
        ? "asked"
        : options.suggested.includes(text)
          ? "suggested"
          : "manual";
      return {
        ...question(text, q.id, quoted || from),
        branch: { turn: turn.id, kind, parentTitle: q.title.slice(0, 120) },
      };
    });
    const first = created[0];
    change((a) => ({
      ...a,
      questions: [...a.questions, ...created],
      focus: ask ? first.id : q.id,
    }));
    if (ask) askStudy(task(first.id), t, first, first.title);
    else {
      setPicked([]);
      setNext("");
    }
  }
  const openSource = (url: string) => {
    void invoke("open_source", { url }).catch((e) => setError(String(e)));
  };
  const returnTo = t.plans.find((p) => p.id === returnPlan);
  const [noting, setNoting] = useState(!!q.note.trim() || !!returnTo);
  const [editing, setEditing] = useState(false);
  const noteInput = useRef<HTMLTextAreaElement>(null);
  const branchInput = useRef<HTMLInputElement>(null);
  const latest = q.chat?.at(-1);
  const linked = t.plans.filter((p) => p.refs.includes(q.id));
  const showAside = !!returnTo || noting || from !== undefined;
  const ready = !!q.note.trim() || (q.chat?.length ?? 0) >= 2;
  function writeNote() {
    setNoting(true);
    requestAnimationFrame(() => noteInput.current?.focus());
  }
  return (
    <div
      className={
        "topicGrid studyLayout" + (showAside ? "" : " conversationOnly")
      }
    >
      <div className="topicPaper topicStudy">
        <div className="topicHeading">
          <div className="topicCrumbs">
            {chain.slice(-4, -1).map((x) => (
              <button key={x.id} title={x.title} onClick={() => move(x.id)}>
                <ArrowLeft />
                {x.title}
              </button>
            ))}
            {!parent && (
              <span className="topicKicker">
                <BookOpen />
                {t.title}
              </span>
            )}
          </div>
          {editing ? (
            <form
              className="topicRow"
              onSubmit={(e) => {
                e.preventDefault();
                const title = String(
                  new FormData(e.currentTarget).get("title"),
                ).trim();
                if (title) {
                  patch({ title });
                  setEditing(false);
                }
              }}
            >
              <input
                autoFocus
                name="title"
                className="field"
                defaultValue={q.title}
                aria-label="바꿀 질문"
                required
              />
              <Button type="submit" size="sm">
                저장
              </Button>
              <Button type="button" size="sm" onClick={() => setEditing(false)}>
                취소
              </Button>
            </form>
          ) : (
            <div className="topicRow">
              <h1 style={{ flex: 1 }}>{q.title}</h1>
              <Button
                size="icon"
                aria-label="질문 수정"
                onClick={() => setEditing(true)}
              >
                <PenLine />
              </Button>
            </div>
          )}
          {!!inherited.turns.length && (
            <details
              className="branchHistory"
              onToggle={(e) => setShowHistory(e.currentTarget.open)}
            >
              <summary>이어받은 대화 · 문답 {inherited.turns.length}개</summary>
              {showHistory && (
                <div className="branchTranscript">
                  <small>
                    여기까지 함께 공부했어요. 분리한 뒤의 대화는 각 질문에만
                    남아요.
                  </small>
                  {inherited.turns.map((x) => (
                    <section key={x.id}>
                      <div className="topicMine">{x.question}</div>
                      <Markdown body={x.answer || ""} source={openSource} />
                    </section>
                  ))}
                </div>
              )}
            </details>
          )}
          {inherited.missing && (
            <small role="alert">
              분리한 문답을 찾지 못해 이전 대화를 보내지 않아요.
            </small>
          )}
        </div>
        <div className="topicConversation" ref={bottom}>
          {q.from && (
            <div className="topicQuote">
              <small>
                {q.branch?.kind === "asked"
                  ? "내 말에서 찾은 질문 · 원문"
                  : q.branch?.kind === "suggested"
                    ? "AI 추천 질문 · 출발한 대화"
                    : "갈라진 대목"}
              </small>
              <p>{q.from}</p>
            </div>
          )}
          {parent?.note && (
            <details>
              <summary>앞에서 남긴 내 설명</summary>
              <p className="topicText">{parent.note}</p>
              <Button
                size="sm"
                disabled={
                  job.busy || message.length + parent.note.length + 2 > 3400
                }
                onClick={() =>
                  patch({
                    message: [message, parent.note]
                      .filter(Boolean)
                      .join("\n\n"),
                  })
                }
              >
                질문에 덧붙이기
              </Button>
            </details>
          )}
          {source && (
            <div className="topicBlock">
              <div className="topicRow">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => open(source.id, q.sourceTurn)}
                >
                  <FileText />
                  기존 원고 열기
                </Button>
                {!!kept.length && (
                  <Button size="sm" onClick={() => setShowSource(!showSource)}>
                    기존 대화 {kept.length}개 {showSource ? "접기" : "보기"}
                  </Button>
                )}
              </div>
              {showSource &&
                kept.map((x) => (
                  <div className="topicQuote" key={x.id}>
                    <strong>{x.question}</strong>
                    <Markdown
                      body={x.answer || x.error || ""}
                      source={openSource}
                    />
                  </div>
                ))}
            </div>
          )}
          {!latest && !job.busy && !job.error && (
            <div className="topicBlock topicWaiting">
              <div className="topicKicker">
                <MessageSquareText />
                아직 보내지 않은 질문이에요
              </div>
              <p>아래 질문을 그대로 보내거나 궁금한 점을 덧붙이세요.</p>
              <div className="actions">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!message.trim() || message.length > 3300}
                  onClick={() =>
                    send(
                      message.trim() +
                        "\n작은 비교 사례 하나와 확인할 근거를 알려 줘.",
                    )
                  }
                >
                  비교 사례로 시작
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!message.trim() || message.length > 3300}
                  onClick={() =>
                    send(
                      message.trim() +
                        "\n내가 먼저 설명해 볼 수 있게 짧은 질문 하나만 해 줘.",
                    )
                  }
                >
                  내가 먼저 설명하기
                </Button>
                {!noting && (
                  <Button size="sm" onClick={writeNote}>
                    <Bookmark />내 말로 정리하기
                  </Button>
                )}
              </div>
            </div>
          )}
          {q.chat?.map((x) => (
            <div className="topicTurn" key={x.id}>
              <div className="topicMine">{x.question}</div>
              <div className="topicKicker">
                <MessageSquareText />
                Advisor
              </div>
              <Markdown body={x.answer || ""} source={openSource} />
              <div className="actions studyTools">
                <Button
                  size="sm"
                  aria-label="여기서 질문 나누기"
                  aria-expanded={origin?.id === x.id}
                  onClick={(event) => {
                    const selection = window.getSelection();
                    const turn = event.currentTarget.closest(".topicTurn");
                    const part =
                      selection &&
                      turn?.contains(selection.anchorNode) &&
                      turn.contains(selection.focusNode)
                        ? selection.toString().trim().slice(0, 500)
                        : "";
                    setOrigin({
                      id: x.id,
                      from: part || x.question.slice(0, 500),
                    });
                    if (origin?.id !== x.id) {
                      setNext("");
                      setPicked([]);
                    }
                    requestAnimationFrame(() =>
                      branchInput.current?.closest("form")?.focus(),
                    );
                  }}
                >
                  <GitBranch />
                  여기서 질문 나누기
                  {!!x.asked?.length && (
                    <span className="branchCount">
                      내 질문 {x.asked.length}
                    </span>
                  )}
                </Button>
                {x.question !== q.title && !q.note.includes(x.question) && (
                  <Button
                    size="sm"
                    onClick={() => {
                      patch({
                        note: [q.note, x.question].filter(Boolean).join("\n\n"),
                      });
                      writeNote();
                    }}
                  >
                    내 발언을 기록에 담기
                  </Button>
                )}
                {x === latest && !noting && (
                  <Button size="sm" onClick={writeNote}>
                    <Bookmark />내 말로 정리하기
                  </Button>
                )}
              </div>
            </div>
          ))}
          {job.busy && (
            <div className="topicTurn">
              <div className="topicMine">{message}</div>
              <div className="topicKicker">
                <MessageSquareText />
                Advisor
              </div>
              {job.stream?.text ? (
                <Markdown
                  body={streamStudyBody(job.stream.text)}
                  source={openSource}
                />
              ) : (
                <div className="studyThinking">답변을 준비하고 있어요…</div>
              )}
            </div>
          )}
          {!job.busy &&
            !job.error &&
            !message.trim() &&
            !!latest?.followUps?.length && (
              <div className="topicBlock studyFollow">
                <small>AI 추천 질문 · 이 대화에서 이어 묻기</small>
                {latest.followUps.map((text) => (
                  <button key={text} onClick={() => send(text)}>
                    {text}
                    <ArrowRight />
                  </button>
                ))}
              </div>
            )}
          {ready && !job.busy && !showAside && (
            <Button
              size="sm"
              className="studyNext"
              onClick={() => nav("plan", linked[0]?.id)}
            >
              <StudyHistoryIcon />
              {linked.length ? "연결된 글 후보 보기" : "글로 엮어 보기"}
              <ArrowRight />
            </Button>
          )}
          {error && <p className="red">{error}</p>}
        </div>
        <div className="topicCompose">
          <TaskState job={job} />
          {!!notes.length && !job.busy && (
            <BringNote
              notes={notes}
              message={message}
              note={q.note}
              apply={(field, value) => {
                patch({ [field]: value });
                if (field === "note") setNoting(true);
                requestAnimationFrame(() => {
                  const el =
                    field === "note" ? noteInput.current : composer.current;
                  el?.focus();
                  el?.setSelectionRange(value.length, value.length);
                  if (el) el.scrollTop = el.scrollHeight;
                });
              }}
            />
          )}
          <textarea
            ref={composer}
            className="field"
            aria-label="주제 질문 입력"
            placeholder={
              job.busy
                ? "답변을 기다리고 있어요…"
                : latest
                  ? "이어서 질문하기 · Shift + Enter로 줄바꿈"
                  : "질문을 입력하세요"
            }
            rows={2}
            maxLength={3400}
            value={job.busy ? "" : message}
            readOnly={job.busy}
            onChange={(e) => patch({ message: e.target.value })}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing &&
                e.keyCode !== 229
              ) {
                e.preventDefault();
                send();
              }
            }}
          />
          <div className="topicRow">
            <small>
              {inherited.turns.length
                ? "전송 시 주제와 질문 경로, 이어받은 문답과 이 질문의 대화를 Codex에 보내요."
                : "전송 시 주제와 질문 경로, 이 대화의 최근 문답을 Codex에 보내요."}
            </small>
            <Button
              size="sm"
              variant="primary"
              disabled={job.busy || !message.trim()}
              onClick={() => send()}
            >
              <Send />
              {job.error ? "다시 질문하기" : "질문하기"}
            </Button>
          </div>
        </div>
      </div>
      {showAside && (
        <aside className="topicPaper topicAside">
          {returnTo && (
            <div className="topicBlock topicQuote">
              <small>쓰던 원고 · {articleName(returnTo, drafts)}</small>
              {!returnTo.refs.includes(q.id) && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    change((a) =>
                      patchArticle(a, returnTo.id, {
                        refs: [...returnTo.refs, q.id],
                      }),
                    )
                  }
                >
                  이 기록도 원고 옆에 두기
                </Button>
              )}
              <Button size="sm" onClick={() => nav("write", returnTo.id)}>
                <ArrowLeft />
                원고로 돌아가기
              </Button>
            </div>
          )}
          {from !== undefined && (
            <form
              className="topicBlock branchPicker"
              tabIndex={-1}
              onSubmit={(e) => {
                e.preventDefault();
                branch(false);
              }}
            >
              <div className="topicRow">
                <h2>
                  <GitBranch />
                  따로 공부할 질문
                </h2>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setOrigin(undefined)}
                >
                  접기
                </Button>
              </div>
              <small>
                선택한 질문은 이 답변까지의 대화를 이어받아요. 이후에는 각
                질문에서 따로 공부해요.
              </small>
              <section
                className="questionGroup"
                aria-label="내 말에서 찾은 질문"
              >
                <h3>
                  <MessageSquareText />내 말에서 찾은 질문
                </h3>
                {options.asked.map((row) => option(row.text, row.quote))}
                {turn && turn.asked === undefined && (
                  <>
                    <small className="topicQuote">{from}</small>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={extraction.busy || !!picked.length}
                      onClick={extractTurn}
                    >
                      이 대화에서 내 질문 찾기
                    </Button>
                    <small>
                      이 발언과 앞 문답 일부, 주제 이름을 Codex에 한 번 보내요.
                    </small>
                    <TaskState job={extraction} />
                  </>
                )}
                {turn?.asked && !options.asked.length && (
                  <small>
                    {turn.asked.length
                      ? "찾은 질문을 모두 나눴어요."
                      : "이번 발언에서 따로 나눌 질문을 찾지 못했어요."}
                  </small>
                )}
              </section>
              {!!options.original.length && (
                <section className="questionGroup" aria-label="입력한 원문">
                  <h3>입력한 원문</h3>
                  {options.original.map((text) => option(text))}
                </section>
              )}
              {!!options.suggested.length && (
                <section
                  className="questionGroup suggestedQuestions"
                  aria-label="AI 추천 질문"
                >
                  <h3>
                    <Sparkles />
                    AI 추천 질문
                  </h3>
                  {options.suggested.map((text) => option(text))}
                </section>
              )}
              <input
                ref={branchInput}
                className="field"
                aria-label="파생 질문"
                maxLength={500}
                placeholder="직접 질문 추가"
                value={next}
                onChange={(e) => setNext(e.target.value)}
              />
              {duplicate && (
                <small role="alert">이미 아래에 있는 질문이에요.</small>
              )}
              <Button
                type="submit"
                variant="outline"
                disabled={duplicate || !selected.length}
              >
                <Plus />
                {selected.length || ""}
                {selected.length ? "개 " : ""}질문으로 나누기
              </Button>
              {selected.length === 1 && !duplicate && (
                <>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => branch(true)}
                  >
                    <Send />
                    나눠서 바로 묻기
                  </Button>
                  <small>
                    바로 묻기를 누르면 주제와 질문 경로, 이 답변까지의 문답과 새
                    질문을 Codex에 보내요.
                  </small>
                </>
              )}
              {!!child.length && <small>이어진 질문 · {child.length}개</small>}
              {child.map((x) => (
                <button
                  type="button"
                  className="topicJump"
                  key={x.id}
                  onClick={() => move(x.id)}
                >
                  {x.title}
                  <ArrowRight />
                </button>
              ))}
            </form>
          )}
          {noting && (
            <div className="topicBlock">
              <div className="topicRow">
                <h2>
                  <Bookmark />내 학습 기록
                </h2>
                <Button size="sm" onClick={() => setNoting(false)}>
                  접기
                </Button>
              </div>
              <textarea
                ref={noteInput}
                aria-label="내 말로 남기기"
                className="field"
                rows={6}
                placeholder="동료에게 설명한다면 어떻게 말할까요? 이해한 내용이나 아직 헷갈리는 점을 적어 보세요."
                value={q.note}
                onChange={(e) => patch({ note: e.target.value })}
              />
              <small>
                비공개 · 자동 저장돼요. 직접 고른 문장만 원고에 들어가요.
              </small>
              {q.note.trim() && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={job.busy || (!!latest && !!message.trim())}
                  onClick={() =>
                    patch({
                      message:
                        "내 설명을 공개 근거와 대조해 맞는 조건과 빠진 점을 짚어 줘.\n" +
                        q.note.slice(0, 3200),
                    })
                  }
                >
                  근거 확인 질문 준비
                </Button>
              )}
            </div>
          )}
          {parent && (
            <Button onClick={() => move(parent.id)}>
              <ArrowLeft />
              이전 질문으로
            </Button>
          )}
          {(ready || !!linked.length) && (
            <div className="topicBlock topicRule">
              {linked.map((p) => (
                <button
                  className="topicJump"
                  key={p.id}
                  onClick={() => nav("plan", p.id)}
                >
                  <FileText />
                  {articleName(p, drafts)}
                </button>
              ))}
              {!linked.length && (
                <small>
                  남긴 설명을 모아 독자가 궁금해할 질문을 한 편의 글로 묶어
                  보세요.
                </small>
              )}
              <Button
                variant="primary"
                onClick={() => nav("plan", linked[0]?.id)}
              >
                글로 엮어 보기
                <ArrowRight />
              </Button>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}

function Planning({ ctx, p }: { ctx: TopicContext; p?: Article }) {
  const { t, change, nav, drafts, journal, task } = ctx;
  const [adding, setAdding] = useState(!p);
  const [name, setName] = useState("");
  const [existing, setExisting] = useState("");
  const job = task(t.id),
    suggest = suggestPrompt(t);
  const draft = p && readyDraft(p, drafts);
  const active = t.questions.find((q) => q.id === t.focus);
  const list = t.questions.filter((q) => p?.refs.includes(q.id));
  function accept(plan: Article) {
    change((a) => ({
      ...a,
      plans: [...a.plans, plan],
      plan: plan.id,
      suggestions: a.suggestions?.filter((x) => x.id !== plan.id),
    }));
    setAdding(false);
    setName("");
  }
  return (
    <div className="topicGrid">
      <div className="topicPaper topicPlan">
        <div className="topicRow">
          <div className="topicKicker">
            <StudyHistoryIcon />글 후보 · {t.plans.length}편
          </div>
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus />새 글 후보
          </Button>
        </div>
        {adding && (
          <form
            className="topicBlock topicQuote"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) accept(article(name, [t.focus]));
            }}
          >
            <h2>독자가 풀고 싶은 질문</h2>
            <input
              className="field"
              aria-label="글 후보 제목"
              placeholder={active?.title || "제목 또는 질문"}
              maxLength={280}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <div className="actions">
              <Button variant="primary" size="sm" disabled={!name.trim()}>
                후보 추가
              </Button>
              {active && (
                <Button
                  size="sm"
                  type="button"
                  onClick={() => accept(article(active.title, [active.id]))}
                >
                  현재 질문으로 시작
                </Button>
              )}
              {p && (
                <Button
                  size="sm"
                  type="button"
                  onClick={() => setAdding(false)}
                >
                  취소
                </Button>
              )}
            </div>
            <small>
              글 후보를 만들고 기록을 묶어도 원고 파일은 생기지 않아요.
            </small>
          </form>
        )}
        {!!t.plans.length && (
          <select
            className="field"
            aria-label="글 후보 선택"
            value={p?.id}
            onChange={(e) => {
              setAdding(false);
              nav("plan", e.target.value);
            }}
          >
            {t.plans.map((x) => (
              <option key={x.id} value={x.id}>
                {articleName(x, drafts)}
              </option>
            ))}
          </select>
        )}
        {p && (
          <>
            {p.draft ? (
              <h1>{articleName(p, drafts)}</h1>
            ) : (
              <input
                className="topicTitle field"
                aria-label="제목 수정"
                value={p.title}
                maxLength={280}
                onChange={(e) =>
                  change((a) =>
                    patchArticle(a, p.id, { title: e.target.value }),
                  )
                }
              />
            )}
            <p>
              원고 옆에 둘 기록을 골라요. 같은 기록을 여러 글에 쓸 수 있어요.
            </p>
          </>
        )}
        <div>
          {t.questions.map((q) => {
            const others = t.plans.filter(
              (x) => x.id !== p?.id && x.refs.includes(q.id),
            );
            return (
              <label key={q.id} className="topicCheck">
                {p && (
                  <input
                    type="checkbox"
                    checked={p.refs.includes(q.id)}
                    onChange={() =>
                      change((a) =>
                        patchArticle(a, p.id, {
                          refs: toggleRef(p.refs, q.id),
                        }),
                      )
                    }
                  />
                )}
                <span>
                  <strong>{q.title}</strong>
                  {q.note && <span className="topicText">{q.note}</span>}
                  {others.length > 0 && (
                    <small>
                      함께 참고 ·{" "}
                      {others.map((x) => articleName(x, drafts)).join(" / ")}
                    </small>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      </div>
      <aside className="topicPaper topicAside">
        {p && (
          <div className="topicBlock">
            <h2>
              <FileText />
              고른 기록 {list.length}개
            </h2>
            {list.map((q) => (
              <button
                className="topicJump"
                key={q.id}
                onClick={() => {
                  change((a) => ({ ...a, focus: q.id }));
                  nav("study");
                }}
              >
                {q.title}
                <ArrowRight />
              </button>
            ))}
            {p.draft && !draft ? (
              <p>연결했던 원고가 없어요. 휴지통을 확인하세요.</p>
            ) : (
              <Button
                variant="primary"
                disabled={!draft && (!p.title.trim() || !list.length)}
                onClick={() => nav("write", p.id)}
              >
                {draft ? "원고에서 이어 쓰기" : "이 묶음으로 원고 시작"}
                <ArrowRight />
              </Button>
            )}
          </div>
        )}
        <div className="topicBlock topicRule">
          <h2>
            <MessageSquareText />
            Advisor의 구성 제안
          </h2>
          <small>
            요청하면 앞쪽 질문 {suggest.count}개와 메모 일부를 Codex에 보내요.
            본문은 보내지 않아요.
          </small>
          <Button
            variant="outline"
            disabled={job.busy}
            onClick={() =>
              void job.run(suggest.text, [], (a, reply) => ({
                ...a,
                suggestions: parseSuggestions(
                  reply,
                  t.questions.slice(0, suggest.count),
                ),
              }))
            }
          >
            겹치는 질문 묶어 보기
          </Button>
          <TaskState job={job} />
          {t.suggestions?.map((x) => (
            <div className="topicBlock topicQuote" key={x.id}>
              <strong>{x.title}</strong>
              {x.refs.map((i) => (
                <small key={i}>
                  {t.questions.find((q) => q.id === i)?.title}
                </small>
              ))}
              <Button size="sm" variant="outline" onClick={() => accept(x)}>
                글 후보에 추가
              </Button>
            </div>
          ))}
        </div>
        <div className="topicBlock topicRule">
          <h2>기존 원고 연결</h2>
          <select
            className="field"
            aria-label="주제에 연결할 원고"
            value={existing}
            onChange={(e) => setExisting(e.target.value)}
          >
            <option value="">원고 선택</option>
            {drafts
              .filter((d) => !t.plans.some((x) => x.draft === d.id))
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {draftName(d, journal.studies?.[d.id])}
                </option>
              ))}
          </select>
          <Button
            variant="outline"
            disabled={!existing}
            onClick={() => {
              const d = drafts.find((x) => x.id === existing);
              if (d) {
                change((a) => linkDraft(a, d, journal));
                setExisting("");
                setAdding(false);
              }
            }}
          >
            <Link2 />
            원본 그대로 연결
          </Button>
        </div>
      </aside>
    </div>
  );
}

function Reader({ ctx, first }: { ctx: TopicContext; first: Article }) {
  const { t, nav, drafts } = ctx;
  const [trail, setTrail] = useState<string[]>([first.id]);
  const scroll = useRef<HTMLDivElement>(null),
    positions = useRef<number[]>([]);
  const p = t.plans.find((p) => p.id === trail.at(-1)) || first;
  const d = readyDraft(p, drafts);
  const previous = t.plans.find((p) => p.id === trail.at(-2));
  const body = d?.body || "";
  const follow = (id: string) => {
    positions.current.push(scroll.current?.scrollTop || 0);
    setTrail([...trail, id]);
    if (scroll.current) scroll.current.scrollTop = 0;
  };
  const back = () => {
    const top = positions.current.pop() ?? 0;
    setTrail(trail.slice(0, -1));
    requestAnimationFrame(() => {
      if (scroll.current) scroll.current.scrollTop = top;
    });
  };
  const targets = p.links
    .flatMap((l) => {
      const target = t.plans.find((v) => v.id === l.target);
      if (!target || !readyDraft(target, drafts)?.body.trim()) return [];
      const index = locateLink(body, l);
      const end =
        l.passage && index >= 0
          ? body.indexOf("\n\n", index + l.passage.length)
          : body.length;
      return [{ target, end: end < 0 ? body.length : end }];
    })
    .sort((a, b) => a.end - b.end);
  let start = 0;
  return (
    <div className="topicPaper topicReader">
      <div className="topicRow topicReaderBar">
        <Button
          size="sm"
          onClick={() => (previous ? back() : nav(d ? "write" : "plan", p.id))}
        >
          <ArrowLeft />
          {previous ? "읽던 대목으로" : "원고로 돌아가기"}
        </Button>
        <small>독자 미리보기 · 비공개</small>
      </div>
      <div className="topicReading" ref={scroll}>
        <div>
          <div className="topicKicker">Q07K.dev / Blog</div>
          <h1>{d?.blog?.publicTitle || articleName(p, drafts)}</h1>
          {!body.trim() && (
            <p>아직 읽을 본문이 없어요. 글로 엮기에서 원고를 시작하세요.</p>
          )}
          {targets.map(({ target, end }) => {
            const part = body.slice(start, end);
            start = end;
            return (
              <div key={target.id}>
                {part && <Markdown id={d?.id} body={part} />}
                <button className="topicJump" onClick={() => follow(target.id)}>
                  <BookOpen />더 읽기 · {articleName(target, drafts)}
                  <ArrowRight />
                </button>
              </div>
            );
          })}
          <Markdown id={d?.id} body={body.slice(start)} />
          {previous && (
            <Button variant="outline" onClick={back}>
              <ArrowLeft />
              {articleName(previous, drafts)}에서 읽던 대목으로
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
