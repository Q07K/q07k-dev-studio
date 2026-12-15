import { revisitTitle, revisitTurns, threadTurns } from "./study";
import { useState } from "react";
import {
  ArrowRight,
  GitBranch,
  ChartNoAxesCombined,
  Plus,
  BookOpenCheck,
  Check,
  ArrowUpRight,
} from "lucide-react";
import { Button, Head, Hint } from "./ui";
import { day, when, type Draft, type Journal } from "./model";
import { growth, openBranches } from "./learning";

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
export function Home({
  drafts,
  journal,
  edit,
  create,
  show,
}: {
  create: () => void;
  show: (v: "notes" | "growth" | "drafts") => void;
} & Props) {
  const last = drafts.find((d) => d.id === journal.lastDraft) ?? drafts[0];
  const study = last && journal.studies?.[last.id];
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
  const progress = growth(drafts, journal);
  const remaining = drafts.flatMap((d) =>
    (journal.studies?.[d.id]?.questions ?? [])
      .filter((q) => !q.answeredAt)
      .map((q) => ({ draft: d, q })),
  );
  const [all, setAll] = useState(false);
  const total = branches.length + remaining.length + saved.length;
  const others = drafts.filter((d) => d !== last);
  const preview =
    study?.origin?.reason ||
    study?.readerQuestion ||
    study?.goal ||
    excerpt(study?.position?.excerpt ?? "") ||
    excerpt(last?.body ?? "") ||
    (study && threadTurns(study).at(-1)?.question);
  return (
    <section className="hub">
      <div className="hubHeading">
        <h1>학습 작업실</h1>
        <Button variant="primary" onClick={create}>
          <Plus />새 노트
        </Button>
      </div>
      <div className="hubGrid">
        <div className="continue">
          <span className="eyebrow">
            <BookOpenCheck />
            {last ? "이어서 공부하기 · " + when(last.time) : "첫 노트"}
          </span>
          {last && (
            <h2>
              {last.title ||
                study?.origin?.question ||
                study?.goal ||
                "제목 없는 글"}
            </h2>
          )}
          {preview && <p>{preview}</p>}
          <div className="actions">
            <Button
              variant="primary"
              onClick={() => (last ? edit(last.id) : create())}
            >
              {last ? "이어서 쓰기" : "노트 열기"}
              <ArrowRight />
            </Button>
            <Button variant="outline" onClick={() => show("notes")}>
              학습 키워드
            </Button>
          </div>
        </div>
        <button className="homeGrowth" onClick={() => show("growth")}>
          <span>
            <ChartNoAxesCombined />
            성장 기록 <ArrowUpRight className="ml-auto" />
          </span>
          <strong>
            {Object.keys(journal.days).length}
            <small>일 활동</small>
          </strong>
          <Days journal={journal} />
          <small>직접 남긴 설명과 판단 · {progress.length}건</small>
        </button>
      </div>
      <div className="hubLists">
        <div>
          <Head title={"다시 볼 질문 · " + total}>
            {total > 4 && (
              <Button size="sm" onClick={() => setAll(!all)}>
                {all ? "접기" : "전체 보기"}
              </Button>
            )}
          </Head>
          {[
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
          ]
            .slice(0, all ? undefined : 4)
            .map((x) => (
              <button
                key={x.id}
                className="hubRow"
                onClick={() => edit(x.draft.id, x.inquiry)}
              >
                <GitBranch />
                <span>
                  {x.title}
                  <small>{x.reason}</small>
                </span>
              </button>
            ))}
          {!total && (
            <small className="text-[var(--quiet)]">
              저장한 질문 · 구절 메모 · 이어갈 탐구
            </small>
          )}
        </div>
        {others.length > 0 && (
          <div>
            <Head title="최근 노트" more={() => show("drafts")} />
            {others.slice(0, 4).map((d) => (
              <button className="hubRow" key={d.id} onClick={() => edit(d.id)}>
                <span>
                  {d.title ||
                    journal.studies?.[d.id]?.origin?.question ||
                    excerpt(d.body) ||
                    "제목 없는 글"}
                  <small>
                    {when(d.time)} ·{" "}
                    {d.blog?.published ? "발행 기록 있음" : "작성 중"}
                  </small>
                </span>
                <ArrowRight />
              </button>
            ))}
          </div>
        )}
      </div>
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
}: Props & { versions: (id: string) => void }) {
  const [id, setId] = useState("");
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
        <button className="timeline" key={i} onClick={() => edit(m.draft.id)}>
          <small>
            {when(m.time)} · {m.draft.title || "제목 없는 글"}
          </small>
          <strong>{m.kind}</strong>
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
