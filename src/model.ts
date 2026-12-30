import { words } from "./learning.ts";
import { parse, stringify } from "yaml";
import type { Study } from "./study";
import type { PublicReading } from "./topics";

export interface FileData {
  name: string;
  text: string;
  revision: string;
}
export interface RawLibrary {
  folder: string;
  notes: FileData[];
  skipped: number;
}
export interface Workspace {
  path: string;
  library: RawLibrary;
  documents: FileData[];
}
export interface Note {
  id: string;
  name: string;
  title: string;
  status: string;
  tags: string[];
  date: string;
  body: string;
  related: string[];
}
export interface Prompt {
  text: string;
  refs: string[];
}
export interface Entry {
  id: string;
  prompt: Prompt;
  body: string;
  time: number;
}
export interface Draft {
  created?: number;
  blog?: BlogDraft;
  id: string;
  title: string;
  body: string;
  refs: string[];
  time: number;
}
type PublicationRecord = { sha: string; slug: string; pathsSha?: string };
export interface BlogDraft {
  publicTitle?: string;
  slug: string;
  description: string;
  topics: string;
  thumbnail?: string;
  images: string[];
  published?: PublicationRecord;
  removed?: PublicationRecord;
}
export type PublicationAction =
  "create" | "update" | "move" | "remove" | "paths";

export function publicationChange(
  draft: Draft,
  kind: PublicationAction,
  address: string,
  reading?: PublicReading,
) {
  const published = draft.blog?.published;
  const links = reading ? { reading } : {};
  if (kind === "create" && !published)
    return { kind, post: { ...publication(draft), ...links } };
  if (!published || kind === "create") throw Error("발행 기록을 확인하세요.");
  if (kind === "paths") {
    if (!reading) throw Error("글 관계도에서 원고를 연결하세요.");
    return { kind, published, reading };
  }
  if (kind === "remove") return { kind, published };
  if (kind === "move") return { kind, published, slug: address.trim() };
  return {
    kind,
    published,
    post: { ...publication(draft), slug: published.slug, ...links },
  };
}

