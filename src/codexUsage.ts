type WindowInfo = {
  usedPercent: number;
  windowDurationMins: number | null;
  resetsAt: number | null;
};
export type Limits = {
  plan: string | null;
  allowed: boolean | null;
  buckets: {
    limitId: string;
    limitName: string | null;
    primary: WindowInfo | null;
    secondary: WindowInfo | null;
  }[];
};

export function planName(plan?: string | null) {
  if (!plan || plan === "unknown") return "Codex";
  const name =
    plan === "prolite"
      ? "Pro Lite"
      : plan === "promax"
        ? "Pro Max"
        : plan.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return "ChatGPT " + name;
}
function period(min: number | null, fallback: string) {
  if (!min) return fallback;
  if (min === 10080) return "주간";
  if (min % 1440 === 0) return min / 1440 + "일";
  if (min % 60 === 0) return min / 60 + "시간";
  return min + "분";
}
export function rows(data: Limits) {
  return data.buckets.flatMap(({ limitId, limitName, primary, secondary }) =>
    [primary, secondary].flatMap((w, i) => {
      if (!w || !Number.isFinite(w.usedPercent) || w.usedPercent < 0) return [];
      return [
        {
          id: limitId + "-" + i,
          bucket: limitId,
          name: limitName || (limitId === "codex" ? "Codex" : limitId),
          minutes: w.windowDurationMins,
          ring:
            limitId !== "codex"
              ? undefined
              : w.windowDurationMins === 300
                ? "outer"
                : w.windowDurationMins === 10080
                  ? "inner"
                  : undefined,
          label: period(w.windowDurationMins, i ? "추가 한도" : "기본 한도"),
          remaining: Math.max(0, Math.round((100 - w.usedPercent) * 10) / 10),
          reset:
            w.resetsAt && w.resetsAt < 8640000000000 ? w.resetsAt * 1000 : null,
        },
      ];
    }),
  );
}
export function quotaRings(data: Limits, now: number) {
  if (data.allowed === false) return [];
  const available = rows(data).filter((r) => r.reset === null || r.reset > now);
  return ["outer", "inner"].flatMap((ring) => {
    const row = available.find((r) => r.ring === ring);
    return row ? [row] : [];
  });
}

// The round caps occupy part of the visible arc. Keep its leading edge at 12 o'clock.
export const ringWidth = 13;
export function quotaArc(radius: number, remaining: number) {
  const sweep = (remaining / 100) * 2 * Math.PI;
  const cap = Math.asin(ringWidth / (2 * radius));
  if (sweep <= 0) return { kind: "empty" } as const;
  if (remaining >= 100) return { kind: "full" } as const;
  if (sweep <= 2 * cap) {
    return {
      kind: "dot",
      cx: 50 + radius * Math.sin(sweep / 2),
      cy: 50 - radius * Math.cos(sweep / 2),
      r: Math.max(2.4, radius * Math.sin(sweep / 2)),
    } as const;
  }
  return {
    kind: "arc",
    start: (cap * 180) / Math.PI - 90,
    length: radius * (sweep - 2 * cap),
  } as const;
}
export function summary(data: Limits, now: number) {
  if (data.allowed === false) return "기본 제공량 사용 제한";
  const all = rows(data);
  const main = all.filter((r) => r.bucket === "codex");
  if (!main.length) return all.length ? "모델별 한도 보기" : "한도 정보 없음";
  if (main.some((r) => r.reset && r.reset <= now)) return "한도 다시 확인";
  return (
    main.map((r) => r.label + " " + r.remaining + "%").join(" · ") + " 남음"
  );
}
