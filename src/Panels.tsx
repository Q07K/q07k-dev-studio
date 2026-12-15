import { invalidateLimits } from "./limitsStore";
import { ArtworkImage } from "./BlogDialog";
import { useState, type ReactNode } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { BookOpen, GitBranch, Sparkles, X } from "lucide-react";
import { Button, Hint } from "./ui";
import type { Study } from "./study";
import type { Draft, Journal } from "./model";
import {
  publicUrl,
  words,
  suggestions,
  type Origin,
  type Milestone,
} from "./learning";

export type WorkspaceActions = {
  drafts: Draft[];
  journal: Journal;
  edit: (id: string) => void;
};
type Props = {
  draft: Draft;
  study: Study;
  save: (p: Partial<Study>) => void;
  close: () => void;
  insert: (text: string) => void;
};
export function Panel({
  privacy,
  title,
  close,
  children,
  icon,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  icon: ReactNode;
  privacy?: string;
}) {
  return (
    <aside className="studySide aux">
      <header>
        {icon}
        <h3>{title}</h3>
        {privacy && <Hint lock text={privacy} />}
        <Button
          size="icon"
          className="ml-auto"
          onClick={close}
          aria-label="패널 닫기"
        >
          <X />
        </Button>
      </header>
      <div className="studyScroll">{children}</div>
    </aside>
  );
}
export function Research({
  study,
  save,
  close,
  insert,
  initial,
}: { initial: string } & Props) {
  const [url, setUrl] = useState(initial),
    [name, setName] = useState(""),
    [error, setError] = useState(""),
    [opened, setOpened] = useState("");
  const [reader, setReader] = useState("");
  const list = study.sources ?? [];
  const href = publicUrl(url);
  const search =
    "https://www.google.com/search?q=" + encodeURIComponent(url.trim());
  async function open(link: string) {
    setError("");
    try {
      setReader(await invoke<string>("open_source", { url: link }));
      setOpened(link);
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <Panel title="참고 자료" icon={<BookOpen />} close={close}>
      <input
        className="field"
        placeholder="검색어 또는 https:// 원문 주소"
        aria-label="검색어 또는 원문 주소"
        value={url}
        onChange={(e) => {
          setUrl(e.target.value);
          setOpened("");
        }}
      />
      <Button
        size="sm"
        variant="outline"
        disabled={!url.trim() || (!href && url.includes("://"))}
        onClick={() => void open(href || search)}
      >
        {href ? "Studio에서 원문 열기" : "Google에서 검색"}
      </Button>
      {reader && (
        <Button
          size="sm"
          variant="muted"
          onClick={async () => {
            try {
              const current = await invoke<string>("source_location", {
                label: reader,
              });
              setOpened(current);
              setUrl(current);
              setName("");
              setError("");
            } catch (e) {
              setError(String(e));
            }
          }}
        >
          자료 창의 현재 주소 가져오기
        </Button>
      )}
      {error && <small role="alert">{error}</small>}
      {href && (
        <>
          <input
            className="field"
            placeholder="자료 이름 · 선택"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            variant="primary"
            size="sm"
            disabled={opened !== href || list.some((s) => s.url === href)}
            onClick={() => {
              save({
                sources: [
                  { url: href, title: name.trim() || new URL(href).hostname },
                  ...list,
                ],
              });
              setUrl("");
              setName("");
            }}
          >
            확인한 원문 저장
          </Button>
        </>
      )}

      {list.map((s, i) => (
        <div className="studyItem" key={s.url}>
          <button className="text-left" onClick={() => void open(s.url)}>
            <strong>{s.title}</strong>
            <small>{s.url}</small>
          </button>
          <textarea
            aria-label="자료 메모"
            rows={2}
            placeholder="참고한 부분과 그 이유"
            value={s.note ?? ""}
            onChange={(e) =>
              save({
                sources: list.map((v, j) =>
                  i === j ? { ...v, note: e.target.value } : v,
                ),
              })
            }
          />
          <div className="actions">
            <Button
              size="sm"
              onClick={() =>
                insert(
                  "[" +
                    s.title.replace(/[\\[\]\n]/g, "") +
                    "](<" +
                    s.url +
                    ">)",
                )
              }
            >
              본문에 링크
            </Button>
            <Button
              size="sm"
              onClick={() => save({ sources: list.filter((_, j) => j !== i) })}
            >
              연결 해제
            </Button>
          </div>
        </div>
      ))}
    </Panel>
  );
}
export type Split = { question: string; turn?: string; reason?: string };
export function Paths({
  flow,
  study,
  save,
  close,
  draft,
  workspace,
  branch,
  split,
  selection,
  insert,
  focusGrowth,
}: Props & {
  workspace: WorkspaceActions;
  branch: (item: Omit<Origin, "time" | "parent">, later?: boolean) => void;
  split?: Split;
  selection: string;
  focusGrowth: boolean;
  flow: ReactNode;
}) {
  const { drafts, journal, edit } = workspace;
  const o = study.origin;
  const parent = drafts.find((d) => d.id === o?.parent);
  const original =
    o && journal.studies?.[o.parent]?.chat?.find((t) => t.id === o.turn);
  const children = drafts.filter(
    (d) => journal.studies?.[d.id]?.origin?.parent === draft.id,
  );
  const [question, setQuestion] = useState(split?.question ?? ""),
    [reason, setReason] = useState(split?.reason ?? "");
  const [word, setWord] = useState(selection.length < 60 ? selection : ""),
    [meaning, setMeaning] = useState("");
  const [kind, setKind] = useState<Milestone["kind"]>("내 설명"),
    [text, setText] = useState(focusGrowth ? selection : "");
  const milestones = study.milestones ?? [],
    keywords = study.keywords ?? [];
  const record = (
    <details open={focusGrowth || undefined}>
      <summary>성장 기록 · {milestones.length}</summary>
      <select
        aria-label="성장 기록 종류"
        className="field"
        value={kind}
        onChange={(e) => setKind(e.target.value as Milestone["kind"])}
      >
        {["내 설명", "판단 변화", "적용 결과"].map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="직접 설명하거나 적용한 결과와 근거"
      />
      <Button
        size="sm"
        variant="outline"
        disabled={!text.trim()}
        onClick={() => {
          save({
            milestones: [
              ...milestones,
              { time: Date.now(), text: text.trim(), kind },
            ],
          });
          setText("");
        }}
      >
        성장 기록에 남기기
      </Button>
      {milestones.map((m, i) => (
        <p key={i}>
          <small>{m.kind}</small> {m.text}
        </p>
      ))}
    </details>
  );
  return (
    <Panel
      title="학습 흐름"
      privacy="질문과 판단은 비공개입니다. 본문에 넣은 링크는 공개됩니다."
      icon={<GitBranch />}
      close={close}
    >
      {flow}
      {focusGrowth && record}
      {o && (
        <div className="studyItem">
          <small>시작한 질문</small>
          <strong>{o.question}</strong>
          <p>{o.reason}</p>
          {original?.answer && (
            <details>
              <summary>당시 Advisor 답변</summary>
              <p>{original.answer}</p>
            </details>
          )}
          <textarea
            aria-label="본론에 연결할 판단"
            placeholder="공부하고 나니 원래 질문에 대한 판단이 어떻게 달라졌나요?"
            value={o.conclusion ?? ""}
            onChange={(e) =>
              save({ origin: { ...o, conclusion: e.target.value } })
            }
          />
          {parent && (
            <Button size="sm" onClick={() => edit(parent.id)}>
              원래 노트 보기
            </Button>
          )}
          {parent ? (
            <Button
              size="sm"
              variant="outline"
              disabled={!o.conclusion?.trim()}
              onClick={() => {
                save({ origin: { ...o, returned: Date.now() } });
                edit(parent.id);
              }}
            >
              판단을 남기고 본론으로
            </Button>
          ) : (
            <small>원래 노트를 찾지 못했어요.</small>
          )}
        </div>
      )}
      <details open={!!split || undefined}>
        <summary>별도 노트로 탐구하기</summary>
        <textarea
          value={question}
          placeholder="따로 알아볼 질문"
          onChange={(e) => setQuestion(e.target.value)}
        />
        <textarea
          value={reason}
          placeholder="어떤 의문에서 갈라졌나요?"
          onChange={(e) => setReason(e.target.value)}
        />
        <Button
          size="sm"
          variant="primary"
          disabled={!question.trim() || !reason.trim()}
          onClick={() =>
            branch({
              question: question.trim(),
              reason: reason.trim(),
              turn: split?.turn,
            })
          }
        >
          새 탐구 노트 열기
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!question.trim() || !reason.trim()}
          onClick={() => {
            branch(
              {
                question: question.trim(),
                reason: reason.trim(),
                turn: split?.turn,
              },
              true,
            );
            close();
          }}
        >
          홈에 남기고 계속 쓰기
        </Button>
      </details>
      {study.goal && <blockquote>{study.goal}</blockquote>}
      <label>
        이 글에서 풀 질문
        <textarea
          placeholder="독자가 이 글에서 해결할 한 가지"
          value={study.readerQuestion ?? ""}
          onChange={(e) => save({ readerQuestion: e.target.value })}
        />
      </label>
      {children.map((d) => {
        const origin = journal.studies![d.id].origin!,
          slug = d.blog?.published?.slug;
        return (
          <div className="studyItem" key={d.id}>
            <button className="text-left" onClick={() => edit(d.id)}>
              <small>{origin.returned ? "본론에 연결" : "더 알아보기"}</small>
              <strong>{origin.question}</strong>
              <p>{origin.reason}</p>
              {origin.conclusion && <p>{origin.conclusion}</p>}
            </button>
            {slug && /^[a-z0-9-]+$/.test(slug) && (
              <Button
                size="sm"
                onClick={() =>
                  insert(
                    "\n\n[더 읽기 · " +
                      slug +
                      "](https://q07k.github.io/q07k-dev-blog/posts/" +
                      slug +
                      "/)\n",
                  )
                }
              >
                발행한 글 링크 넣기
              </Button>
            )}
          </div>
        );
      })}
      {!focusGrowth && record}
      <details>
        <summary>학습 키워드 · {keywords.length}</summary>
        <input
          className="field"
          placeholder="키워드"
          value={word}
          onChange={(e) => setWord(e.target.value)}
        />
        <textarea
          value={meaning}
          placeholder="사례와 이름은 빼고, 어떤 문제에서 나왔는지"
          onChange={(e) => setMeaning(e.target.value)}
        />
        <Button
          size="sm"
          disabled={!word.trim() || !meaning.trim()}
          onClick={() => {
            save({
              keywords: [
                ...keywords,
                { word: word.trim(), meaning: meaning.trim() },
              ],
            });
            setWord("");
            setMeaning("");
          }}
        >
          키워드 보관
        </Button>
        {keywords.map((k, i) => (
          <p key={i}>
            {k.word} · {k.meaning}
            <Button
              size="sm"
              onClick={() =>
                save({ keywords: keywords.filter((_, j) => i !== j) })
              }
            >
              삭제
            </Button>
          </p>
        ))}
      </details>
    </Panel>
  );
}
export function Metadata({
  study,
  save,
  draft,
  patch,
  known,
  close,
  art,
  publish,
}: Omit<Props, "insert"> & {
  patch: (v: Partial<Draft>) => void;
  known: string[];
  art: (scene: string) => void;
  publish: () => void;
}) {
  const [response, setResponse] = useState<ReturnType<typeof suggestions>>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [excerpt, setExcerpt] = useState(draft.body.slice(0, 8000));
  const blog = draft.blog ?? {
    slug: "",
    description: "",
    topics: "",
    images: [],
  };
  const active = words(blog.topics, known);
  const publicTitle = blog.publicTitle?.trim() || draft.title;
  const scene =
    study.scene ?? response?.scene ?? (publicTitle || draft.body.slice(0, 300));
  const setTitle = (publicTitle: string) =>
    patch({ blog: { ...blog, publicTitle } });
  function tags(items: string[]) {
    patch({
      blog: { ...blog, topics: words(items.join(","), known).join(", ") },
    });
  }
  const [tag, setTag] = useState("");
  const options = words(
    [...(response?.tags ?? []), ...known].join(","),
    known,
  ).filter((v) => !active.includes(v));
  async function generate() {
    setError("");
    setBusy(true);
    try {
      const raw = await invoke<string>("ask_codex", {
        request: crypto.randomUUID(),
        history: [],
        suggest: true,
        stream: new Channel<string>(),
        question: JSON.stringify({ body: excerpt, tags: known.slice(0, 80) }),
      }).finally(invalidateLimits);
      setResponse(suggestions(raw, known));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="발행 준비" icon={<BookOpen />} close={close}>
      <small>
        본문 {draft.body.length.toLocaleString()}자 · 소제목{" "}
        {draft.body.match(/^#{2,4} +/gm)?.length ?? 0}개
      </small>
      <label>
        독자가 이 글에서 풀 질문 · 비공개
        <textarea
          rows={2}
          value={study.readerQuestion ?? ""}
          placeholder="한 가지 질문으로 좁혀 보세요"
          onChange={(e) => save({ readerQuestion: e.target.value })}
        />
      </label>
      <label>
        공개 제목
        <input
          className="field"
          value={blog.publicTitle ?? ""}
          placeholder={draft.title || "노트 제목 사용"}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>

      <details className="prepSection">
        <summary>
          <Sparkles className="inline" /> 본문으로 추천받기
        </summary>
        <details>
          <summary>전송 내용 확인 · {excerpt.length}자</summary>
          <textarea
            rows={6}
            value={excerpt}
            maxLength={8000}
            onChange={(e) => setExcerpt(e.target.value)}
          />
          <p>{known.slice(0, 80).join(", ")}</p>
        </details>
        <small>
          추천을 누르면 위 본문 발췌와 기존 태그를 Codex에 보냅니다. 개인 정보는
          먼저 지워 주세요.
        </small>
        <Button
          variant="primary"
          size="sm"
          disabled={busy || !excerpt.trim()}
          onClick={() => void generate()}
        >
          {busy ? "추천 받는 중…" : "제목 3개 · 태그 · 썸네일 추천"}
        </Button>
        {error && <small role="alert">{error}</small>}
        {response?.titles.map((t) => (
          <button key={t} className="studyItem" onClick={() => setTitle(t)}>
            {t}
          </button>
        ))}
      </details>
      <details className="prepSection">
        <summary>태그 {active.length || ""}</summary>
        <div className="chips">
          {active.map((t) => (
            <Button
              size="sm"
              variant="muted"
              key={t}
              onClick={() => tags(active.filter((v) => v !== t))}
            >
              {t} ×
            </Button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            tags([...active, tag]);
            setTag("");
          }}
        >
          <input
            className="field"
            placeholder="태그 직접 입력"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
          />
          <Button size="sm" variant="outline" disabled={!tag.trim()}>
            추가
          </Button>
        </form>
        <div className="chips">
          {options
            .filter((t) => t.toLowerCase().includes(tag.toLowerCase()))
            .slice(0, 15)
            .map((t) => (
              <Button
                size="sm"
                key={t}
                variant="outline"
                onClick={() => tags([...active, t])}
              >
                {response?.tags.includes(t) ? "추천 · " : ""}
                {!known.includes(t) ? "신규 · " : ""}
                {t}
              </Button>
            ))}
        </div>
      </details>
      <details className="prepSection">
        <summary>썸네일 · {blog.thumbnail ? "선택됨" : "기본 이미지"}</summary>
        {blog.thumbnail && (
          <ArtworkImage
            id={draft.id}
            name={blog.thumbnail}
            alt="선택한 썸네일"
          />
        )}
        <label>
          장면 초안
          <textarea
            rows={4}
            value={scene}
            onChange={(e) => save({ scene: e.target.value })}
          />
        </label>
        <Button size="sm" variant="outline" onClick={() => art(scene)}>
          썸네일 만들기 · 선택
        </Button>
      </details>
      <Button
        variant="primary"
        disabled={
          !blog.published &&
          !blog.removed &&
          (!publicTitle.trim() || !draft.body.trim())
        }
        onClick={publish}
      >
        {blog.published || blog.removed ? "발행 관리" : "발행 정보 검토"}
      </Button>
    </Panel>
  );
}
