import { useEffect, useMemo, useRef, useState } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { type Draft, type Journal, when } from "./model";
import { bodyRevision } from "./study";
import { Button } from "./ui";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  BookOpen,
  PenLine,
  Search,
  Square,
  Sparkles,
  X,
  LockKeyhole,
} from "./icons";
import { Markdown } from "./Markdown";
import { invalidateLimits } from "./limitsStore";
import {
  materials,
  names,
  parts,
  sectionText,
  insertions,
  assemble,
  sourceUrl,
  weaveError,
  guideRequest,
  parseGuide,
  type Material,
  type Weave,
  type Part,
} from "./weave";
import "./weave.css";

type Props = {
  w: Weave;
  drafts: Draft[];
  journal: Journal;
  save: (w: Weave) => void;
  finish: (w: Weave) => void;
  select: (id: string) => void;
  fresh: () => void;
  discard: () => void;
};
function title(d: Draft) {
  return d.title || d.body.trim().slice(0, 48) || "제목 없는 글";
}
function stamp(m: Material) {
  return (
    <small>
      {m.kind} ·{" "}
      {new Date(m.time).toLocaleString("ko-KR", {
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })}{" "}
      · {m.label.slice(0, 54)}
    </small>
  );
}

function Advisor({
  label,
  prompt,
  research,
  receive,
}: {
  label: string;
  prompt: string;
  research?: boolean;
  receive: (v: string) => void;
}) {
  const [text, setText] = useState<string>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const active = useRef("");
  const latest = useRef(receive);
  latest.current = receive;
  useEffect(
    () => () => {
      if (active.current) {
        void invoke("stop_chat", { request: active.current }).catch(() => {});
        active.current = "";
      }
    },
    [],
  );
  async function send() {
    if (!text?.trim() || active.current) return;
    const id = crypto.randomUUID();
    active.current = id;
    setBusy(true);
    setError("");
    try {
      const answer = await invoke<string>("ask_codex", {
        request: id,
        topicEditor: !research,
        history: [],
        question: text,
        stream: new Channel(),
      });
      if (active.current !== id) return;
      if (!answer?.trim()) throw Error("답변이 비어 있어요.");
      latest.current(answer.trim());
      setText(undefined);
    } catch (e) {
      if (active.current === id) setError(String(e));
    } finally {
      if (active.current === id) {
        active.current = "";
        setBusy(false);
      }
      invalidateLimits();
    }
  }
  if (text === undefined)
    return (
      <Button
        variant="outline"
        size="sm"
        disabled={!prompt}
        onClick={() => setText(prompt)}
      >
        <Sparkles />
        {label}
      </Button>
    );
  return (
    <div className="wvRequest">
      <strong>{label}</strong>
      <small>
        Codex에 보낼 내용만 남기세요.{" "}
        {research
          ? "공개 정보는 웹 검색에 쓰일 수 있어요."
          : "다른 대화는 함께 보내지 않아요."}
      </small>
      <textarea
        className="field"
        aria-label="Codex에 보낼 내용"
        rows={6}
        value={text}
        disabled={busy}
        onChange={(e) => setText(e.target.value)}
      />
      <small>
        {text.length} / 4,000자 {text.length > 4000 && "· 내용을 줄여 주세요."}
      </small>
      {busy ? (
        <div className="actions">
          <span role="status">Advisor가 확인 중…</span>
          <Button
            size="sm"
            onClick={() =>
              void invoke("stop_chat", { request: active.current }).catch((e) =>
                setError(String(e)),
              )
            }
          >
            <Square />
            중지
          </Button>
        </div>
      ) : (
        <div className="actions">
          <Button
            variant="primary"
            size="sm"
            disabled={!text.trim() || text.length > 4000}
            onClick={() => void send()}
          >
            확인하고 보내기
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setText(undefined);
              setError("");
            }}
          >
            취소
          </Button>
        </div>
      )}
      {error && (
        <small role="alert" className="red">
          {error}
        </small>
      )}
    </div>
  );
}

