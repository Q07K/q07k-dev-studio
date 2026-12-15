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
          label: period(w.windowDurationMins, i ? "추가 한도" : "기본 한도"),
          remaining: Math.max(0, Math.round((100 - w.usedPercent) * 10) / 10),
          reset:
            w.resetsAt && w.resetsAt < 8640000000000 ? w.resetsAt * 1000 : null,
        },
      ];
    }),
  );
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
