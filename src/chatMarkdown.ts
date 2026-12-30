import {
  GFM,
  InlineContext,
  parser,
  type MarkdownConfig,
} from "@lezer/markdown";

// CommonMark treats the stars in **컬럼(Column Storage)**가 as an opener.
// Allow a closing pair before a Korean particle, including after punctuation.
const particle = /[가-힣]/;
const punctuation = /[\p{P}\p{S}]/u;
export const koreanEmphasis: MarkdownConfig = {
  parseInline: [
    {
      name: "KoreanEmphasis",
      before: "Emphasis",
      parse(cx, next, at) {
        if (
          next !== 42 ||
          cx.char(at + 1) !== 42 ||
          !particle.test(cx.slice(at + 2, at + 3)) ||
          !punctuation.test(cx.slice(at - 1, at))
        )
          return -1;
        return cx.addDelimiter(
          InlineContext.emphasisAsterisk,
          at,
          at + 2,
          true,
          true,
        );
      },
    },
  ],
};

const chatParser = parser.configure([GFM, koreanEmphasis]);

export function chatMarkdown(text: string) {
  if (!/[\p{P}\p{S}]\*\*[가-힣]/u.test(text)) return text;
  // Give remark the same boundary using a character reference. Only touch
  // parsed closing marks, leaving code, escapes and the stored text intact.
  const parts: string[] = [];
  let start = 0;
  chatParser.parse(text).iterate({
    enter({ name, from, to, node }) {
      if (
        name === "EmphasisMark" &&
        text.slice(from, to) === "**" &&
        node.parent?.to === to &&
        particle.test(text[to] ?? "") &&
        punctuation.test(text[to - 3])
      ) {
        parts.push(text.slice(start, to), "&#" + text.charCodeAt(to) + ";");
        start = to + 1;
      }
    },
  });
  return parts.join("") + text.slice(start);
}
