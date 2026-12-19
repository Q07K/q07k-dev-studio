// Advisor outputs both dollar math and TeX delimiters. Never rewrite code examples.
export function mathDelimiters(text: string) {
  return text.replace(
    /^```[^\n]*\n[\s\S]*?^```\s*$|^~~~[^\n]*\n[\s\S]*?^~~~\s*$|`[^`\n]*`|\\\[([\s\S]+?)\\\]|\\\(([^\n]+?)\\\)/gm,
    (raw, display, inline) =>
      display
        ? "\n\n$$\n" + display.trim() + "\n$$\n\n"
        : inline
          ? "$" + inline.trim() + "$"
          : raw,
  );
}