export function publicationResult(
  change: ReturnType<typeof publicationChange>,
  sha: string,
) {
  // Updating the index does not change the last commit of the Markdown file.
  if (change.kind === "paths")
    return { published: { ...change.published, pathsSha: sha } };
  if (change.kind === "remove") {
    return {
      published: undefined,
      removed: { slug: change.published.slug, sha },
    };
  }
  const slug = change.kind === "move" ? change.slug : change.post.slug;
  return { slug, published: { slug, sha }, removed: undefined };
}
export function publication(draft: Draft) {
  const { id, title, body, blog } = draft;
  return {
    id,
    title: blog?.publicTitle?.trim() || title,
    body,
    slug: blog?.slug.trim() ?? "",
    description: blog?.description.trim() ?? "",
    topics: words(blog?.topics ?? ""),
    thumbnail: blog?.thumbnail ?? null,
  };
}
export interface Journal {
  version: 1;
  weaves?: import("./weave").Weave[];
  topics?: import("./topics").Topic[];
  lastTopic?: string;
  peerAuto?: import("./peerQuestions").PeerAuto;
  studies?: Record<string, Study>;
  history: Entry[];
  pins: Prompt[];
  prompt: Prompt | null;
  scratch: Record<string, string>;
  own: boolean;
  done: boolean;
  lastDraft: string | null;
  writing: boolean;
  days: Record<string, string[]>;
  // Local dates only. Editing a draft replaces its timestamp, not its history.
  noteDays?: Record<string, string[]>;
}
export const empty = (): Journal => ({
  version: 1,
  history: [],
  pins: [],
  prompt: null,
  scratch: {},
  own: false,
  done: false,
  lastDraft: null,
  writing: false,
  days: {},
});
export function day(time = Date.now()) {
  const d = new Date(time);
  return new Date(time - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
export function when(time: number) {
  if (day(time) === day())
    return (
      "오늘 " +
      new Date(time).toLocaleTimeString("ko-KR", {
        hour: "2-digit",
        minute: "2-digit",
      })
    );
  return day(time).replaceAll("-", ".");
}
function header(text: string) {
  const m = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(
    text,
  );
  if (!m) return null;
  const meta = parse(m[1], { schema: "core", maxAliasCount: 30 });
  return { meta, body: text.slice(m[0].length) };
}
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((s) => typeof s === "string") : [];
export function library(raw: RawLibrary) {
  const notes: Note[] = [];
  let skipped = raw.skipped;
  for (const f of raw.notes) {
    try {
      const h = header(f.text);
      if (h?.meta?.type !== "study") continue;
      const { meta, body } = h;
      const title =
        body.match(/^#\s+(.+)$/m)?.[1].trim() || f.name.replace(/\.md$/i, "");
      const meaning =
        typeof meta.meaning === "string"
          ? meta.meaning.trim().slice(0, 160)
          : "";
      const keywords = strings(meta.keywords);
      const id = (path: string) => raw.folder + "/" + path;
      notes.push({
        id: id(f.name),
        name: f.name,
        title:
          keywords.join(" · ") ||
          (title === "학습 키워드"
            ? strings(meta.tags).join(" · ") || title
            : title),
        body: meaning,
        status: String(meta.status || "검증 전"),
        tags: words([...keywords, ...strings(meta.tags)].join(",")),
        date: String(meta.created || ""),
        related: strings(meta.related)
          .filter((p) => p.startsWith("study/"))
          .map((p) => id(p.slice(6))),
      });
    } catch {
      skipped++;
    }
  }
  notes.sort(
    (a, b) =>
      b.date.localeCompare(a.date) || a.title.localeCompare(b.title, "ko"),
  );
  return { notes, folder: raw.folder, skipped };
}
export type Library = ReturnType<typeof library>;

const examples: Record<string, string> = {
  "api-worker-shared-db.md": "API와 워커를 분리하면 서비스도 두 개가 될까?",
  "task-queue.md": "배포로 중단된 작업은 누가 다시 처리할까?",
  "ssr-vs-csr.md": "첫 화면은 서버에서 그리는 게 항상 좋을까?",
  "rag.md": "검색 결과가 있는데 왜 답은 틀렸을까?",
};
export function forNote(n: Note, notes: Note[]): Prompt {
  const refs = [
    n.id,
    ...n.related
      .filter((id) => notes.some((other) => other.id === id))
      .slice(0, 3),
  ];
  const question = n.body.match(
    /^질문(?:\([^)]*\))?\s*:\s*["“]?([^”"\r\n]{5,90}\?)/m,
  )?.[1];
  return {
    text:
      examples[n.name] ||
      question ||
      (n.title.endsWith("?")
        ? n.title
        : "‘" + n.title + "’의 핵심을 예를 들어 설명한다면?"),
    refs,
  };
}
export function prompts(notes: Note[]): Prompt[] {
  if (!notes.length)
    return [
      { text: "오늘 내린 기술적 판단 하나와 그 이유는?", refs: [] },
      { text: "최근 작업에서 아직 설명하기 어려운 부분은?", refs: [] },
    ];
  const weight = (n: Note) => Object.keys(examples).indexOf(n.name);
  return [...notes]
    .sort(
      (a, b) =>
        (weight(a) < 0 ? 10 : weight(a)) - (weight(b) < 0 ? 10 : weight(b)),
    )
    .map((n) => forNote(n, notes));
}
export function promptKey(p: Prompt) {
  return JSON.stringify([p.text, p.refs[0] || ""]);
}
export function loadJournal(raw: string): Journal {
  const j = JSON.parse(raw);
  if (
    j?.version !== 1 ||
    !Array.isArray(j.history) ||
    !Array.isArray(j.pins) ||
    !j.scratch ||
    !j.days
  )
    throw Error("공부 기록 파일을 읽을 수 없습니다.");
  if (j.done && j.history[0] && day(j.history[0].time) !== day())
    j.done = false;
  return j;
}
export function draftText(d: Draft) {
  return (
    "---\n" +
    stringify(
      {
        title: d.title,
        created: d.created,
        updated: d.time,
        sources: d.refs,
        blog: d.blog,
      },
      { lineWidth: 0 },
    ) +
    "---\n" +
    d.body
  );
}
export function parseDraft(f: FileData): Draft {
  const h = header(f.text);
  if (
    !h ||
    typeof h.meta?.title !== "string" ||
    !Number.isFinite(h.meta.updated) ||
    !Array.isArray(h.meta.sources)
  )
    throw Error(f.name + " 원고의 속성을 확인하세요.");
  return {
    id: f.name.slice(0, -3),
    ...(Number.isFinite(h.meta.created) ? { created: h.meta.created } : {}),
    body: h.body,
    title: h.meta.title,
    refs: strings(h.meta.sources),
    ...(h.meta.blog
      ? {
          blog: {
            ...(typeof h.meta.blog.publicTitle === "string"
              ? { publicTitle: h.meta.blog.publicTitle }
              : {}),
            slug: String(h.meta.blog.slug ?? ""),
            description: String(h.meta.blog.description ?? ""),
            topics: String(h.meta.blog.topics ?? ""),
            images: strings(h.meta.blog.images),
            ...(typeof h.meta.blog.thumbnail === "string"
              ? { thumbnail: h.meta.blog.thumbnail }
              : {}),
            ...(typeof h.meta.blog.removed?.sha === "string" &&
            typeof h.meta.blog.removed?.slug === "string"
              ? { removed: h.meta.blog.removed }
              : {}),
            ...(typeof h.meta.blog.published?.sha === "string" &&
            typeof h.meta.blog.published?.slug === "string"
              ? { published: h.meta.blog.published }
              : {}),
          },
        }
      : {}),
    time: h.meta.updated,
  };
}

export type WriteFn = (
  name: string,
  text: string,
  revision: string | null,
) => Promise<string>;
export class SaveQueue {
  private pending = new Map<string, string>();
  private versions = new Map<string, string>();
  private active?: Promise<boolean>;
  private timer?: ReturnType<typeof setTimeout>;
  private write: WriteFn;
  private signal: (message: string) => void;
  constructor(
    files: FileData[],
    write: WriteFn,
    signal: (message: string) => void,
  ) {
    this.write = write;
    this.signal = signal;
    for (const f of files) this.versions.set(f.name, f.revision);
  }
  put(name: string, text: string) {
    this.pending.set(name, text);
    this.signal("저장 중");
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), 350);
  }
  unsaved() {
    return Object.fromEntries(this.pending);
  }
  async deleteDraft(
    id: string,
    remove: (name: string, revision: string) => Promise<void>,
  ) {
    const name = id + ".md";
    if (!(await this.flush()))
      throw new Error("저장하지 못한 변경 사항이 있어 삭제를 중단했어요.");
    const revision = this.versions.get(name);
    if (!revision) throw new Error("저장된 원고를 찾을 수 없어요.");
    await remove(name, revision);
    this.versions.delete(name);
  }
  async flush(): Promise<boolean> {
    clearTimeout(this.timer);
    if (this.active) {
      if (!(await this.active)) return false;
      if (!this.pending.size) return true;
    }
    if (!this.pending.size) return true;
    this.active = this.drain();
    try {
      return await this.active;
    } finally {
      this.active = undefined;
    }
  }
  private async drain() {
    try {
      while (this.pending.size) {
        const [name, text] = this.pending.entries().next().value!;
        const revision = await this.write(
          name,
          text,
          this.versions.get(name) ?? null,
        );
        this.versions.set(name, revision);
        if (this.pending.get(name) === text) this.pending.delete(name);
      }
      this.signal("저장됨");
      return true;
    } catch (error) {
      this.signal("저장 실패 · " + String(error));
      return false;
    }
  }
}
