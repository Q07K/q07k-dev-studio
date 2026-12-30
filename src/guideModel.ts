import type { Stage } from "./topics";
import type { WritingTool } from "./WritingPanel";

export const chapters = [
  "intro",
  "start",
  "study",
  "plan",
  "write",
  "stuck",
  "reuse",
  "reader",
  "publish",
  "resume",
  "help",
] as const;
export type Chapter = (typeof chapters)[number];

export function screenGuide(
  view: string,
  stage?: Stage,
  returning = false,
  planCount = 0,
): Chapter {
  if (view === "weave") return "plan";
  if (view === "topic") {
    if (stage === "reader" || stage === "map") return "reader";
    if (stage === "plan") return planCount > 1 ? "reuse" : "plan";
    if (stage === "write") return "write";
    return returning ? "stuck" : "study";
  }
  if (view === "home" || view === "topics") return "start";
  if (
    view === "drafts" ||
    view === "search" ||
    view === "history" ||
    view === "growth"
  )
    return "resume";
  return "intro";
}

export function editorGuide(
  topic: boolean,
  written: boolean,
  tool?: WritingTool,
): Chapter {
  if (tool === "metadata") return "publish";
  if (!topic) return "resume";
  return written ? "stuck" : "write";
}

export function splitGuide(markdown: string) {
  return markdown
    .trim()
    .split(/^## /m)
    .map((chunk, index) => {
      const [title, ...text] = chunk.trim().split(/\r?\n/);
      return {
        id: chapters[index],
        title: index === 0 ? "가이드 소개" : title.replace(/^\d+\. /, ""),
        text: text.join("\n").trim(),
      };
    });
}
