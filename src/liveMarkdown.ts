import {
  StateField,
  EditorState,
  StateEffect,
  Prec,
  type TransactionSpec,
  type Range,
} from "@codemirror/state";
import { Decoration, EditorView, WidgetType, keymap } from "@codemirror/view";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { syntaxTree } from "@codemirror/language";
import { blockMarkers } from "./blocks.ts";
import { koreanEmphasis } from "./chatMarkdown.ts";
import { listKeys, orderedLabel } from "./listEditing.ts";

// Content stays in CodeMirror. Only punctuation and the task control are widgets.
class Marker extends WidgetType {
  readonly kind: string;
  readonly label: string;
  constructor(kind: string, label = "") {
    super();
    this.kind = kind;
    this.label = label;
  }
  eq(w: Marker) {
    return this.kind === w.kind && this.label === w.label;
  }
  toDOM(view: EditorView) {
    if (this.kind === "task") {
      const input = document.createElement("input");
      input.type = "checkbox";
      input.className = "mdTask";
      input.checked = this.label === "x";
      input.setAttribute(
        "aria-label",
        input.checked ? "완료 취소" : "할 일 완료",
      );
      input.onmousedown = (e) => e.preventDefault();
      input.onchange = () => {
        const pos = view.posAtDOM(input);
        const text = view.state.doc.lineAt(pos).text;
        const match = /^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]/.exec(text);
        if (!match) return;
        const from = view.state.doc.lineAt(pos).from + match[0].length - 2;
        view.dispatch({
          changes: { from, to: from + 1, insert: input.checked ? "x" : " " },
          userEvent: "input",
        });
        view.focus();
      };
      return input;
    }
    const el = document.createElement("span");
    el.className = "mdMarker " + this.kind;
    if (this.kind === "mdBullet" && !this.label.endsWith(".")) {
      const shape = document.createElement("span");
      shape.className = "mdBulletShape";
      shape.textContent = this.label;
      el.append(shape);
    } else el.textContent = this.label;
    return el;
  }
}

const inline: Record<string, string> = {
  StrongEmphasis: "mdBold",
  Emphasis: "mdItalic",
  Strikethrough: "mdStrike",
  InlineCode: "mdInlineCode",
};

export function handleMarkdownLink(
  event: MouseEvent,
  view: EditorView,
  source: (url: string) => void,
) {
  const link = (event.target as HTMLElement).closest<HTMLElement>(
    ".mdLink",
  )?.dataset;
  if (event.altKey && link?.editUrl && link.urlEnd) {
    view.dispatch({
      selection: { anchor: Number(link.editUrl), head: Number(link.urlEnd) },
    });
    view.focus();
    return true;
  }
  if (link?.sourceUrl && (event.ctrlKey || event.metaKey)) {
    source(link.sourceUrl);
    return true;
  }
  return false;
}

function editingUrl(state: EditorState) {
  const { from } = state.selection.main;
  const node = syntaxTree(state).resolveInner(from, 1);
  if (node.name === "URL" && node.parent?.name === "Link") return node.from;
  const previous = syntaxTree(state).resolveInner(from, -1);
  return previous.name === "URL" && previous.parent?.name === "Link"
    ? previous.from
    : -1;
}

