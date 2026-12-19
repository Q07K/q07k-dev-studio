import { EditorView } from "@codemirror/view";

// The title, editable text and their overlays share the note's scroll area.
export function noteViewport(element: HTMLElement) {
  return element.closest<HTMLElement>(".noteScroll")!;
}

// Ctrl+Home should reveal the title above the first editable line as well.
export const showTitleAtStart = EditorView.scrollHandler.of(
  (view, range, { y }) => {
    if (range.head !== 0 || y !== "nearest") return false;
    noteViewport(view.dom).scrollTop = 0;
    return true;
  },
);
