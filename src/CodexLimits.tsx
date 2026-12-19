import { useEffect, useRef, useState } from "react";
import { CircleAlert, Gauge, LoaderCircle, RefreshCw } from "./icons";
import { Button, Hint } from "./ui";
import {
  planName,
  quotaArc,
  quotaRings,
  ringWidth,
  rows,
  summary,
} from "./codexUsage";
import { checkIfDue, refreshLimits, useLimits } from "./limitsStore";
import "./codexLimits.css";

const localTime = new Intl.DateTimeFormat("ko-KR", {
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function QuotaDial({ rings }: { rings: ReturnType<typeof quotaRings> }) {
  return (
    <svg
      className="quotaDial"
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
    >
      {rings.map(({ ring, remaining }) => {
        const r = ring === "outer" ? 42 : 23;
        const arc = quotaArc(r, remaining);
        return (
          <g key={ring} data-ring={ring} strokeWidth={ringWidth}>
            <circle cx={50} cy={50} r={r} stroke="var(--quota-track)" />
            {arc.kind === "dot" ? (
              <circle
                cx={arc.cx}
                cy={arc.cy}
                r={arc.r}
                fill="var(--quota-color)"
              />
            ) : (
              arc.kind !== "empty" && (
                <circle
                  cx={50}
                  cy={50}
                  r={r}
                  stroke="var(--quota-color)"
                  strokeLinecap="round"
                  strokeDasharray={
                    arc.kind === "arc"
                      ? arc.length + " " + 2 * Math.PI * r
                      : undefined
                  }
                  transform={
                    arc.kind === "arc"
                      ? "rotate(" + arc.start + " 50 50)"
                      : undefined
                  }
                />
              )
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function CodexLimits({ compact = false }: { compact?: boolean }) {
  const { data, checked, loading, error } = useLimits();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
    };
  }, [open]);
  const all = data ? rows(data) : [];
  const now = Date.now();
  const rings = compact && data ? quotaRings(data, now) : [];
  const status = data
    ? summary(data, now)
    : error
      ? "한도 확인 불가"
      : "한도 확인 중";
  const unavailable =
    error ||
    data?.allowed === false ||
    all.some((r) => r.bucket === "codex" && r.reset !== null && r.reset <= now);
  return (
    <div
      ref={root}
      className={compact ? "quota compact" : "quota"}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.stopPropagation();
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      {compact && (
        <button
          ref={button}
          className="quotaToggle"
          aria-expanded={open}
          aria-label={"Codex 사용 한도 · " + status}
          title={"Codex 사용 한도 · " + status}
          onClick={() => {
            setOpen(!open);
            if (!open) checkIfDue();
          }}
        >
          {rings.length ? (
            <QuotaDial rings={rings} />
          ) : unavailable ? (
            <CircleAlert className="quotaLow" />
          ) : loading ? (
            <LoaderCircle className="motion-safe:animate-spin" />
          ) : (
            <Gauge />
          )}
        </button>
      )}
      {(!compact || open) && (
        <section
          className="quotaCard"
          aria-label="Codex 사용 한도"
          aria-busy={loading}
        >
          <div className="quotaLine">
            <strong>
              {planName(data?.plan)} · 사용 한도{" "}
              {!compact && (
                <Hint text="Advisor와 이미지 생성에 사용하는 Codex CLI 계정 기준" />
              )}
            </strong>
            <Button
              size="icon"
              aria-label="한도 새로고침"
              title="한도 새로고침"
              disabled={loading}
              onClick={() => void refreshLimits()}
            >
              <RefreshCw />
            </Button>
          </div>
          {error && <div role="status">{error}</div>}
          {data?.allowed === false && (
            <strong className="quotaLow">기본 제공량 사용이 제한됐어요.</strong>
          )}
          {data && !all.length && (
            <div>이 계정에서 제공한 기간별 한도가 없어요.</div>
          )}
          {all.map((r, index) => {
            const expired = r.reset !== null && r.reset <= now;
            return (
              <div
                className="quotaPeriod"
                key={r.id}
                data-ring={compact ? r.ring : undefined}
              >
                {r.bucket !== all[index - 1]?.bucket &&
                  (r.bucket !== "codex" || all.at(-1)?.bucket !== "codex") && (
                    <strong>{r.name}</strong>
                  )}
                <div className="quotaLine">
                  <span>{r.label}</span>
                  <b className={r.remaining <= 10 ? "quotaLow" : ""}>
                    {expired ? "다시 확인 필요" : r.remaining + "% 남음"}
                  </b>
                </div>
                {!expired && (
                  <div className="quotaTrack">
                    <div style={{ width: r.remaining + "%" }} />
                  </div>
                )}
                <small>
                  {expired
                    ? "초기화 예정 시각이 지났어요."
                    : r.reset
                      ? localTime.format(r.reset) + " 초기화"
                      : "초기화 시각 미제공"}
                </small>
              </div>
            );
          })}
          <small className="quotaChecked" role="status">
            {loading
              ? "사용 한도 확인 중…"
              : checked
                ? localTime.format(checked) + " 확인 · 현지 시각"
                : "연결을 확인한 뒤 새로고침하세요."}
          </small>
        </section>
      )}
    </div>
  );
}