function PickRecords({
  list,
  w,
  patch,
}: {
  list: Material[];
  w: Weave;
  patch: (v: Partial<Weave>) => void;
}) {
  const [term, setTerm] = useState(""),
    [type, setType] = useState(""),
    [limit, setLimit] = useState(25);
  const filtered = list.filter(
    (m) =>
      (!type || m.kind === type) &&
      term
        .toLowerCase()
        .trim()
        .split(/\s+/)
        .every((s) => (m.label + " " + m.text).toLowerCase().includes(s)),
  );
  const group = filtered.filter((m) => !w.keys.includes(m.key));
  return (
    <>
      <div className="wvRow">
        <h2>질문과 메모</h2>
        <span className="wvTag">선택 {w.keys.length}개</span>
      </div>
      <div className="wvRow">
        <label className="wvSearch">
          <Search />
          <input
            aria-label="질문과 메모 검색"
            value={term}
            placeholder="주제, 대화, 메모 검색"
            onChange={(e) => {
              setTerm(e.target.value);
              setLimit(25);
            }}
          />
        </label>
        <select
          aria-label="기록 종류"
          className="field"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setLimit(25);
          }}
        >
          <option value="">전체</option>
          {Array.from(new Set(list.map((m) => m.kind))).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      {term.trim() && group.length > 0 && group.length <= 24 && (
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            patch({
              keys: [...w.keys, ...group.map((m) => m.key)],
              guide: undefined,
            })
          }
        >
          검색한 기록 {group.length}개 함께 고르기
        </Button>
      )}
      <div className="wvList">
        {filtered.slice(0, limit).map((m) => {
          const on = w.keys.includes(m.key);
          return (
            <div className="wvPick" key={m.key} data-on={on}>
              <label>
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() =>
                    patch({
                      keys: on
                        ? w.keys.filter((k) => k !== m.key)
                        : [...w.keys, m.key],
                      guide: undefined,
                    })
                  }
                />
                <span>
                  {stamp(m)}
                  <span className="wvCut">{m.text}</span>
                </span>
              </label>
              {(m.text.length > 75 || m.reply) && (
                <details>
                  <summary>원문{m.reply ? "과 답변" : ""}</summary>
                  <p>{m.text}</p>
                  {m.reply && (
                    <>
                      <b>Advisor · 참고용</b>
                      <p>{m.reply}</p>
                    </>
                  )}
                </details>
              )}
            </div>
          );
        })}
        {!filtered.length && (
          <p>
            {list.length
              ? "일치하는 기록이 없어요."
              : "학습 주제에서 질문하거나 Advisor로 빠른 메모를 남겨 보세요."}
          </p>
        )}
        {filtered.length > limit && (
          <Button onClick={() => setLimit(limit + 25)}>더 보기</Button>
        )}
      </div>
    </>
  );
}

function Selection({
  chosen,
  insert,
  remove,
  ask,
}: {
  chosen: Material[];
  insert?: (text: string) => void;
  remove?: (key: string) => void;
  ask?: (text: string) => void;
}) {
  return (
    <div className="wvTimeline">
      {chosen.map((m) => (
        <div className="wvEvent" key={m.key}>
          <div className="wvRow">
            {stamp(m)}
            {remove && (
              <Button
                aria-label="선택 해제"
                size="icon"
                onClick={() => remove(m.key)}
              >
                <X />
              </Button>
            )}
          </div>
          <Excerpt m={m} insert={insert} />
          {ask && (
            <Button size="sm" onClick={() => ask(m.text)}>
              이 말에서 시작
            </Button>
          )}
          {m.reply && (
            <details>
              <summary>당시 Advisor 답변 · 참고용</summary>
              <p>{m.reply}</p>
            </details>
          )}
        </div>
      ))}
    </div>
  );
}
function Excerpt({ m, insert }: { m: Material; insert?: (v: string) => void }) {
  const [quote, setQuote] = useState("");
  return (
    <>
      {insert ? (
        <>
          <textarea
            className="field wvOriginal"
            aria-label={m.kind + " 원문"}
            readOnly
            rows={Math.min(6, Math.ceil(m.text.length / 28) + 1)}
            value={m.text}
            onSelect={(e) => {
              const a = e.currentTarget;
              setQuote(a.value.slice(a.selectionStart, a.selectionEnd).trim());
            }}
          />
          <Button size="sm" onClick={() => insert(quote || m.text)}>
            {quote ? "선택한 구절만 넣기" : "이 기록 넣기"}
          </Button>
        </>
      ) : (
        <p>{m.text}</p>
      )}
    </>
  );
}

