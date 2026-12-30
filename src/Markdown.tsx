import ReactMarkdown from "react-markdown";
import { memo } from "react";
import gfm from "remark-gfm";
import math from "remark-math";
import katex from "rehype-katex";
import "katex/dist/katex.min.css";
import { mathDelimiters } from "./math.ts";
import { chatMarkdown } from "./chatMarkdown.ts";
import { ArtworkImage } from "./BlogDialog";

export const Markdown = memo(function Markdown({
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
        remarkPlugins={source ? [gfm, math] : [gfm]}
        rehypePlugins={
          source
            ? [
                [
                  katex,
                  {
                    trust: false,
                    strict: "ignore",
                    maxExpand: 500,
                    maxSize: 10,
                  },
                ],
              ]
            : []
        }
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
        {source ? chatMarkdown(mathDelimiters(body)) : body}
      </ReactMarkdown>
    </article>
  );
});
