import type { Draft, Journal } from "./model";
export type Source = { url: string; title: string; note?: string };
export type Origin = {
  parent: string;
  question: string;
  reason: string;
  turn?: string;
  time: number;
  returned?: number;
  conclusion?: string;
};
export type Milestone = {
  time: number;
  kind: "내 설명" | "판단 변화" | "적용 결과";
  text: string;
};
export type Keyword = { word: string; meaning: string };

export function words(input: string, known: string[] = []) {
  const map = new Map<string, string>();
  const key = (s: string) =>
    s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
  for (const raw of input.split(/[,，]/)) {
    const value = raw.trim(),
      k = key(value);
    if (k && !map.has(k)) map.set(k, known.find((v) => key(v) === k) ?? value);
  }
  return [...map.values()];
}
export function suggestions(raw: string, known: string[]) {
  const data = JSON.parse(
    raw
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/```$/, ""),
  );
  const strings = (x: unknown): string[] =>
    Array.isArray(x)
      ? x
          .filter((s) => typeof s === "string" && s.trim() && s.length <= 160)
          .map((s) => s.trim())
      : [];
  const titles = [...new Set(strings(data.titles))].slice(0, 3);
  if (titles.length !== 3) throw Error("제목 후보 세 개를 받지 못했습니다.");
  const tags = words(strings(data.tags).join(","), known).filter(
    (v) => v.length <= 32,
  );
  return {
    titles,
    tags: [
      ...tags.filter((v) => known.includes(v)),
      ...tags.filter((v) => !known.includes(v)).slice(0, 1),
    ].slice(0, 3),
    scene: typeof data.scene === "string" ? data.scene.slice(0, 1500) : "",
  };
}
export function publicUrl(raw: string) {
  try {
    const u = new URL(raw);
    if (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      u.hostname.includes(".") &&
      !u.hostname.endsWith(".localhost") &&
      !/^[\d.]+$/.test(u.hostname)
    )
      return u.href;
  } catch {}
  return "";
}
export function openBranches(drafts: Draft[], journal: Journal) {
  return drafts
    .flatMap((d) => {
      const o = journal.studies?.[d.id]?.origin;
      return o && !o.returned ? [{ draft: d, origin: o }] : [];
    })
    .sort((a, b) => b.origin.time - a.origin.time);
}
export function growth(drafts: Draft[], journal: Journal) {
  return drafts
    .flatMap((d) =>
      (journal.studies?.[d.id]?.milestones ?? []).map((m) => ({
        ...m,
        draft: d,
      })),
    )
    .sort((a, b) => b.time - a.time);
}
export function slashRange(before: string) {
  const match = /(?:^|\n)([ \t]*)\/$/.exec(before);
  if (!match) return;
  const fences = before
    .split("\n")
    .filter((line) => /^\s*(```|~~~)/.test(line));
  if (fences.length % 2 === 0) return before.length - 1;
}
export function imageBlock(name: string, alt: string) {
  const label = alt.replace(/[\[\]\\\r\n]/g, " ").trim() || "본문 이미지";
  return "\n\n![" + label + "](/assets/" + name + ")\n\n";
}
