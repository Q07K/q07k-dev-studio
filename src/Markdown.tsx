import ReactMarkdown from "react-markdown";
import gfm from "remark-gfm";
import { ArtworkImage } from "./BlogDialog";

export function Markdown({
  body,
  id,
  showUrls,
}: {
  body: string;
  id?: string;
  showUrls?: boolean;
}) {
  return (
    <article className="prose">
      <ReactMarkdown
        remarkPlugins={[gfm]}
        components={{
          a: ({ children, href }) => (
            <span className="link">
              {children}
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
