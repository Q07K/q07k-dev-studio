import { GFM, parser, type MarkdownConfig } from "@lezer/markdown";
import { StateEffect, type Text } from "@codemirror/state";

// Keep rendering, Enter/Backspace and block handles on the same boundaries.
export const blockMarkers: MarkdownConfig = {
  parseBlock: [
    {
      name: "StudioBlockMarkers",
      before: "Blockquote",
      parse(cx, line) {
        const text = line.text.slice(line.pos);
        if (
          !/^(?:\d{1,9}[.)]|[-+*]|#{1,4})$/.test(text) &&
          // The slash menu supports H1–H4. Keep deeper headings as prose.
          !/^#{5,6}(?:[ \t]|$)/.test(text) &&
          !/^>(?![ \t])/.test(text)
        )
          return false;
        const start = cx.lineStart + line.pos;
        cx.addElement(
          cx.elt(
            "Paragraph",
            start,
            start + text.length,
            cx.parser.parseInline(text, start),
          ),
        );
        cx.nextLine();
        return true;
      },
      // A single dash must not turn the preceding paragraph into a Setext
      // heading. Empty list items also need to interrupt that paragraph.
      endLeaf(_cx, line) {
        return /^(?:- *|(?:[+*]|1[.)]) +)$/.test(line.text.slice(line.pos));
      },
    },
  ],
};

const markdown = parser.configure([GFM, blockMarkers]);

// Use the same Markdown nodes for editor previews and Advisor attachments.
export function* studioImages(body: string, tree = markdown.parse(body)) {
  for (const match of body.matchAll(
    /!\[([^\]\n]*)\]\(\/assets\/(studio-[a-f0-9]{64}\.png)\)/g,
  )) {
    const from = match.index,
      to = from + match[0].length;
    const node = tree.resolveInner(from + 1, 1);
    const image = node.name === "Image" ? node : node.parent;
    if (image?.name === "Image" && image.from === from && image.to === to)
      yield { from, to, name: match[2], alt: match[1] };
  }
}

export function manuscriptImages(body: string) {
  if (!body.includes("/assets/studio-")) return [];
  return [...new Set(Array.from(studioImages(body), (image) => image.name))];
}

export type Block = { from: number; to: number; kind: string };
// A reorder replaces the entire span in CodeMirror. Preserve which block
// went where, including when two blocks have identical contents.
export const movedBlocks =
  StateEffect.define<{ from: number; to: number; dest: number }[]>();

// Logical lines are independent. Keep structural Markdown together, including
// nested children and blank lines inside fenced code.
export function documentBlocks(doc: Text) {
  const blocks: Block[] = [];
  const tree = markdown.parse(doc.toString());
  function group(from: number, to: number, kind: string) {
    blocks.push({ from: doc.lineAt(from).from, to: doc.lineAt(to).to, kind });
  }
  for (let node = tree.topNode.firstChild; node; node = node.nextSibling) {
    if (node.name === "BulletList" || node.name === "OrderedList") {
      // An unfinished marker can follow a list item as a plain paragraph.
      for (let item = node.firstChild; item; item = item.nextSibling)
        group(
          item.from,
          item.to,
          item.name === "ListItem" ? node.name : item.name,
        );
    } else if (node.name === "Paragraph") {
      const last = doc.lineAt(node.to).number;
      for (let n = doc.lineAt(node.from).number; n <= last; n++) {
        const line = doc.line(n);
        blocks.push({ from: line.from, to: line.to, kind: node.name });
      }
    } else group(node.from, node.to, node.name);
  }
  return blocks;
}

export function blockIndex(blocks: Block[], at: number) {
  return blocks.findIndex((b) => b.from <= at && at <= b.to);
}

