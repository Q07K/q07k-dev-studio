import { syntaxTree } from "@codemirror/language";
import {
  Prec,
  type EditorState,
  type TransactionSpec,
} from "@codemirror/state";
import { keymap, type EditorView } from "@codemirror/view";

const roman: [number, string][] = [
  [1000, "m"],
  [900, "cm"],
  [500, "d"],
  [400, "cd"],
  [100, "c"],
  [90, "xc"],
  [50, "l"],
  [40, "xl"],
  [10, "x"],
  [9, "ix"],
  [5, "v"],
  [4, "iv"],
  [1, "i"],
];

// Only the displayed label changes. Markdown always uses decimal markers.
export function orderedLabel(index: number, depth: number) {
  let value = "";
  if (index > 0 && depth % 3 === 1) {
    while (index) {
      index--;
      value = String.fromCharCode(97 + (index % 26)) + value;
      index = Math.floor(index / 26);
    }
  } else if (index > 0 && depth % 3 === 2 && index < 4000) {
    for (const [n, digit] of roman) {
      while (index >= n) {
        value += digit;
        index -= n;
      }
    }
  } else value = String(index);
  return value + ".";
}

// undefined delegates ordinary text to CodeMirror. An empty transaction keeps
// Tab from inserting arbitrary spaces when the item has no possible parent.
export function changeListLevel(
  state: EditorState,
  out: boolean,
): TransactionSpec | undefined {
  const { doc, selection } = state;
  if (selection.ranges.length !== 1) return;
  const { from, to } = selection.main;
  const line = doc.lineAt(from);
  const indent = line.text.search(/\S/);
  if (indent < 0) return;
  const mark = syntaxTree(state).resolveInner(line.from + indent, 1);
  const item = mark.parent,
    list = item?.parent;
  if (mark.name !== "ListMark" || !item || !list) return;
  let last = item;
  while (
    last.to < to &&
    last.nextSibling?.name === "ListItem" &&
    last.nextSibling.from < to
  )
    last = last.nextSibling;
  if (to > last.to + 1) return;

  // A change of marker (bullet to number or vice versa) starts a new list
  // in Markdown, but the preceding item can still be the visual parent.
  const previous = item.prevSibling ?? list.prevSibling?.lastChild;
  const target = out ? list.parent : previous;
  const parentMark = target?.getChild("ListMark");
  if (target?.name !== "ListItem" || !parentMark) return {};
  const parentLine = doc.lineAt(parentMark.from);
  if (
    parentLine.from === line.from ||
    /\S/.test(doc.sliceString(parentLine.from, parentMark.from))
  )
    return {};
  const parentIndent = parentMark.from - parentLine.from;
  const parentNumber = parseInt(
    doc.sliceString(parentMark.from, parentMark.to),
    10,
  );
  const padding =
    parentLine.text.slice(parentMark.to - parentLine.from).match(/^ +/)?.[0]
      .length || 1;
  const targetIndent = out
    ? parentIndent
    : parentMark.to - parentLine.from + (padding <= 4 ? padding : 1);
  const delta = targetIndent - indent;
  const changes: { from: number; to: number; insert: string }[] = [];
  const markerWidths = new Map<number, number>();
  if (list.name === "OrderedList") {
    // Renumber the moved siblings so Enter continues the new level on disk.
    let next = 1;
    if (out && Number.isFinite(parentNumber)) next = parentNumber + 1;
    if (!out && target.lastChild?.name === "OrderedList") {
      const tail = target.lastChild.lastChild?.getChild("ListMark");
      if (tail) next = parseInt(doc.sliceString(tail.from, tail.to), 10) + 1;
    }
    for (let sibling = item; ;) {
      const number = sibling.getChild("ListMark")!;
      const insert = String(next++);
      changes.push({ from: number.from, to: number.to - 1, insert });
      markerWidths.set(
        doc.lineAt(number.from).number,
        insert.length - (number.to - number.from - 1),
      );
      if (sibling.from === last.from || !sibling.nextSibling) break;
      sibling = sibling.nextSibling;
    }
  }
  // Descendants must also track changes in marker length (e.g. 10. to 1.).
  let extra = 0;
  const lastLine = doc.lineAt(last.to).number;
  for (let n = line.number; n <= lastLine; n++) {
    const row = doc.line(n);
    if (!row.text.trim()) continue;
    const spaces = row.text.search(/\S/);
    const width = Math.max(
      0,
      spaces + delta + (markerWidths.has(n) ? 0 : extra),
    );
    extra = markerWidths.get(n) ?? extra;
    changes.push({
      from: row.from,
      to: row.from + spaces,
      insert: " ".repeat(width),
    });
  }
  return {
    changes: changes.sort((a, b) => a.from - b.from || a.to - b.to),
    userEvent: "input.indent",
    scrollIntoView: true,
  };
}

function changeLevel(view: EditorView, out: boolean) {
  const spec = changeListLevel(view.state, out);
  if (!spec) return false;
  if (spec.changes) view.dispatch(spec);
  return true;
}

export const listKeys = Prec.highest(
  keymap.of([
    {
      key: "Tab",
      run: (view) => changeLevel(view, false),
      shift: (view) => changeLevel(view, true),
    },
  ]),
);