export function renderMarkdown(state: EditorState) {
  const { doc } = state;
  const drawing: Range<Decoration>[] = [],
    hidden: Range<Decoration>[] = [],
    multiline: Range<Decoration>[] = [],
    cells: Range<Decoration>[] = [];
  function replace(from: number, to: number, widget?: WidgetType) {
    if (from >= to) return;
    const ranges = to > doc.lineAt(from).to ? multiline : hidden;
    ranges.push(Decoration.replace({ widget }).range(from, to));
  }
  // Compute block boundaries from the document, not the virtualized viewport.
  const gaps = new Map<number, { before?: string; after?: string }>();
  function spacing(n: number, before?: string, after?: string) {
    gaps.set(n, { before, after });
  }
  function heading(n: number, level: string) {
    spacing(n, "h" + level + "-before", "h" + level + "-after");
    line(doc.line(n).from, "mdHeading mdH" + level);
  }
  function line(at: number, cls: string, attributes?: Record<string, string>) {
    drawing.push(
      Decoration.line({ class: cls, attributes }).range(doc.lineAt(at).from),
    );
  }
  function mark(
    from: number,
    to: number,
    cls: string,
    attributes?: Record<string, string>,
  ) {
    if (to > from)
      drawing.push(Decoration.mark({ class: cls, attributes }).range(from, to));
  }
  const quoteLines = new Set<number>();
  const ordered = new Map<number, number>();
  const bullets = ["•", "◦", "▪"];
  // Use one column per level across adjacent lists, even when the marker
  // switches from a bullet to a number. Keep other sections independent.
  const items: { at: number; depth: number; numbered: boolean }[] = [];
  const widths: number[] = [];
  let lastItemEnd = 0;
  function flushList() {
    let start = 0;
    const offsets = widths.map((width) => (start += width));
    for (const [i, { at, depth, numbered }] of items.entries()) {
      const n = doc.lineAt(at).number;
      if (i && doc.lineAt(items[i - 1].at).number === n - 1 && !gaps.has(n))
        spacing(n, "list-gap");
      line(at, numbered ? "mdList mdOrdered" : "mdList", {
        style: `--marker-width: ${widths[depth].toFixed(2)}em; --list-start: ${offsets[depth].toFixed(2)}em`,
      });
    }
    items.length = widths.length = 0;
  }
  const editing = editingUrl(state);
  syntaxTree(state).iterate({
    enter(ref) {
      const { name, from, to } = ref;
      const row = doc.lineAt(from);
      if (/^ATXHeading[1-4]$/.test(name)) {
        heading(row.number, name.at(-1)!);
        const [open, close] = ref.node.getChildren("HeaderMark");
        if (open)
          replace(
            open.from,
            open.to + Number(doc.sliceString(open.to, open.to + 1) === " "),
          );
        if (close) replace(close.from, close.to);
      } else if (name.startsWith("SetextHeading")) {
        heading(row.number, name.at(-1)!);
        const marker = ref.node.getChild("HeaderMark");
        if (marker) {
          line(marker.from, "mdSeparator");
          replace(marker.from, marker.to);
        }
      } else if (name === "ListItem") {
        const node = ref.node,
          bullet = node.getChild("ListMark");
        if (!bullet) return;
        const task = node.getChild("Task")?.getChild("TaskMarker");
        const end = task?.to ?? bullet.to;
        const space = Number(doc.sliceString(end, end + 1) === " ");
        const list = node.parent!;
        let depth = 0;
        for (let ancestor = list.parent; ancestor; ancestor = ancestor.parent) {
          if (ancestor.name === "ListItem") depth++;
        }
        if (
          items.length &&
          from > lastItemEnd &&
          doc.sliceString(lastItemEnd, from).trim()
        )
          flushList();
        lastItemEnd = Math.max(lastItemEnd, to);
        const numbered = list.name === "OrderedList";
        let label = bullets[depth % bullets.length];
        if (numbered) {
          const next =
            ordered.get(list.from) ??
            parseInt(doc.sliceString(bullet.from, bullet.to), 10);
          label = orderedLabel(next, depth);
          ordered.set(list.from, next + 1);
        }
        items.push({ at: from, depth, numbered });
        // Reserve room for the period and gap. Roman i's are narrower
        // than digits, so ii. and iii. needn't push the entire level over.
        let width = 0.8;
        if (numbered)
          for (const ch of label.slice(0, -1)) {
            width += /[il]/.test(ch) ? 0.3 : /[mw]/.test(ch) ? 0.94 : 0.64;
          }
        widths[depth] = Math.max(widths[depth] ?? 1.25, width);
        const start = doc.sliceString(row.from, bullet.from).trim()
          ? bullet.from
          : row.from;
        if (task) {
          const checked =
            doc.sliceString(task.from + 1, task.from + 2).toLowerCase() === "x";
          replace(start, end + space, new Marker("task", checked ? "x" : ""));
          if (checked) mark(end + space, Math.min(to, row.to), "mdDone");
        } else replace(start, end + space, new Marker("mdBullet", label));
      } else if (name === "QuoteMark") {
        // The parser consumes continuation markers before custom block rules.
        if (!/[ \t]/.test(doc.sliceString(to, to + 1))) return;
        quoteLines.add(row.number);
        replace(from, to + Number(doc.sliceString(to, to + 1) === " "));
      } else if (inline[name]) {
        const open = ref.node.firstChild,
          close = ref.node.lastChild;
        if (!open || !close || close.from < open.to) return;
        replace(open.from, open.to);
        replace(close.from, close.to);
        mark(open.to, close.from, inline[name]);
        if (name === "InlineCode") return false;
      } else if (name === "FencedCode" || name === "CodeBlock") {
        const last = doc.lineAt(to).number;
        spacing(
          row.number,
          "space-3",
          last === row.number ? "space-3" : undefined,
        );
        if (last !== row.number) spacing(last, undefined, "space-3");
        for (let i = row.number; i <= last; i++) {
          const current = doc.line(i);
          line(
            current.from,
            "mdCode" +
              (i === row.number ? " mdCodeFirst" : "") +
              (i === last ? " mdCodeLast" : ""),
          );
        }
        if (name === "FencedCode") {
          for (const part of ref.node.getChildren("CodeMark")) {
            replace(part.from, part.to);
            line(part.from, part.from === from ? "mdCodeLabel" : "mdCodeEnd");
          }
        }
        return false;
      } else if (name === "HorizontalRule") {
        replace(from, to, new Marker("mdRule"));
      } else if (name === "Link" || name === "Autolink") {
        const node = ref.node,
          url = node.getChild("URL");
        if (!url) return;
        const href = doc.sliceString(url.from, url.to);
        if (url.from === editing) return;
        const start = name === "Link" ? from + 1 : url.from;
        const end =
          name === "Link" ? node.getChildren("LinkMark")[1]?.from : url.to;
        if (!end || end <= start) return;
        replace(from, start);
        replace(end, to);
        const title = [
          href,
          href.startsWith("https://") ? "Ctrl + 클릭으로 자료 열기" : "",
          name === "Link" ? "Alt + 클릭으로 주소 수정" : "",
        ]
          .filter(Boolean)
          .join(" · ");
        mark(start, end, "mdLink", {
          title,
          ...(name === "Link"
            ? {
                "data-edit-url": String(url.from),
                "data-url-end": String(url.to),
              }
            : {}),
          ...(href.startsWith("https://") ? { "data-source-url": href } : {}),
        });
      } else if (name === "TableHeader" || name === "TableRow") {
        const bars = ref.node.getChildren("TableDelimiter");
        const edges = [from, ...bars.map((b) => b.from), to];
        line(from, name === "TableHeader" ? "mdRow mdTableHead" : "mdRow");
        for (const b of bars) replace(b.from, b.to);
        for (let i = 1; i < edges.length; i++) {
          const left = edges[i - 1] + Number(i > 1),
            right = edges[i];
          if (left < right)
            cells.push(Decoration.mark({ class: "mdCell" }).range(left, right));
          else if (i > 1 && i < edges.length - 1)
            drawing.push(
              Decoration.widget({
                widget: new Marker("mdCell"),
                side: 1,
              }).range(left),
            );
        }
      } else if (
        name === "TableDelimiter" &&
        ref.node.parent?.name === "Table"
      ) {
        line(from, "mdSeparator");
        replace(from, to);
      } else if (name === "Image") return false;
    },
  });
  flushList();
  // A quote can span multiple lines, including lines outside the viewport.
  for (const n of quoteLines) {
    let cls = "mdQuote";
    if (!quoteLines.has(n - 1)) cls += " mdQuoteFirst";
    if (!quoteLines.has(n + 1)) cls += " mdQuoteLast";
    spacing(
      n,
      !quoteLines.has(n - 1) ? "quote-gap" : undefined,
      !quoteLines.has(n + 1) ? "quote-gap" : undefined,
    );
    line(doc.line(n).from, cls);
  }
  // Do not stack adjacent margins or add space on either side of an empty line.
  // Padding is measured by CodeMirror and by the block handle positioning code.
  for (const [n, { before, after }] of gaps) {
    const prev = gaps.get(n - 1)?.after;
    const next = gaps.get(n + 1)?.before;
    const attrs: string[] = [];
    if (before && n > 1 && doc.line(n - 1).text.trim()) {
      const top = prev
        ? `max(var(--${prev}),var(--${before}))`
        : `var(--${before})`;
      attrs.push("--block-before:" + top);
    }
    if (after && !next && n < doc.lines && doc.line(n + 1).text.trim())
      attrs.push(`--block-after:var(--${after})`);
    if (attrs.length)
      line(doc.line(n).from, "mdSpaced", { style: attrs.join(";") });
  }
  return {
    drawing: Decoration.set(drawing, true),
    hidden: Decoration.set(hidden, true),
    multiline: Decoration.set(multiline, true),
    cells: Decoration.set(cells, true),
  };
}

