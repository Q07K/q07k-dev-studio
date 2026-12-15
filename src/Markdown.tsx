import ReactMarkdown from "react-markdown";
import gfm from "remark-gfm";
import { ArtworkImage } from "./BlogDialog";

export function Markdown({
  body,
  id,
  showUrls,
  source,
}: {
  body: string;
  id?: string;
  showUrls?: boolean;
  source?: (url: string) => void;
}) {
  return (
    <article className="prose">
      <ReactMarkdown
        remarkPlugins={[gfm]}
        components={{
          a: ({ children, href }) => (
            <span className="link">
              {source && href?.startsWith("https://") ? (
                <button
                  className="underline text-left"
                  onClick={() => source(href)}
                >
                  {children} ↗
                </button>
              ) : (
                children
              )}
              {showUrls &&
                href?.startsWith("https://") &&
                String(children) !== href && (
                  <small className="sourceUrl">{href}</small>
                )}
            </span>
          ),
          img: ({ alt, src }) =>
            id &&
            typeof src === "string" &&
            /^\/assets\/studio-[a-f0-9]{64}\.png$/.test(src) ? (
              <ArtworkImage
                id={id}
                name={src.slice(8)}
                alt={alt || "본문 그림"}
              />
            ) : (
              <span className="imageAlt">{alt || "첨부 이미지"}</span>
            ),
        }}
      >
        {body}
      </ReactMarkdown>
    </article>
  );
}
