import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import { invoke } from "@tauri-apps/api/core";
import { syntaxTree } from "@codemirror/language";
import { studioImages } from "./blocks";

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
    for (const { from, to, name, alt } of studioImages(
      state.doc.toString(),
      syntaxTree(state),
    )) {
      if (state.selection.ranges.some((r) => r.from < to && r.to > from))
        continue;
      ranges.push(
        Decoration.replace({ widget: new InlineImage(id, name, alt) }).range(
          from,
          to,
        ),
      );
    }
    return Decoration.set(ranges);
  });
}
