import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import { invoke } from "@tauri-apps/api/core";
import { syntaxTree } from "@codemirror/language";

class InlineImage extends WidgetType {
  constructor(
    readonly id: string,
    readonly name: string,
    readonly alt: string,
  ) {
    super();
  }
  eq(other: InlineImage) {
    return (
      other.id === this.id && other.name === this.name && other.alt === this.alt
    );
  }
  toDOM(view: EditorView) {
    const span = document.createElement("span");
    span.className = "inlinePicture";
    span.title = "클릭해서 Markdown 수정";
    span.textContent = "이미지 여는 중…";
    span.addEventListener("mousedown", (e) => {
      e.preventDefault();
      const at = view.posAtDOM(span);
      view.dispatch({ selection: { anchor: at + 2 } });
      view.focus();
    });
    void invoke<string>("load_art", { id: this.id, name: this.name })
      .then((url) => {
        const image = document.createElement("img");
        image.alt = this.alt;
        image.onload = () => view.requestMeasure();
        image.onerror = () => {
          span.textContent = "이미지를 표시할 수 없습니다.";
        };
        image.src = url;
        span.replaceChildren(image);
      })
      .catch(() => {
        span.textContent = "이미지를 찾을 수 없습니다.";
      });
    return span;
  }
}
export function imagePreview(id: string) {
  return EditorView.decorations.compute(["doc", "selection"], (state) => {
    const ranges = [];
    for (const m of state.doc
      .toString()
      .matchAll(/!\[([^\]\n]*)\]\(\/assets\/(studio-[a-f0-9]{64}\.png)\)/g)) {
      const from = m.index,
        to = from + m[0].length;
      const node = syntaxTree(state).resolveInner(from + 1, 1);
      if (node.name !== "Image" && node.parent?.name !== "Image") continue;
      if (state.selection.ranges.some((r) => r.from < to && r.to > from))
        continue;
      ranges.push(
        Decoration.replace({ widget: new InlineImage(id, m[2], m[1]) }).range(
          from,
          to,
        ),
      );
    }
    return Decoration.set(ranges);
  });
}
