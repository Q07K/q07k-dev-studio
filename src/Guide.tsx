import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import ReactMarkdown, { type Components } from "react-markdown";
import gfm from "remark-gfm";
import { ArrowLeft, ArrowRight, CircleHelp, Copy, X, BookOpen } from "./icons";
import { Button } from "./ui";
import { splitGuide, type Chapter } from "./guideModel";
import markdown from "./guide/studio.md?raw";
import "./guide.css";

const pages = splitGuide(markdown);
// Only URLs are bundled here. The browser loads images for the open chapter.
const images = import.meta.glob<string>("./guide/*.png", {
  eager: true,
  import: "default",
});

export function guideShortcut() {
  const modal = document.querySelector("dialog[open]");
  if (document.querySelector(".guideDialog[open]")) return;
  (modal ?? document)
    .querySelector<HTMLButtonElement>("button[data-guide]")
    ?.click();
}

export function GuideButton({
  chapter,
  settings = false,
  section = 0,
}: {
  chapter: Chapter;
  settings?: boolean;
  section?: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        data-guide={chapter}
        className="guideButton"
        aria-label="사용 가이드"
        title={
          settings
            ? "사용 가이드 (F1)"
            : "사용 가이드 · " +
              pages.find((p) => p.id === chapter)?.title +
              " (F1)"
        }
        aria-haspopup="dialog"
        aria-keyshortcuts="F1"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen(true)}
      >
        <CircleHelp />
        <span>사용 가이드</span>
        {settings && <kbd>F1</kbd>}
      </button>
      {open &&
        createPortal(
          <GuideDialog
            initial={chapter}
            section={section}
            close={() => setOpen(false)}
          />,
          document.body,
        )}
    </>
  );
}

function GuideSample({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState("");
  const pre = useRef<HTMLPreElement>(null);
  async function copy() {
    const el = pre.current;
    if (!el) return;
    try {
      await navigator.clipboard.writeText(el.textContent.trim());
      setCopied("복사했어요. 첫 질문 칸에 붙여 넣으세요.");
    } catch {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      setCopied("선택한 질문을 Ctrl+C로 복사하세요.");
    }
  }
  return (
    <div className="guideSample">
      <pre ref={pre}>{children}</pre>
      <div className="guideLinks">
        <Button variant="outline" size="sm" onClick={copy}>
          <Copy />
          질문 4개 복사
        </Button>
        <small role="status">{copied}</small>
      </div>
    </div>
  );
}

function GuideDialog({
  initial,
  section,
  close,
}: {
  initial: Chapter;
  section: number;
  close: () => void;
}) {
  const [selected, select] = useState(initial);
  const [zoom, showImage] = useState<{ src: string; alt: string }>();
  const [full, setFull] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const zoomClose = useRef<HTMLButtonElement>(null);
  const index = pages.findIndex((p) => p.id === selected),
    page = pages[index];
  const enter = (id: Chapter) => {
    select(id);
    if (body.current) body.current.scrollTop = 0;
  };
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useLayoutEffect(() => {
    const el = body.current!;
    el.scrollTop = 0;
    if (selected === initial && section > 0) {
      el.querySelectorAll("h3")[section]?.scrollIntoView({ block: "start" });
    }
    el.focus({ preventScroll: true });
  }, [selected, initial, section]);
  useLayoutEffect(() => {
    if (zoom) zoomClose.current?.focus();
    else trigger.current?.focus({ preventScroll: true });
  }, [zoom]);
  const dismiss = () => {
    if (zoom) showImage(undefined);
    else close();
  };
  const components = useMemo<Components>(
    () => ({
      pre: GuideSample,
      img: ({ alt, src }) => {
        const url =
          typeof src === "string" &&
          images["./guide/" + src.replace(/^\.\//, "")];
        if (!url) return alt;
        return (
          <span className="guidePicture">
            <button
              type="button"
              onClick={(e) => {
                trigger.current = e.currentTarget;
                setFull(false);
                showImage({ src: url, alt: alt ?? "" });
              }}
              aria-label={"화면 확대 · " + alt}
            >
              <img width={1920} height={1296} src={url} alt={alt} />
            </button>
            <span>{alt}</span>
          </span>
        );
      },
    }),
    [],
  );
  return (
    <dialog
      className="guideDialog"
      aria-label="Studio 사용 가이드"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        dismiss();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") e.stopPropagation();
      }}
    >
      <div className="guideLayout" hidden={!!zoom}>
        <header>
          <BookOpen />
          <strong>사용 가이드</strong>
          <span className="guideSpace" />
          {initial !== "intro" && selected !== initial && (
            <Button size="sm" onClick={() => enter(initial)}>
              현재 화면 도움말
            </Button>
          )}
          <Button size="sm" onClick={() => enter("help")}>
            막혔을 때
          </Button>
          <Button
            size="icon"
            aria-label="가이드 닫기"
            title="가이드 닫기 (Esc)"
            onClick={close}
          >
            <X />
          </Button>
        </header>
        <nav aria-label="사용 가이드 목차">
          {pages.map(({ id, title }, i) => (
            <button
              key={id}
              aria-current={selected === id ? "page" : undefined}
              onClick={() => enter(id)}
            >
              {i ? <span>{String(i).padStart(2, "0")}</span> : <BookOpen />}
              {title}
            </button>
          ))}
        </nav>
        <article ref={body} tabIndex={-1} aria-label={page.title}>
          <div className="guidePage" key={selected}>
            <small>
              {!index
                ? "Studio 사용 가이드"
                : String(index).padStart(2, "0") + " / 10"}
              {initial === selected && index > 0 ? "　·　현재 화면 도움말" : ""}
            </small>
            <h2>{index ? page.title : "질문 하나에서 두 편의 글까지"}</h2>
            {selected === "intro" && (
              <div className="guideLinks">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => enter("start")}
                >
                  새 주제로 시작
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => enter("resume")}
                >
                  기존 원고 이어가기
                </Button>
              </div>
            )}
            <ReactMarkdown remarkPlugins={[gfm]} components={components}>
              {page.text}
            </ReactMarkdown>
            <footer>
              {index > 0 && (
                <Button size="sm" onClick={() => enter(pages[index - 1].id)}>
                  <ArrowLeft />
                  이전
                </Button>
              )}
              {index < pages.length - 1 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => enter(pages[index + 1].id)}
                >
                  {pages[index + 1].title}
                  <ArrowRight />
                </Button>
              )}
            </footer>
          </div>
        </article>
      </div>
      {zoom && (
        <div className="guideZoom">
          <header>
            <strong className="guideSpace">{zoom.alt}</strong>
            <Button variant="outline" size="sm" onClick={() => setFull(!full)}>
              {full ? "화면에 맞추기" : "원본 크기"}
            </Button>
            <button
              ref={zoomClose}
              onClick={dismiss}
              aria-label="확대 화면 닫기"
            >
              <X />
            </button>
          </header>
          <div className={full ? "actual" : ""}>
            <img onClick={() => setFull(!full)} src={zoom.src} alt={zoom.alt} />
          </div>
        </div>
      )}
    </dialog>
  );
}
