import {
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Ref,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  CornerDownRight,
  X,
} from "./icons";
import { Button, Head } from "./ui";
import { day, type Draft, type Journal } from "./model";
import { Markdown } from "./Markdown";
import {
  recordKey,
  type TimelinePosition,
  shiftDay,
  timelineData,
  timelineWeek,
  type RecordPoint,
  type Segment,
} from "./studyTimeline";
import "./timeline.css";

function shortDate(date: string) {
  return date.slice(5).replace("-", ".");
}

function defaultPoint(segment: Segment) {
  return (
    segment.points.find((p) => p.kind === "판단 변화") ??
    segment.points.find((p) => p.branch) ??
    segment.points[0]
  );
}

function barText(segment: Segment) {
  const p = defaultPoint(segment);
  if (p.branch || segment.marker || p.kind === "노트 활동") return p.kind;
  if (p.kind === "노트 버전") return "버전 저장";
  if (p.kind === "질문" || p.kind === "대화" || p.kind === "이어갈 질문")
    return p.heading;
  return p.kind;
}

function useToday() {
  const [today, setToday] = useState(() => day());
  useEffect(() => {
    const next = new Date();
    next.setHours(24, 0, 0, 0);
    const refresh = () => setToday(day());
    const timer = setTimeout(refresh, Math.max(1000, +next - Date.now()));
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [today]);
  return today;
}

type Props = {
  positionRef?: Ref<() => TimelinePosition>;
  initialPosition?: TimelinePosition;
  drafts: Draft[];
  journal: Journal;
  edit: (id: string, inquiry?: string) => void;
  seeAll: (id?: string) => void;
};

export function LearningTimeline({
  drafts,
  journal,
  edit,
  seeAll,
  positionRef,
  initialPosition,
}: Props) {
  const today = useToday();
  const data = useMemo(() => timelineData(drafts, journal), [drafts, journal]);
  const [endDate, setEnd] = useState(initialPosition?.end);
  const end = endDate && endDate < today ? endDate : today;
  const { days, rows, active } = useMemo(
    () => timelineWeek(data, end),
    [data, end],
  );
  const [pickedKey, setPicked] = useState(initialPosition?.selected);
  const picked = pickedKey
    ? data.records.find((p) => recordKey(p) === pickedKey)
    : undefined;
  const scroll = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLButtonElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const detailId = useId();
  const full = useRef<HTMLDialogElement>(null);
  const [reading, setReading] = useState(false);
  const segment =
    picked &&
    rows.flatMap((r) => r.segments).find((s) => s.points.includes(picked));
  const point = segment && picked;
  const index = point && segment ? segment.points.indexOf(point) : 0;
  const count = segment?.points.length ?? 0;
  const earliest = data.records.at(-1)?.date;
  const latest = data.records[0];
  const related =
    point &&
    data.records.find(
      (p) =>
        p.branch &&
        (point.branch
          ? p.branch === point.branch && !!p.returning !== !!point.returning
          : p.branch === point.note ||
            (!p.returning && data.parents.get(p.branch) === point.note)),
    );
  const parent = point?.branch && data.parents.get(point.branch);
  const title = point && data.titles.get(point.note);
  const linked =
    point?.branch ??
    (point && data.parents.has(point.note) ? point.note : related?.branch);
  const lines = point?.lines.filter(([, value]) => value?.trim()) ?? [];
  if (point?.kind === "파생 질문" && segment) {
    const result = segment.points.find((p) => p.kind === "내 설명");
    if (result) lines.splice(1, 0, ["내 설명", result.lines.at(-1)![1]]);
  }

  function choose(p: RecordPoint) {
    if (p.date < days[0] || p.date > end) setEnd(p.date);
    setPicked(recordKey(p));
  }

  function dismiss() {
    anchor.current?.focus({ preventScroll: true });
    setPicked(undefined);
  }

  const selection = point && recordKey(point);
  useImperativeHandle(
    positionRef,
    () => () => ({
      end,
      selected: selection,
      scrollTop: scroll.current?.scrollTop ?? 0,
    }),
    [end, selection],
  );
  const restore = useRef(initialPosition);
  useLayoutEffect(() => {
    const viewport = scroll.current;
    if (!viewport) return;
    const saved = restore.current;
    restore.current = undefined;
    if (saved && saved.end === end && saved.selected === selection) {
      viewport.scrollTop = saved.scrollTop;
      return;
    }
    const selected = anchor.current;
    if (!selected) return;
    const y = selected.offsetTop;
    if (y < viewport.scrollTop) viewport.scrollTop = y - 6;
    else if (
      y + selected.offsetHeight >
      viewport.scrollTop + viewport.clientHeight
    )
      viewport.scrollTop =
        y + selected.offsetHeight + 6 - viewport.clientHeight;
  }, [selection, end]);

  useLayoutEffect(() => {
    const card = detail.current;
    const button = anchor.current;
    const chart = scroll.current;
    if (!card || !button || !chart) return;
    // The native top layer escapes both the chart and the scrolling sheet.
    if (!card.matches(":popover-open")) card.showPopover();
    const position = () => {
      const rect = button.getBoundingClientRect();
      const bounds = chart.getBoundingClientRect();
      const margin = 12;
      const gap = 10;
      const center = rect.left + rect.width / 2;
      const left = Math.max(
        margin,
        Math.min(
          center - card.offsetWidth / 2,
          window.innerWidth - card.offsetWidth - margin,
        ),
      );
      const above = rect.top - margin - gap;
      const below = window.innerHeight - rect.bottom - margin - gap;
      // Prefer the outside edge of the chart, leaving nearby rows clickable.
      const preferAbove =
        rect.top + rect.height / 2 < bounds.top + bounds.height / 2;
      const onTop =
        (preferAbove ? above : below) >= card.offsetHeight
          ? preferAbove
          : above > below;
      card.dataset.side = onTop ? "above" : "below";
      card.style.setProperty(
        "--tip-x",
        Math.max(18, Math.min(card.offsetWidth - 18, center - left)) + "px",
      );
      card.style.left = left + "px";
      card.style.top =
        Math.max(
          margin,
          Math.min(
            onTop ? rect.top - gap - card.offsetHeight : rect.bottom + gap,
            window.innerHeight - card.offsetHeight - margin,
          ),
        ) + "px";
    };
    position();
    if (!card.contains(document.activeElement))
      card.focus({ preventScroll: true });
    const resize = new ResizeObserver(position);
    resize.observe(card);
    resize.observe(chart);
    const onScroll = () => {
      if (full.current?.open) return;
      const bounds = chart.getBoundingClientRect();
      const rect = button.getBoundingClientRect();
      const page = chart.closest("main")?.getBoundingClientRect();
      if (
        rect.bottom <= Math.max(bounds.top, page?.top ?? 0) ||
        rect.top >= Math.min(bounds.bottom, page?.bottom ?? window.innerHeight)
      ) {
        setPicked(undefined);
        return;
      }
      position();
    };
    function outside(e: Event) {
      const target = e.target;
      if (
        !(target instanceof Node) ||
        card?.contains(target) ||
        button?.contains(target) ||
        full.current?.open
      )
        return;
      setPicked(undefined);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && !full.current?.open) dismiss();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", position);
    document.addEventListener("scroll", onScroll, true);
    return () => {
      resize.disconnect();
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", position);
      document.removeEventListener("scroll", onScroll, true);
    };
  }, [selection, end]);

  function jump(date: string) {
    setEnd(date < today ? date : undefined);
    setPicked(undefined);
    if (scroll.current) scroll.current.scrollTop = 0;
  }
  const connections = rows.flatMap((row, child) => {
    if (!row.parent) return [];
    const parentIndex = rows.findIndex((r) => r.id === row.parent);
    if (parentIndex < 0 || parentIndex >= child) return [];
    return [false, true].map((returning) => {
      const from = returning ? child : parentIndex,
        to = returning ? parentIndex : child;
      const event = rows[to].segments
        .flatMap((s) => s.points)
        .find((p) => p.branch === row.id && !!p.returning === returning);
      if (!event) return null;
      const col = days.indexOf(event.date);
      const prev = rows[from].segments.filter((s) => s.first <= col).at(-1);
      const x1 = prev ? Math.min(prev.last, col) + 0.5 : col + 0.5;
      const x2 = col + 0.5;
      const mid = (x1 + x2) / 2;
      const h = 46 * (child - parentIndex);
      const y1 = returning ? h : 0,
        y2 = h - y1;
      const m = mid * 100;
      const bend = returning ? -18 : 18;
      const path = `M${x1 * 100} ${y1} H${m - 18} Q${m} ${y1} ${m} ${y1 + bend} V${y2 - bend} Q${m} ${y2} ${m + 18} ${y2} H${x2 * 100}`;
      return (
        <div
          className="ltLink"
          data-active={linked === row.id}
          key={row.id + returning}
          style={{
            gridColumn: "2/-1",
            gridRow: `${parentIndex + 1}/${child + 2}`,
          }}
        >
          <svg
            viewBox={`0 0 700 ${h}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d={path} />
          </svg>
          <button
            type="button"
            data-return={returning}
            aria-label={
              (returning ? "본론에 연결한 내용" : "탐구가 갈라진 이유") +
              " · " +
              data.titles.get(row.id)
            }
            style={{
              left: `calc(${(mid / 7) * 100}% + ${x1 === x2 ? (returning ? 12 : -12) : 0}px)`,
              top: "calc(100% - 23px)",
            }}
            title={returning ? "본론에 연결한 내용" : "탐구가 갈라진 이유"}
            aria-haspopup="dialog"
            onClick={() => choose(event)}
          >
            <CornerDownRight />
          </button>
        </div>
      );
    });
  });

  return (
    <section className="learnTimeline" aria-label="학습 타임라인">
      <Head title="학습 타임라인">
        <div className="ltPeriod">
          <Button
            size="icon"
            aria-label="이전 7일"
            disabled={!earliest || earliest >= days[0]}
            onClick={() => jump(shiftDay(end, -7))}
          >
            <ArrowLeft />
          </Button>
          <span title={days[0] + " – " + end}>
            {shortDate(days[0])} – {shortDate(end)}
          </span>
          <Button
            size="icon"
            aria-label="다음 7일"
            disabled={end === today}
            onClick={() => jump(shiftDay(end, 7))}
          >
            <ArrowRight />
          </Button>
          <Button size="sm" variant="outline" onClick={() => jump(today)}>
            오늘
          </Button>
        </div>
        <Button size="sm" onClick={() => seeAll(point?.note)}>
          전체 보기
          <ChevronRight />
        </Button>
      </Head>
      <div className="ltDates">
        <small>주제 / 탐구</small>
        {days.map((date) => (
          <small
            key={date}
            aria-current={date === today ? "date" : undefined}
            title={date + (active.has(date) ? "" : " · 기록 없음")}
          >
            <span>
              {date === today && <em>오늘 </em>}
              {Number(date.slice(-2))}
              {date !== today && (
                <em>
                  {" "}
                  {"일월화수목금토"[new Date(date + "T12:00:00").getDay()]}
                </em>
              )}
            </span>
          </small>
        ))}
      </div>
      <div
        ref={scroll}
        className="ltChart"
        role="group"
        aria-label="주제별 학습 기록"
      >
        <div
          className="ltGrid"
          style={{
            gridTemplateRows: `repeat(${Math.max(4, rows.length)}, 46px)`,
          }}
        >
          {days.map((date, i) => (
            <i
              key={date}
              className="ltColumn"
              aria-hidden="true"
              data-empty={!active.has(date)}
              data-today={date === today}
              style={{ gridColumn: i + 2 }}
            />
          ))}
          {connections}
          {rows.map(({ id, parent, segments }, r) => (
            <div className="ltLane" key={id} style={{ gridRow: r + 1 }}>
              <div
                className="ltName"
                title={data.titles.get(id)}
                data-child={!!parent}
              >
                {parent && <CornerDownRight />}
                <span>{data.titles.get(id)}</span>
              </div>
              {segments.map((s) => {
                const p = defaultPoint(s),
                  text = barText(s);
                const label = `${data.titles.get(id)} · ${shortDate(days[s.first])}${s.first === s.last ? "" : " – " + shortDate(days[s.last])} · ${text}`;
                return (
                  <button
                    key={days[s.first]}
                    ref={segment === s ? anchor : undefined}
                    className={s.marker ? "ltMark" : "ltBar"}
                    type="button"
                    data-linked={
                      !!parent ||
                      s.points.some((p) => p.branch) ||
                      id === (linked && data.parents.get(linked))
                    }
                    data-single={s.first === s.last}
                    style={{ gridColumn: `${s.first + 2}/${s.last + 3}` }}
                    aria-label={label}
                    title={label}
                    aria-expanded={segment === s}
                    aria-haspopup="dialog"
                    aria-controls={segment === s ? detailId : undefined}
                    onClick={() => (segment === s ? dismiss() : choose(p))}
                  >
                    {s.marker ? (
                      <i className="ltDiamond" />
                    ) : segment === s && s.first !== s.last ? (
                      <Check />
                    ) : null}
                    <span>{text}</span>
                  </button>
                );
              })}
            </div>
          ))}
          {!rows.length && (
            <div className="ltEmpty">
              <span>
                {latest
                  ? "이 기간에 남긴 노트 기록이 없어요."
                  : "노트에 질문이나 설명을 남기면 여기에 표시돼요."}
              </span>
              {latest && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => choose(latest)}
                >
                  최근 기록 보기
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="ltLegend">
        <small>
          <i />
          기록이 있는 날
        </small>
        <small>
          <i />
          탐구 경로
        </small>
        <small>
          <i className="ltDiamond" />
          판단 변화
        </small>
        <small>7일 중 {active.size}일 활동</small>
      </div>
      {point && segment && (
        <div
          ref={detail}
          id={detailId}
          className="ltDetail"
          role="dialog"
          aria-label="선택한 학습 기록"
          tabIndex={-1}
          popover="manual"
        >
          <div className="ltCard">
            <div className="ltMeta">
              <small>
                {shortDate(point.date)} · {point.kind}
              </small>
              {count > 1 && (
                <div>
                  <Button
                    size="icon"
                    aria-label="이전 기록"
                    disabled={index === count - 1}
                    onClick={() => choose(segment.points[index + 1])}
                  >
                    <ArrowLeft />
                  </Button>
                  <small>
                    {count - index} / {count}
                  </small>
                  <Button
                    size="icon"
                    aria-label="다음 기록"
                    disabled={index === 0}
                    onClick={() => choose(segment.points[index - 1])}
                  >
                    <ArrowRight />
                  </Button>
                </div>
              )}
              <Button size="icon" aria-label="기록 닫기" onClick={dismiss}>
                <X />
              </Button>
            </div>
            <div
              className="ltInfo"
              aria-live="polite"
              aria-atomic="true"
              data-multiple={count > 1}
            >
              <strong>{point.heading || title}</strong>
              <div className="ltBody">
                {lines.slice(0, 2).map(([key, value]) => (
                  <div key={key}>
                    <small>{key}</small>
                    <div className="ltPreview">
                      <Markdown body={value.slice(0, 800)} />
                    </div>
                  </div>
                ))}
                {!lines.length && point.heading !== title && <p>{title}</p>}
              </div>
            </div>
            <div className="ltActions">
              <Button
                size="sm"
                onClick={() => {
                  setReading(true);
                  full.current?.showModal();
                }}
              >
                내용 보기
              </Button>
              {related ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => choose(related)}
                >
                  {related.returning ? "본론으로 돌아가기" : "파생 질문 보기"}
                </Button>
              ) : parent ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => edit(parent)}
                >
                  원래 노트 보기
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="primary"
                onClick={() => edit(point.note, point.inquiry)}
              >
                노트 열기 <ChevronRight />
              </Button>
            </div>
          </div>
        </div>
      )}
      <dialog
        className="ltFull"
        ref={full}
        aria-label="학습 기록 전체 내용"
        onClose={() => setReading(false)}
      >
        <header>
          <h2>학습 기록</h2>
          <Button
            size="icon"
            aria-label="닫기"
            onClick={() => full.current?.close()}
          >
            <X />
          </Button>
        </header>
        {reading && (
          <div key={selection}>
            <small>
              {point?.date} · {point?.kind} · {title}
            </small>
            <h3>{point?.heading}</h3>
            {lines.map(([k, text]) => (
              <div key={k}>
                <small>{k}</small>
                <Markdown body={text} />
              </div>
            ))}
          </div>
        )}
      </dialog>
    </section>
  );
}
