import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { TopicContext } from "./TopicWorkspace";
import {
  articleName,
  patchArticle,
  readyDraft,
  toggleReadingLink,
  type Article,
} from "./topics";
import { articleMapLayout, cardWidth, cardHeight } from "./articleMapLayout";
import { ArrowRight, Minus, Network, Plus, Undo2, Link2 } from "./icons";
import { Button } from "./ui";
import "./articleMap.css";

const number = (i: number) => String(i + 1).padStart(2, "0");
type Undo = { id: string; links: Article["links"] };
export function ArticleMap({
  ctx,
  selected,
}: {
  ctx: TopicContext;
  selected?: Article;
}) {
  const { t, drafts, nav, change } = ctx;
  const { plans } = t;
  const graph = useMemo(() => articleMapLayout(plans), [plans]);
  const [incoming, setIncoming] = useState(false);
  const [undo, remember] = useState<Undo[]>([]);
  const [feedback, report] = useState("");
  const [zoom, setZoom] = useState<number>();
  const viewport = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const [area, resize] = useState({ w: 0, h: 0 });
  const marker = useId().replace(/[^a-z0-9]/gi, "");
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const observer = new ResizeObserver(() =>
      resize({ w: el.clientWidth, h: el.clientHeight }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [!!selected]);
  const fit = Math.min(1.15, area.w / graph.width, area.h / graph.height);
  const scale = zoom ?? fit;
  useLayoutEffect(() => {
    const view = viewport.current,
      active = board.current?.querySelector<HTMLElement>(
        '[aria-pressed="true"]',
      );
    if (!view || !active) return;
    const rect = active.getBoundingClientRect(),
      bounds = view.getBoundingClientRect();
    if (rect.left < bounds.left || rect.right > bounds.right)
      view.scrollLeft +=
        (rect.left + rect.right - bounds.left - bounds.right) / 2;
    if (rect.top < bounds.top || rect.bottom > bounds.bottom)
      view.scrollTop +=
        (rect.top + rect.bottom - bounds.top - bounds.bottom) / 2;
  }, [selected?.id, scale, graph, area]);
  const name = (p: Article) => articleName(p, drafts) || "제목 없는 글";
  if (!selected)
    return (
      <div className="topicPaper mapEmpty">
        <Network />
        <h2>글 후보를 먼저 만들어 보세요</h2>
        <p>두 편 이상이면 원고를 쓰기 전에도 읽는 순서를 연결할 수 있어요.</p>
        <Button variant="primary" onClick={() => nav("plan")}>
          글로 엮기
          <ArrowRight />
        </Button>
      </div>
    );
  const chosen = plans.indexOf(selected);
  const from = new Set(
    plans
      .filter((p) => p.links.some((l) => l.target === selected.id))
      .map((p) => p.id),
  );
  const to = new Set(selected.links.map((l) => l.target));
  function toggle(source: Article, target: Article) {
    const exists = source.links.some((l) => l.target === target.id);
    remember((old) => [
      ...old.slice(-49),
      { id: source.id, links: source.links },
    ]);
    change((a) => toggleReadingLink(a, source.id, { target: target.id }));
    report(
      number(plans.indexOf(source)) +
        " → " +
        number(plans.indexOf(target)) +
        (exists ? " 연결 해제" : " 연결 추가"),
    );
  }
  return (
    <section className="topicPaper articleMap" aria-label="글 관계도">
      <div className="mapToolbar">
        <h2>
          <Network />글 {plans.length}편{" "}
          <span>연결 {graph.paths.length}개</span>
        </h2>
        <div className="mapLegend">
          <span>들어오는 연결</span>
          <span>나가는 연결</span>
        </div>
        <div className="mapZoom">
          <Button
            size="icon"
            aria-label="관계도 축소"
            title="축소"
            disabled={scale <= Math.min(0.25, fit)}
            onClick={() => setZoom(Math.max(Math.min(0.25, fit), scale - 0.15))}
          >
            <Minus />
          </Button>
          <Button
            size="sm"
            title="전체를 화면에 맞추기"
            onClick={() => setZoom(undefined)}
          >
            전체 보기
          </Button>
          <Button
            size="icon"
            aria-label="관계도 확대"
            title="확대"
            disabled={scale >= 2}
            onClick={() => setZoom(Math.min(2, scale + 0.15))}
          >
            <Plus />
          </Button>
        </div>
      </div>
      <div ref={viewport} className="mapViewport">
        <div
          className="mapFit"
          style={{
            width: Math.ceil(graph.width * scale),
            height: Math.ceil(graph.height * scale),
          }}
        >
          <div
            ref={board}
            className="mapBoard"
            style={{
              width: graph.width,
              height: graph.height,
              transform: "scale(" + scale + ")",
            }}
          >
            <svg aria-hidden="true" width={graph.width} height={graph.height}>
              <defs>
                {["in", "out", "rest"].map((tone) => (
                  <marker
                    key={tone}
                    id={marker + tone}
                    markerWidth={10}
                    markerHeight={10}
                    refX={9}
                    refY={5}
                    orient="auto"
                    markerUnits="userSpaceOnUse"
                  >
                    <path
                      className={"mapArrow " + tone}
                      d="M0 0 L10 5 L0 10 Z"
                    />
                  </marker>
                ))}
              </defs>
              {graph.paths.map(({ source, target, path }) => {
                const tone =
                  source === selected.id
                    ? "out"
                    : target === selected.id
                      ? "in"
                      : "rest";
                return (
                  <path
                    className={"mapLine " + tone}
                    key={source + ":" + target}
                    d={path}
                    markerEnd={"url(#" + marker + tone + ")"}
                  />
                );
              })}
            </svg>
            {graph.cards.map((c) => {
              const p = plans[c.index],
                d = readyDraft(p, drafts);
              return (
                <button
                  key={c.id}
                  className="mapCard"
                  aria-pressed={p === selected}
                  title={name(p)}
                  aria-label={number(c.index) + " " + name(p)}
                  style={{
                    left: c.x,
                    top: c.y,
                    width: cardWidth,
                    height: cardHeight,
                  }}
                  onClick={() => change((a) => ({ ...a, plan: c.id }))}
                >
                  <span>
                    <b>{number(c.index)}</b>
                    {!p.draft
                      ? "글 후보"
                      : !d
                        ? "원고 없음"
                        : d.blog?.published
                          ? "발행함"
                          : "원고"}
                    <small>{p.refs.length}개 질문</small>
                  </span>
                  <strong>{name(p)}</strong>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="mapEdit">
        <div className="mapSelection">
          <small>선택한 글 · {number(chosen)}</small>
          <h3 title={name(selected)}>{name(selected)}</h3>
          <Button
            size="sm"
            variant="outline"
            onClick={() => nav("plan", selected.id)}
          >
            글 후보 열기
            <ArrowRight />
          </Button>
        </div>
        <div className="mapLinks">
          <div className="mapOptions">
            <Button
              size="sm"
              aria-pressed={!incoming}
              onClick={() => setIncoming(false)}
            >
              이 글에서 출발 · {to.size}
            </Button>
            <Button
              size="sm"
              aria-pressed={incoming}
              onClick={() => setIncoming(true)}
            >
              이 글로 도착 · {from.size}
            </Button>
            <Button
              size="sm"
              className="mapUndo"
              disabled={!undo.length}
              title="관계도에서 바꾼 마지막 연결 되돌리기"
              onClick={() => {
                const prior = undo.at(-1);
                if (!prior) return;
                change((a) =>
                  patchArticle(a, prior.id, { links: prior.links }),
                );
                remember((old) => old.slice(0, -1));
                report("연결 변경을 되돌렸어요.");
              }}
            >
              <Undo2 />
              되돌리기
            </Button>
          </div>
          {plans.length < 2 ? (
            <p>글로 엮기에서 다른 글 후보를 추가하세요.</p>
          ) : (
            <>
              <p>
                {incoming
                  ? "이 글로 이어지는 이전 글을"
                  : "이 글 다음에 읽을 글을"}{" "}
                체크하세요. <span role="status">{feedback}</span>
              </p>
              <div className="mapChoices" key={selected.id + incoming}>
                {plans.map((p, i) => {
                  if (p.id === selected.id) return null;
                  const [source, target] = incoming
                    ? [p, selected]
                    : [selected, p];
                  const link = source.links.find((l) => l.target === target.id);
                  const route =
                    number(incoming ? i : chosen) +
                    " → " +
                    number(incoming ? chosen : i);
                  return (
                    <label
                      key={p.id}
                      title={
                        route +
                        " · " +
                        name(p) +
                        (link?.passage ? " · 연결 구절: " + link.passage : "")
                      }
                    >
                      <input
                        type="checkbox"
                        checked={!!link}
                        aria-label={route + " " + name(p)}
                        onChange={() => toggle(source, target)}
                      />
                      <b>{number(i)}</b>
                      <span>{name(p)}</span>
                      {link?.passage && (
                        <small>
                          <Link2 />
                          문단
                        </small>
                      )}
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
