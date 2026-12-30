import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { EditorState, StateEffect, Text } from "@codemirror/state";
import { EditorView, keymap, placeholder } from "@codemirror/view";
import {
  history,
  historyKeymap,
  insertNewline,
  standardKeymap,
} from "@codemirror/commands";
import {
  chatFormatting,
  handleMarkdownLink,
  toggleInline,
} from "./liveMarkdown";
import "./liveMarkdown.css";

const editingKeys = keymap.of([
  ...historyKeymap,
  ...standardKeymap.filter(({ key }) => key !== "Enter"),
]);

export function ChatInput({
  input,
  thread,
  value,
  label,
  hint,
  prepare,
  source,
  onChange,
  send,
}: {
  input: RefObject<EditorView | null>;
  thread: string;
  value: string;
  label: string;
  hint: string;
  prepare: () => void;
  source: (url: string) => void;
  onChange: (text: string) => void;
  send: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const change = useRef(onChange);
  useLayoutEffect(() => {
    change.current = onChange;
  });

  const extensions = useMemo(
    () => [
      chatFormatting,
      history(),
      editingKeys,
      placeholder(hint),
      EditorView.contentAttributes.of({
        "aria-label": label,
        "aria-placeholder": hint,
        "aria-multiline": "true",
      }),
      EditorView.domEventHandlers({
        click: (event, editor) => handleMarkdownLink(event, editor, source),
      }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) change.current(update.state.doc.toString());
      }),
    ],
    [label, hint, source],
  );

  useLayoutEffect(() => {
    const view = new EditorView({ parent: host.current! });
    input.current = view;
    return () => {
      input.current = null;
      view.destroy();
    };
  }, [input]);

  useLayoutEffect(() => {
    input.current?.dispatch({
      effects: StateEffect.reconfigure.of(extensions),
    });
  }, [input, extensions]);

  const previous = useRef<string>(undefined);
  useLayoutEffect(() => {
    const view = input.current!;
    const sameThread = previous.current === thread;
    previous.current = thread;
    // Keep the live selection and IME composition on local edits. Reset undo
    // history when switching drafts or clearing a sent message.
    if (sameThread && view.state.doc.toString() === value) return;
    const doc = Text.of(value.split(/\r\n?|\n/));
    const focused = view.hasFocus;
    view.setState(
      EditorState.create({
        doc,
        selection: { anchor: doc.length },
        extensions,
      }),
    );
    if (focused) view.focus();
  }, [input, value, thread, extensions]);

  return (
    <div
      className="chatInput"
      ref={host}
      onClick={prepare}
      onKeyDownCapture={(event) => {
        const view = input.current;
        if (!view || event.nativeEvent.isComposing || event.keyCode === 229)
          return;
        if (event.key === "Enter") {
          event.preventDefault();
          event.stopPropagation();
          if (event.shiftKey) insertNewline(view);
          else send();
        } else if (
          (event.ctrlKey || event.metaKey) &&
          !event.altKey &&
          !event.shiftKey &&
          ["KeyB", "KeyI"].includes(event.code)
        ) {
          event.preventDefault();
          event.stopPropagation();
          view.dispatch(
            toggleInline(view.state, event.code === "KeyB" ? "**" : "*"),
          );
        }
      }}
    />
  );
}
