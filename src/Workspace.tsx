import { isPeerThread, revisitTitle, revisitTurns, threadTurns } from "./study";
import { useImperativeHandle, useRef, useState, type Ref } from "react";
import type { TimelinePosition } from "./studyTimeline";
import {
  ArrowRight,
  GitBranch,
  FileText,
  Plus,
  BookOpenCheck,
  Check,
  ChevronRight,
  MessageSquareText,
} from "./icons";
import { Button, Head, Hint } from "./ui";
import { day, when, type Draft, type Journal } from "./model";
import { growth, openBranches } from "./learning";
import { claimText } from "./reflection";
import { LearningTimeline } from "./LearningTimeline";

function excerpt(text: string) {
  return text
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .split("\n")
    .filter((s) => !/^\s*\|/.test(s))
    .join(" ")
    .trim()
    .slice(0, 180);
}
type Props = {
  drafts: Draft[];
  journal: Journal;
  edit: (id: string, inquiry?: string) => void;
};
export type HomePosition = {
  section: "최근 노트" | "다시 볼 질문" | "학습 타임라인";
  timeline?: TimelinePosition;
};

export function Home({
  drafts,
  journal,
  edit,
  create,
  talk,
  show,
  initialPosition,
  positionRef,
}: {
  initialPosition?: HomePosition;
  positionRef?: Ref<() => HomePosition>;
  create: () => void;
  talk?: () => void;
  show: (v: "notes" | "growth" | "drafts", filter?: string) => void;
} & Props) {
  const last = drafts.find((d) => d.id === journal.lastDraft) ?? drafts[0];
  const study = last && journal.studies?.[last.id];
  const resume =
    study?.finishedAt || study?.resume?.question ? study?.resume : undefined;
  const anchor = resume?.turn && study?.chat?.find((t) => t.id === resume.turn);
  const check = anchor && claimText(anchor) ? anchor : undefined;
  const branches = openBranches(drafts, journal);
  const saved = drafts.flatMap((draft) =>
    revisitTurns(journal.studies?.[draft.id]).map((turn) => ({
      draft,
      id: turn.id,
      inquiry: turn.id,
      title: revisitTitle(turn),
      reason:
        [
          draft.title,
          turn.reviewVersion && "v" + turn.reviewVersion,
          turn.citations?.[0]?.text,
        ]
          .filter(Boolean)
          .join(" · ") || "Advisor",
    })),
  );
  const remaining = drafts.flatMap((d) =>
    (journal.studies?.[d.id]?.questions ?? [])
      .filter((q) => !q.answeredAt)
      .map((q) => ({ draft: d, q })),
  );
  const followUps = drafts.flatMap((draft) => {
    const next = journal.studies?.[draft.id]?.resume;
    if (!next?.question || next === resume) return [];
    return [
      {
        draft,
        id: "resume-" + draft.id,
        inquiry: next.turn,
        title: next.question,
        reason: draft.title || "이어갈 질문",
      },
    ];
  });
  const questions = [
    ...followUps,
    ...saved,
    ...branches.map(({ draft, origin }) => ({
      draft,
      id: draft.id,
      inquiry: undefined,
      title: origin.question,
      reason: origin.reason,
    })),
    ...remaining.map(({ draft, q }) => ({
      draft,
      id: q.id,
      inquiry: q.id,
      title: q.text,
      reason: q.reason || draft.title,
    })),
  ];
  function questionRow(x: (typeof questions)[number]) {
    return (
      <button
        key={x.draft.id + ":" + x.id}
        className="hubRow hubQuestion"
        title={x.title}
        onClick={() => edit(x.draft.id, x.inquiry)}
      >
        <GitBranch />
        <span>
          <b>{x.title}</b>
          <small>{x.reason}</small>
        </span>
      </button>
    );
  }
  const preview =
    check?.reflection?.text ||
    claimText(check) ||
    study?.origin?.reason ||
    study?.readerQuestion ||
    study?.goal ||
    excerpt(study?.position?.excerpt ?? "") ||
    excerpt(last?.body ?? "") ||
    (study && threadTurns(study).at(-1)?.question);
  const [section, setSection] = useState<HomePosition["section"]>(
    initialPosition?.section ?? "최근 노트",
  );
  const timeline = useRef<() => TimelinePosition>(null);
  const savedTimeline = useRef(initialPosition?.timeline);
  useImperativeHandle(
    positionRef,
    () => () => ({
      section,
      timeline: timeline.current?.() ?? savedTimeline.current,
    }),
    [section],
  );

  const title =
    resume?.question ||
    last?.title ||
    study?.origin?.question ||
    study?.goal ||
    study?.chat?.find((t) => isPeerThread(t.thread))?.question.slice(0, 48);
  const action = check
    ? "근거와 설명 이어보기"
    : anchor || isPeerThread(study?.activeThread)
      ? "대화 이어가기"
      : "이어서 쓰기";
  return (
    <section className="hub home" aria-label="학습 작업실">
      <div className="continue">
        <div className="resumeLabel">
          <BookOpenCheck />
          {last ? "최근 원고" : "학습 작업실"}
          {last && (
            <span>{when(resume?.time ?? study?.workedAt ?? last.time)}</span>
          )}
        </div>
        <h1>{last ? title || "제목 없는 글" : "첫 노트를 시작해 보세요"}</h1>
        {preview && preview !== title && (
          <p>
            {check &&
              (check.reflection?.text ? "다시 쓴 설명 · " : "처음 한 말 · ")}
            {preview.replace(/\*\*([^*]+)\*\*/g, "$1")}
          </p>
        )}
        <div className="actions">
          {last && (
            <Button
              variant="primary"
              onClick={() => edit(last.id, resume?.turn)}
            >
              {action}
              <ArrowRight />
            </Button>
          )}
          <Button variant={last ? "ghost" : "primary"} onClick={create}>
            <Plus />새 노트
          </Button>
          {talk && (
            <Button onClick={talk}>
              <MessageSquareText />
              동료와 대화
            </Button>
          )}
          {!last && <Button onClick={() => show("notes")}>학습 키워드</Button>}
        </div>
      </div>
      {last && (
        <>
          <div className="homeViews" role="group" aria-label="학습 기록 선택">
            {(["최근 노트", "다시 볼 질문", "학습 타임라인"] as const).map(
              (name) => (
                <button
                  key={name}
                  aria-pressed={section === name}
                  onClick={() => {
                    if (timeline.current)
                      savedTimeline.current = timeline.current();
                    setSection(name);
                  }}
                >
                  {name}
                  {name === "다시 볼 질문" && questions.length > 0 && (
                    <span>{questions.length}</span>
                  )}
                </button>
              ),
            )}
          </div>
          {section === "최근 노트" && (
            <div className="homeList">
              {drafts.slice(0, 5).map((d) => {
                const s = journal.studies?.[d.id];
                const label =
                  d.title ||
                  s?.origin?.question ||
                  excerpt(d.body) ||
                  s?.goal ||
                  s?.chat?.find((t) => !t.peerIntro)?.question ||
                  "제목 없는 글";
                return (
                  <button
                    className="hubRow"
                    key={d.id}
                    onClick={() => edit(d.id)}
                    title={
                      label +
                      (d.blog?.published ? " · 발행 기록 있음" : " · 작성 중")
                    }
                  >
                    <FileText />
                    <span>{label}</span>
                    <small>{when(d.time)}</small>
                    <ChevronRight />
                  </button>
                );
              })}
              {drafts.length > 5 && (
                <Button onClick={() => show("drafts")}>
                  내 원고 전체 보기
                  <ChevronRight />
                </Button>
              )}
            </div>
          )}
          {section === "다시 볼 질문" && (
            <div className="homeList">
              {questions.length ? (
                questions.map(questionRow)
              ) : (
                <p>다시 볼 질문이 없습니다.</p>
              )}
            </div>
          )}
          {section === "학습 타임라인" && (
            <LearningTimeline
              positionRef={timeline}
              initialPosition={savedTimeline.current}
              drafts={drafts}
              journal={journal}
              edit={edit}
              seeAll={(id) => show("growth", id)}
            />
          )}
        </>
      )}
    </section>
  );
}
function Days({ journal }: { journal: Journal }) {
  return (
    <div className="weeks" aria-label="최근 28일 학습 활동">
      {Array.from({ length: 28 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - 27 + i);
        const date = day(+d),
          events = journal.days[date];
        return (
          <i
            key={date}
            data-active={!!events}
            title={date + " · " + (events?.join(", ") || "기록 없음")}
          />
        );
      })}
    </div>
  );
}
export function Growth({
  drafts,
  journal,
  edit,
  versions,
  initialNote = "",
}: Props & { versions: (id: string) => void; initialNote?: string }) {
  const [id, setId] = useState(initialNote);
  const list = growth(drafts, journal).filter((m) => !id || id === m.draft.id);
  const recorded = drafts
    .flatMap((draft) => {
      const history = journal.studies?.[draft.id]?.versions;
      const last = history?.at(-1);
      return (!id || draft.id === id) && history && last
        ? [{ draft, last, count: history.length }]
        : [];
    })
    .sort((a, b) => b.last.time - a.last.time);
  const branches = drafts
    .filter((d) => !id || d.id === id)
    .filter((d) => journal.studies?.[d.id]?.origin);
  const returned = branches.filter(
    (d) => journal.studies![d.id].origin?.returned,
  );
  const old = journal.history.filter((h) => h.body);
  return (
    <section className="hub">
      <div className="hubHeading">
        <h1>나의 성장</h1>
        <select
          className="field"
          aria-label="노트 선택"
          value={id}
          onChange={(e) => setId(e.target.value)}
        >
          <option value="">전체 노트</option>
          {drafts.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title || "제목 없는 글"}
            </option>
          ))}
        </select>
      </div>
      <div className="growthCounts">
        {["내 설명", "판단 변화", "적용 결과", "본론에 연결"].map((k, i) => (
          <div key={k}>
            <small>{k}</small>
            <b>
              {i === 3
                ? returned.length + " / " + branches.length
                : list.filter((m) => m.kind === k).length}
            </b>
          </div>
        ))}
      </div>
      {list.length > 0 && <Weekly list={list} />}
      {!!recorded.length && <Head title="직접 쓴 노트 버전" />}
      {recorded.map(({ draft, last, count }) => (
        <button
          key={draft.id}
          className="hubRow"
          onClick={() => versions(draft.id)}
        >
          <BookOpenCheck />
          <span>
            {draft.title || "제목 없는 글"}
            <small>
              v{count} · {when(last.time)} ·{" "}
              {last.reason ||
                (count > 1 ? "바뀐 설명 비교하기" : "첫 버전 읽기")}
            </small>
          </span>
          <ArrowRight />
        </button>
      ))}
      <Head title="내 생각이 달라진 과정">
        {!list.length && (
          <Hint text="본문에서 문장을 선택하고 ‘성장 기록’을 누르면 이전 설명과 비교할 수 있습니다." />
        )}
      </Head>
      {list.map((m, i) => (
        <button
          className="timeline"
          key={i}
          onClick={() => edit(m.draft.id, m.turn)}
        >
          <small>
            {when(m.time)} · {m.draft.title || "제목 없는 글"}
          </small>
          {m.before && (
            <>
              <strong>처음 한 말</strong>
              <p>{m.before}</p>
            </>
          )}
          <strong>{m.before ? "다시 쓴 설명" : m.kind}</strong>
          <p>{m.text}</p>
        </button>
      ))}
      {returned.length > 0 && <Head title="다시 연결한 탐구" />}
      {returned.map((d) => (
        <button key={d.id} className="hubRow" onClick={() => edit(d.id)}>
          <Check />
          <span>
            {journal.studies![d.id].origin!.question}
            <small>{journal.studies![d.id].origin!.conclusion}</small>
          </span>
        </button>
      ))}
      {!id && (
        <>
          <Head title="최근 28일 활동" />
          <Days journal={journal} />

          {old.length > 0 && (
            <>
              <Head title="복습할 때 쓴 답" />
              {old.map((e) => (
                <div className="timeline" key={e.id}>
                  <small>{when(e.time)}</small>
                  <strong>{e.prompt.text}</strong>
                  <p>{e.body}</p>
                </div>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}
function Weekly({ list }: { list: ReturnType<typeof growth> }) {
  const kinds = ["내 설명", "판단 변화", "적용 결과"] as const;
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const end = new Date();
    end.setDate(end.getDate() - 7 * (7 - i));
    const start = new Date(end);
    start.setDate(end.getDate() - 6);
    const records = list.filter(
      (m) => day(m.time) >= day(+start) && day(m.time) <= day(+end),
    );
    return {
      label: day(+start).slice(5).replace("-", "."),
      count: records.length,
      series: kinds.map((k) => records.filter((m) => m.kind === k).length),
    };
  });
  const max = Math.max(1, ...weeks.map((w) => w.count));
  return (
    <>
      <Head title="최근 8주 동안 직접 남긴 기록" />
      <div className="weekGraph">
        {weeks.map((w) => (
          <div
            key={w.label}
            title={kinds
              .map((k, i) => k + " " + w.series[i] + "건")
              .join(" · ")}
          >
            <small>{w.count || ""}</small>
            {w.series.map((n, i) => (
              <i key={i} data-kind={i} style={{ height: (n * 86) / max }} />
            ))}
            <small>{w.label}</small>
          </div>
        ))}
      </div>
      <div className="legend">
        {kinds.map((k, i) => (
          <small key={k}>
            <i data-kind={i} />
            {k}
          </small>
        ))}
      </div>
    </>
  );
}