// Reorder only the affected span. Leave the blank lines between slots intact.
export function moveBlock(
  doc: Text,
  blocks: Block[],
  source: number,
  target: number,
  at: number,
) {
  if (!blocks[source] || !blocks[target] || source === target) return;
  const first = Math.min(source, target),
    last = Math.max(source, target);
  const segment = blocks.slice(first, last + 1);
  const order = [...segment];
  if (source < target) order.push(order.shift()!);
  else order.unshift(order.pop()!);
  // GFM treats unseparated text after a table, quote or list as a continuation.
  function separate(
    left: Block | undefined,
    right: Block | undefined,
    gap: string,
  ) {
    if (!left || !right || gap !== "\n") return gap;
    const list = left.kind.endsWith("List") || right.kind.endsWith("List");
    return left.kind === "Table" ||
      right.kind === "Table" ||
      left.kind === "Blockquote" ||
      (list && left.kind !== right.kind)
      ? "\n\n"
      : gap;
  }
  let insert = "",
    anchor = segment[0].from;
  const moves = [];
  if (first && segment[0].from === blocks[first - 1].to + 1)
    insert = separate(blocks[first - 1], order[0], "\n").slice(1);
  for (const [i, block] of order.entries()) {
    if (i)
      insert += separate(
        order[i - 1],
        block,
        doc.sliceString(segment[i - 1].to, segment[i].from),
      );
    moves.push({
      from: block.from,
      to: block.to,
      dest: segment[0].from + insert.length,
    });
    if (block === blocks[source])
      anchor +=
        insert.length +
        Math.min(block.to - block.from, Math.max(0, at - block.from));
    insert += doc.sliceString(block.from, block.to);
  }
  if (blocks[last + 1]?.from === blocks[last].to + 1)
    insert += separate(order.at(-1), blocks[last + 1], "\n").slice(1);
  return {
    changes: { from: segment[0].from, to: segment.at(-1)!.to, insert },
    effects: movedBlocks.of(moves),
    selection: { anchor },
  };
}

export const prefixes = {
  text: "",
  h1: "# ",
  h2: "## ",
  h3: "### ",
  h4: "#### ",
  bullet: "- ",
  number: "1. ",
  task: "- [ ] ",
  quote: "> ",
};
export type Kind =
  keyof typeof prefixes | "code" | "table" | "divider" | "image";
export function applyBlock(doc: Text, at: number, kind: Kind, slash = false) {
  const line = doc.lineAt(at);
  const blocks = documentBlocks(doc);
  const block = blocks[blockIndex(blocks, at)];
  const grouped = block && (block.to > line.to || block.from < line.from);
  const original = slash
    ? line.text.slice(0, at - line.from) + line.text.slice(at - line.from + 1)
    : line.text;
  let from = line.from,
    to = line.to,
    insert = "",
    offset = 0;
  if (kind === "image") {
    const end = grouped ? block.to : line.to;
    return {
      changes: slash ? { from: at, to: at + 1, insert: "" } : undefined,
      selection: { anchor: end - Number(slash) },
    };
  }
  const standalone = kind === "table" || kind === "divider";
  const below = grouped || (original.trim() && standalone);
  let content = original;
  if (below) {
    from = to = block?.to ?? line.to;
    insert = "\n\n";
    content = "";
  }
  if (kind === "table") {
    if (!below && from && doc.line(line.number - 1).text.trim()) insert += "\n";
    offset = insert.length + 2;
    insert += "| 항목 | 내용 |\n| --- | --- |\n|  |  |\n";
  } else if (kind === "divider") {
    insert += "***\n";
    offset = insert.length;
  } else if (kind === "code") {
    const fence = content.includes("```") ? "~~~" : "```";
    insert += fence + "\n" + content;
    offset = insert.length;
    insert += "\n" + fence;
  } else {
    const match =
      /^([ \t]*)(?:#{1,4}[ \t]+|[-+*][ \t]+(?:\[[ xX]\][ \t]+)?|\d+[.)][ \t]+|>[ \t]?)/.exec(
        content,
      );
    const indent = match?.[1] ?? content.match(/^\s*/)?.[0] ?? "";
    insert +=
      indent +
      prefixes[kind] +
      content.slice(match?.[0].length ?? indent.length);
    offset = insert.length;
    if (
      to < doc.length &&
      ["bullet", "task", "number", "quote"].includes(kind)
    ) {
      const next = doc.lineAt(to + 1).text;
      if (next.trim() && !/^\s*(?:[-+*] |\d+[.)] |>)/.test(next))
        insert += "\n";
    }
  }
  const changes =
    below && slash
      ? [
          { from: at, to: at + 1, insert: "" },
          { from, to, insert },
        ]
      : { from, to, insert };
  return {
    changes,
    selection: { anchor: from + offset - Number(!!below && slash) },
  };
}