const rendering = StateField.define({
  create: renderMarkdown,
  update(value, tr) {
    return tr.docChanged ||
      syntaxTree(tr.startState) !== syntaxTree(tr.state) ||
      (tr.selection && editingUrl(tr.startState) !== editingUrl(tr.state))
      ? renderMarkdown(tr.state)
      : value;
  },
  provide: (field) => [
    EditorView.outerDecorations.from(field, (v) => v.cells),
    EditorView.decorations.from(field, (v) => v.drawing),
    // Static replacements make CodeMirror 6.44.2 estimate decorated lines
    // at body height on first layout. Only line breaks require static ranges.
    EditorView.decorations.of((view) => view.state.field(field).hidden),
    EditorView.decorations.from(field, (v) => v.multiline),
    EditorView.atomicRanges.of((view) => view.state.field(field).hidden),
    EditorView.atomicRanges.of((view) => view.state.field(field).multiline),
  ],
});

// Wait for actual input. Four empty bold delimiters would create a horizontal rule.
const intent = StateEffect.define<string>();
export const pendingFormat = StateField.define<string>({
  create: () => "",
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(intent)) return effect.value;
    return tr.docChanged ||
      (tr.selection && !tr.selection.eq(tr.startState.selection))
      ? ""
      : value;
  },
});
const applyPending = EditorState.transactionFilter.of((tr) => {
  const mark = tr.startState.field(pendingFormat);
  if (
    !mark ||
    !tr.docChanged ||
    !tr.isUserEvent("input") ||
    !tr.newSelection.main.empty
  )
    return tr;
  const start = tr.startState.selection.main.head,
    end = tr.newSelection.main.head;
  if (
    end <= start ||
    tr.newDoc.length - tr.startState.doc.length !== end - start ||
    tr.newDoc.lineAt(start).number !== tr.newDoc.lineAt(end).number ||
    !tr.newDoc.sliceString(start, end).trim()
  )
    return tr;
  return [
    tr,
    {
      sequential: true,
      changes: [
        { from: start, insert: mark },
        { from: end, insert: mark },
      ],
      selection: { anchor: end + mark.length },
    },
  ];
});