export default function WriteFromRecords({
  w,
  drafts,
  journal,
  save,
  finish,
  select,
  fresh,
  discard,
}: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState(""),
    [suggest, setSuggest] = useState(""),
    [labels, setLabels] = useState(false);
  const [titleIdea, setTitleIdea] = useState("");
  const [removing, setRemoving] = useState(false);
  const claim = w.claim ?? "";
  const base = drafts.find((d) => d.id === w.target);
  const two = !!w.target;
  const list = useMemo(
    () => materials(drafts, journal),
    [drafts, journal.topics, journal.studies, journal.history],
  );
  const chosen = list.filter((m) => w.keys.includes(m.key)).reverse();
  const points = useMemo(() => (base ? insertions(base.body) : []), [base]);
  const stale =
    w.at !== undefined && base && w.revision !== bodyRevision(base.body);
  const steps = two
    ? ["기록 고르기", "내 말 다듬기", "근거 구분", "독자 화면"]
    : [
        "글감 찾기",
        "첫 문장",
        "근거 대조",
        "판단의 변화",
        "결론과 제목",
        "한 편 읽기",
      ];
  const n = w.step,
    last = steps.length - 1;
  const part: Part =
    n === 2
      ? "official"
      : n === 4
        ? "end"
        : two || n === 3
          ? "view"
          : "opening";
  const text = w.sections[part];
  const issue = weaveError(w, base);
  const sequence = parts(w);
  const before = sequence.filter(
    (p) =>
      p !== part &&
      sequence.indexOf(p) < sequence.indexOf(part) &&
      w.sections[p].trim(),
  );
  const context = base?.body.slice(0, w.at).trimEnd().slice(-550);
  const sources = Object.values(journal.studies ?? {}).flatMap(
    (st) => st.sources ?? [],
  );
  const patch = (v: Partial<Weave>) => save({ ...w, ...v });
  const edit = (p: Part, value: string) =>
    patch({
      sections: { ...w.sections, [p]: value },
      ...(p === "official" ? { confirmed: false } : {}),
    });
  const insert = (content: string) =>
    edit(part, [text.trimEnd(), content.trim()].filter(Boolean).join("\n\n"));
  const stepFor = (p: Part) =>
    p === "official" ? 2 : p === "opening" || two ? 1 : p === "view" ? 3 : 4;
  const jump = (step: number) => {
    patch({ step });
    setNotice("");
    setSuggest("");
  };
  useEffect(() => {
    root.current?.closest("main")?.scrollTo({ top: 0 });
  }, [n]);
  function open(url: string) {
    if (!sourceUrl(url)) {
      setNotice("공개 HTTPS 주소를 확인해 주세요.");
      return;
    }
    void invoke("open_source", { url: sourceUrl(url) }).catch((e) =>
      setNotice(String(e)),
    );
  }
  const focus =
    w.focus.trim() ||
    chosen.find((m) => m.text.includes("?"))?.text.slice(0, 140) ||
    chosen[0]?.label ||
    "";
  const question =
    part === "opening"
      ? w.guide?.opening || "처음 어떤 상황에서 이 질문이 생겼나요?"
      : part === "official"
        ? "공식 문서는 어디까지 설명하나요?"
        : part === "end"
          ? w.guide?.end || "같은 상황에 놓인 동료에게 어떻게 답하시겠어요?"
          : w.guide?.view ||
            (two
              ? "쓰던 대목에 지금이라면 어떤 설명을 덧붙일까요?"
              : "처음 생각에서 무엇이 달라졌나요?");
  const runPrompt =
    part === "official"
      ? "아래 쟁점을 공개된 공식 문서로 확인해. 해당 기관의 권고, 적용 조건과 문서가 뒷받침하지 않는 추론을 구분해. 공식 원문 링크를 제시하고 확인 불가하면 밝혀. 본문을 작성하지 마.\n" +
        claim
      : "아래에 이미 쓴 문장만 읽기 쉬운 한 문단으로 다듬어. 원래 주어, 조건과 불확실성을 살리고 근거, 결론, 인용을 추가하지 마. 다듬은 표현만 출력해.\n" +
        text;
  const content = assemble(w, base);
  const relevantTopics =
    journal.topics?.filter(
      (t) => t.id === w.topic || chosen.some((m) => m.topic === t.id),
    ) ?? [];
  const selectTarget = (target?: string) => {
    const d = drafts.find((d) => d.id === target);
    const keys = d
      ? list
          .filter((m) => m.draft === d.id && m.key !== "draft/" + d.id)
          .slice(0, 10)
          .map((m) => m.key)
      : [];
    patch({
      target,
      keys: [...new Set([...w.keys, ...keys])],
      step: 0,
      at: d?.body.length,
      revision: d ? bodyRevision(d.body) : undefined,
      guide: undefined,
      plan: undefined,
    });
  };
  return (
    <div className="wv" ref={root}>
      <header className="wvRow">
        <div className="wvRow">
          <strong>
            <PenLine /> 기록으로 쓰기
          </strong>
          <small>
            <LockKeyhole /> 원고에 반영하기 전까지 비공개
          </small>
        </div>
        <div className="actions">
          {(journal.weaves?.length ?? 0) > 1 && (
            <select
              className="field"
              aria-label="진행 중인 글"
              value={w.id}
              onChange={(e) => select(e.target.value)}
            >
              {journal.weaves?.map((work) => (
                <option key={work.id} value={work.id}>
                  {(
                    drafts.find((d) => d.id === work.target)?.title ||
                    work.title ||
                    work.focus ||
                    "새 글"
                  ).slice(0, 32)}
                </option>
              ))}
            </select>
          )}
          <Button size="sm" variant="outline" onClick={fresh}>
            다른 글 시작
          </Button>
          <Button size="sm" onClick={() => setRemoving(true)}>
            진행 목록에서 지우기
          </Button>
        </div>
      </header>
      {removing && (
        <div className="wvGuide" role="alert">
          이 작업에서 아직 원고에 반영하지 않은 문장과 선택을 지울까요? 원래
          대화와 메모, 기존 원고는 그대로 남아요.
          <div className="actions">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setRemoving(false)}
            >
              취소
            </Button>
            <Button size="sm" onClick={discard}>
              이 작업만 지우기
            </Button>
          </div>
        </div>
      )}
      <nav className="wvSteps" aria-label="기록으로 쓰기 순서">
        {steps.map((label, i) => (
          <Button
            size="sm"
            key={label}
            aria-current={i === n ? "step" : undefined}
            onClick={() => jump(i)}
          >
            <small>0{i + 1}</small>
            {label}
          </Button>
        ))}
      </nav>
      {notice && (
        <p className="red" role="alert">
          {notice}
        </p>
      )}
      {n === 0 ? (
        <div className="wvGrid">
          <div className="wvPanel">
            <PickRecords list={list} w={w} patch={patch} />
          </div>
          <div className="wvPaper">
            <label>
              어디에 쓸까요?
              <select
                className="field"
                value={w.target || ""}
                onChange={(e) => selectTarget(e.target.value || undefined)}
              >
                <option value="">질문과 메모로 새 글 쓰기</option>
                {w.target && !base && (
                  <option value={w.target}>
                    원고 없음 · 다른 원고를 선택하세요
                  </option>
                )}
                {drafts.map((d) => (
                  <option key={d.id} value={d.id}>
                    이어 쓰기 · {title(d).slice(0, 70)} · {when(d.time)}
                  </option>
                ))}
              </select>
            </label>
            {base && (
              <>
                <label>
                  문단을 넣을 위치
                  <select
                    className="field"
                    value={stale ? "stale" : (w.at ?? base.body.length)}
                    onChange={(e) =>
                      patch({
                        at: Number(e.target.value),
                        revision: bodyRevision(base.body),
                      })
                    }
                  >
                    {stale && (
                      <option value="stale" disabled>
                        원고가 바뀌었어요. 위치를 다시 고르세요.
                      </option>
                    )}
                    {points.map((p, i) => (
                      <option key={p.at} value={p.at}>
                        {i ? i + ". " : ""}
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>
                {context && !stale && <blockquote>{context}</blockquote>}
                {!!journal.studies?.[base.id]?.writingHistory?.length && (
                  <details>
                    <summary>지난번에 참고한 기록과 근거</summary>
                    {journal.studies[base.id].writingHistory!.map(
                      ({ time, work }) => (
                        <div key={time}>
                          <b>
                            {when(time)} · {work.focus}
                          </b>
                          {work.proof && (
                            <Button onClick={() => open(work.url)}>
                              {work.source || work.url}
                            </Button>
                          )}
                          <p>{work.quote}</p>
                          <Button
                            size="sm"
                            onClick={() =>
                              patch({
                                guide: undefined,
                                keys: [...new Set([...w.keys, ...work.keys])],
                              })
                            }
                          >
                            참고 기록 다시 선택
                          </Button>
                        </div>
                      ),
                    )}
                  </details>
                )}
              </>
            )}
            {!!relevantTopics.length && (
              <label>
                원고를 연결할 학습 주제
                <select
                  className="field"
                  value={w.topic ?? ""}
                  onChange={(e) =>
                    patch({
                      topic: e.target.value || undefined,
                      plan: undefined,
                    })
                  }
                >
                  <option value="">내 원고에만 저장</option>
                  {relevantTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <h2>
              {chosen.length
                ? "이번 글에서 답할 질문"
                : "어떤 기록에서 시작할까요?"}
            </h2>
            <small>
              고른 기록의 일부{two ? "와 이어 쓸 대목" : ""}를 글감 제안에 써요.
              보내기 전에 내용을 확인할 수 있어요.
            </small>
            <textarea
              className="field"
              aria-label="이번 글에서 답할 질문"
              rows={2}
              value={w.focus}
              onChange={(e) => patch({ focus: e.target.value })}
              placeholder={focus || "한 편에서 풀 질문 · 나중에 정해도 돼요"}
            />
            <div className="wvRow">
              <Advisor
                key={JSON.stringify([w.keys, w.target, w.at])}
                label="Advisor에게 글감 제안받기"
                prompt={chosen.length ? guideRequest(chosen, base, w.at) : ""}
                receive={(reply) => patch({ guide: parseGuide(reply) })}
              />
              <Button
                variant="primary"
                disabled={!chosen.length || !!stale || (two && !base)}
                onClick={() => jump(1)}
              >
                {two ? "내 말 다듬기" : "첫 문장 쓰기"}
                <ArrowRight />
              </Button>
            </div>
            {w.guide && (
              <div className="wvGuide">
                <small>Advisor의 제안</small>
                <h3>{w.guide.focus}</h3>
                {w.guide.later && <p>다음 글로 남겨 두기 · {w.guide.later}</p>}
                <Button
                  variant="outline"
                  onClick={() => patch({ focus: w.guide!.focus })}
                >
                  이 질문 선택
                </Button>
              </div>
            )}
            {chosen.length !== w.keys.length && (
              <small>
                지금 열 수 없는 기록이 있어요. 원본을 확인해 주세요.
              </small>
            )}
            <Selection
              chosen={chosen}
              remove={(key) =>
                patch({
                  guide: undefined,
                  keys: w.keys.filter((k) => k !== key),
                })
              }
              ask={(focus) => patch({ focus })}
            />
          </div>
        </div>
      ) : n === last ? (
        <div className="wvRead">
          <div className="wvRow">
            <small>
              {two ? "기존 원고에 추가할 내용 미리보기" : "새 글 미리보기"}
            </small>
            <label className="wvCheck">
              <input
                type="checkbox"
                checked={labels}
                onChange={(e) => setLabels(e.target.checked)}
              />
              문단별 출처 보기
            </label>
          </div>
          <h1>{base ? title(base) : w.title || "아직 제목이 없어요"}</h1>
          {labels ? (
            <>
              {base && (
                <div>
                  <small>기존 본문 · 변경 없음</small>
                  <Markdown body={base.body.slice(0, w.at)} id={base.id} />
                </div>
              )}
              {w.heading.trim() && <h2>{w.heading}</h2>}
              {sequence.map((p) => (
                <div className="wvReview" key={p}>
                  <div className="wvRow">
                    <span className={"wvTag " + p}>
                      {names[p]} ·{" "}
                      {p === "official"
                        ? w.confirmed
                          ? "원문 확인"
                          : "확인 전"
                        : p === "example"
                          ? "가정"
                          : "내 설명"}
                    </span>
                    <Button size="sm" onClick={() => jump(stepFor(p))}>
                      수정
                    </Button>
                  </div>
                  <Markdown body={sectionText(w, p)} showUrls />
                  {p === "official" && w.quote && (
                    <blockquote>{w.quote}</blockquote>
                  )}
                </div>
              ))}
              {base && w.at !== undefined && (
                <Markdown body={base.body.slice(w.at)} id={base.id} />
              )}
            </>
          ) : (
            <Markdown body={content.body} id={base?.id} showUrls />
          )}
          {issue && (
            <p role="alert" className="red">
              {issue}
            </p>
          )}
          <small>
            {two
              ? "추가 전 본문을 버전에 남겨요."
              : "내 원고에 Markdown 글 한 편을 만들어요."}{" "}
            대화, 검토 메모와 출처 표시는 자동으로 공개되지 않아요.
          </small>
          <div className="wvRow">
            <Button onClick={() => jump(n - 1)}>
              <ArrowLeft />
              돌아가기
            </Button>
            <Button
              variant="primary"
              disabled={!!issue}
              onClick={() => finish(w)}
            >
              <Check />
              {two ? "이 원고에 추가" : "내 원고에 비공개로 저장"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="wvGrid" key={n}>
          <div className="wvPanel">
            <div className="wvRow">
              <h2>{part === "official" ? "근거와 내 기록" : "내가 남긴 말"}</h2>
              <Button size="sm" onClick={() => jump(0)}>
                기록 바꾸기
              </Button>
            </div>
            {two && context && (
              <>
                <small>이어 쓸 대목 · {base?.title}</small>
                <blockquote>{context}</blockquote>
              </>
            )}
            {part === "official" && (
              <>
                <label>
                  공식 문서에서 확인할 주장
                  <textarea
                    className="field"
                    rows={3}
                    value={claim}
                    onChange={(e) => patch({ claim: e.target.value })}
                    placeholder="공개된 기술 용어나 확인할 주장만 적으세요."
                  />
                </label>
                <Advisor
                  label="공식 자료 찾아 대조하기"
                  research
                  prompt={claim.trim() ? runPrompt : ""}
                  receive={(findings) => patch({ findings })}
                />
                {w.findings && (
                  <div className="wvGuide">
                    <small>Advisor의 조사 · 원문 확인 전</small>
                    <Markdown
                      body={w.findings}
                      source={(url) => {
                        if (sourceUrl(url)) {
                          patch({ url, source: "", confirmed: false });
                        }
                        open(url);
                      }}
                      showUrls
                    />
                    <small>
                      링크를 열면 해당 주소가 출처 입력칸에 들어가요.
                    </small>
                  </div>
                )}
              </>
            )}
            {before.length > 0 && (
              <details>
                <summary>지금까지 쓴 문단 보기</summary>
                {before.map((p) => (
                  <p key={p}>{sectionText(w, p)}</p>
                ))}
              </details>
            )}
            <Selection
              chosen={chosen}
              insert={part === "official" ? undefined : insert}
              ask={
                part === "official" ? (claim) => patch({ claim }) : undefined
              }
            />
          </div>
          <div className="wvPaper">
            <small>{focus || "독자의 질문"}</small>
            <h1>{question}</h1>
            {part === "official" ? (
              <>
                <p>
                  문서가 설명한 사실이나 권고를 적고, 비용이나 적용 결과에 관한
                  내 추론은 견해에 남기세요.
                </p>
                {!!sources.length && (
                  <select
                    aria-label="저장한 참고 자료"
                    className="field"
                    value=""
                    onChange={(e) => {
                      const src = sources[Number(e.target.value)];
                      if (src)
                        patch({
                          url: src.url,
                          source: src.title,
                          confirmed: false,
                        });
                    }}
                  >
                    <option value="" disabled>
                      저장한 참고 자료에서 선택
                    </option>
                    {sources.map((src, i) => (
                      <option key={i} value={i}>
                        {src.title}
                      </option>
                    ))}
                  </select>
                )}
                <div className="wvRow">
                  <input
                    className="field"
                    type="url"
                    aria-label="공식 문서 주소"
                    placeholder="https://…"
                    value={w.url}
                    onChange={(e) =>
                      patch({ url: e.target.value, confirmed: false })
                    }
                  />
                  <Button
                    variant="outline"
                    onClick={() => open(w.url)}
                    disabled={!sourceUrl(w.url)}
                  >
                    <BookOpen />
                    원문 열기
                  </Button>
                </div>
                <input
                  className="field"
                  aria-label="출처 이름"
                  placeholder="기관 또는 문서 이름"
                  value={w.source}
                  onChange={(e) =>
                    patch({ source: e.target.value, confirmed: false })
                  }
                />
                <textarea
                  className="field"
                  aria-label="대조할 원문"
                  placeholder="대조할 원문 구절 · 비공개"
                  rows={2}
                  value={w.quote}
                  onChange={(e) =>
                    patch({ quote: e.target.value, confirmed: false })
                  }
                />
              </>
            ) : (
              <>
                {before.length > 0 && (
                  <div className="wvGuide">
                    <small>앞 문단의 끝</small>
                    <p>{w.sections[before.at(-1)!].slice(-200)}</p>
                  </div>
                )}
                <small>
                  기록의 일부를 선택해 넣거나 동료에게 답하듯 적어 보세요. 이
                  문장이 원고에 들어갑니다.
                </small>
              </>
            )}
            <label>
              {names[part]}
              <textarea
                className="field wvText"
                rows={5}
                placeholder={
                  part === "official"
                    ? "출처와 적용 범위를 밝혀 내 말로 설명하세요."
                    : "여기서부터 직접 써 보세요."
                }
                value={text}
                onChange={(e) => edit(part, e.target.value)}
              />
            </label>
            {part === "official" ? (
              <>
                <label className="wvCheck">
                  <input
                    type="checkbox"
                    checked={w.proof}
                    onChange={(e) => patch({ proof: e.target.checked })}
                  />
                  공식 설명과 출처를 본문에 넣기
                </label>
                {w.proof && (
                  <label className="wvCheck">
                    <input
                      type="checkbox"
                      checked={w.confirmed}
                      disabled={!sourceUrl(w.url) || !text.trim()}
                      onChange={(e) => patch({ confirmed: e.target.checked })}
                    />
                    원문에서 이 설명과 적용 범위를 확인했어요
                  </label>
                )}
                {!w.proof && (
                  <small>확인 전에는 공식 설명을 빼고 진행할 수 있어요.</small>
                )}
              </>
            ) : (
              <>
                <Advisor
                  label="내 문장 다듬기 제안"
                  prompt={text.trim() ? runPrompt : ""}
                  receive={setSuggest}
                />
                {suggest && (
                  <div className="wvGuide">
                    <small>
                      Advisor 윤문 제안 · 의미가 유지되는지 확인하세요.
                    </small>
                    <p>{suggest}</p>
                    <Button
                      onClick={() => {
                        edit(part, suggest);
                        setSuggest(text);
                      }}
                    >
                      이 표현으로 바꾸기
                    </Button>
                  </div>
                )}
              </>
            )}
            {n === last - 1 && (
              <>
                <label className="wvCheck">
                  <input
                    type="checkbox"
                    checked={w.example}
                    onChange={(e) => patch({ example: e.target.checked })}
                  />
                  가정이나 계산 예시도 넣기
                </label>
                {w.example && (
                  <label>
                    가정과 예시
                    <textarea
                      className="field"
                      rows={3}
                      placeholder="실측값과 구별되도록 가정을 본문에 밝혀 주세요."
                      value={w.sections.example}
                      onChange={(e) => edit("example", e.target.value)}
                    />
                  </label>
                )}
                {two ? (
                  <label>
                    새 소제목 · 선택
                    <input
                      className="field"
                      value={w.heading}
                      onChange={(e) => patch({ heading: e.target.value })}
                    />
                  </label>
                ) : (
                  <label>
                    이제 제목 붙이기
                    <input
                      className="field"
                      placeholder="이 글에서 무엇에 답했나요?"
                      value={w.title}
                      onChange={(e) => patch({ title: e.target.value })}
                    />
                  </label>
                )}
                {!two && (
                  <div className="wvGuide">
                    {focus && (
                      <Button size="sm" onClick={() => patch({ title: focus })}>
                        글의 질문을 제목으로 쓰기
                      </Button>
                    )}
                    <Advisor
                      label="작성한 내용으로 제목 제안받기"
                      prompt={
                        text.trim()
                          ? "작성자가 쓴 다음 내용에서 독자가 답을 얻는 질문을 찾아 제목 하나만 제안해. 결론을 과장하지 말고 제목만 한 줄로 응답해.\n" +
                            content.body.slice(0, 3700)
                          : ""
                      }
                      receive={setTitleIdea}
                    />
                    {titleIdea && (
                      <>
                        <p>{titleIdea}</p>
                        <Button
                          size="sm"
                          onClick={() =>
                            patch({ title: titleIdea.split("\n")[0] })
                          }
                        >
                          제안한 제목 사용
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </>
            )}
            <div className="wvRow">
              <Button onClick={() => jump(n - 1)}>
                <ArrowLeft />
                이전
              </Button>
              <Button variant="primary" onClick={() => jump(n + 1)}>
                {steps[n + 1]}
                <ArrowRight />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