function inlineAtCursor(state: EditorState) {
  const { from, to, empty } = state.selection.main;
  for (
    let node = syntaxTree(state).resolveInner(from, empty ? -1 : 1);
    node.parent;
    node = node.parent
  ) {
    if (!inline[node.name]) continue;
    const open = node.firstChild,
      close = node.lastChild;
    if (!open || !close) continue;
    if (
      (empty && from === close.from) ||
      (from === open.to && to === close.from) ||
      (from === open.from && to === close.to)
    )
      return { open, close, mark: state.sliceDoc(open.from, open.to) };
  }
}

export function activeFormat(state: EditorState) {
  return state.field(pendingFormat, false) || inlineAtCursor(state)?.mark || "";
}

export function toggleInline(
  state: EditorState,
  mark: string,
): TransactionSpec {
  const { from, to, empty } = state.selection.main;
  const current = inlineAtCursor(state);
  if (current?.mark === mark) {
    const { open, close } = current;
    if (empty) return { selection: { anchor: close.to } };
    return {
      changes: [
        { from: open.from, to: open.to },
        { from: close.from, to: close.to },
      ],
      selection: { anchor: open.from, head: close.from - mark.length },
    };
  }
  if (empty)
    return {
      effects: intent.of(state.field(pendingFormat) === mark ? "" : mark),
    };
  return {
    changes: [
      { from, insert: mark },
      { from: to, insert: mark },
    ],
    selection: { anchor: from + mark.length, head: to + mark.length },
  };
}

// End can stop on the visible side of a hidden closing mark. Let the regular
// Markdown Enter command continue lists after the complete inline span.
const beforeEnter = Prec.highest(
  keymap.of([
    {
      key: "Enter",
      run(view) {
        const { state } = view;
        const { empty, head } = state.selection.main;
        if (!empty || state.selection.ranges.length !== 1) return false;
        let at = head;
        for (
          let node = syntaxTree(state).resolveInner(head, -1);
          node.parent;
          node = node.parent
        ) {
          if (inline[node.name] && node.lastChild?.from === at) at = node.to;
          if (
            node.name === "Link" &&
            node.getChildren("LinkMark")[1]?.from === at
          )
            at = node.to;
        }
        if (at !== head) view.dispatch({ selection: { anchor: at } });
        return false;
      },
    },
  ]),
);

const formatting = [
  EditorView.lineWrapping,
  rendering,
  pendingFormat,
  applyPending,
];

export const liveMarkdown = [
  markdown({ base: markdownLanguage, extensions: blockMarkers }),
  ...formatting,
  listKeys,
  beforeEnter,
];

export const chatFormatting = [
  markdown({
    base: markdownLanguage,
    extensions: [blockMarkers, koreanEmphasis],
    addKeymap: false,
  }),
  ...formatting,
];
