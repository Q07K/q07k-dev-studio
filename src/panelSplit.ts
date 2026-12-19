const widthKey = "studio.writingPanelWidth";
const foldedKeys = {
  writing: "studio.writingPanelFolded",
  sidebar: "studio.sidebarFolded",
};
type Panel = keyof typeof foldedKeys;
const minPanel = 280;

export function loadPanelFolded(panel: Panel = "writing"): boolean | undefined {
  try {
    const value = window.localStorage.getItem(foldedKeys[panel]);
    if (value === "true" || value === "false") return value === "true";
  } catch {
    // Use the normal initial layout if storage is unavailable.
  }
}

export function savePanelFolded(folded: boolean, panel: Panel = "writing") {
  try {
    window.localStorage.setItem(foldedKeys[panel], String(folded));
  } catch {
    // The toggle still works during this session.
  }
}

export function loadPanelWidth(): number | undefined {
  try {
    const width = Number(window.localStorage.getItem(widthKey));
    return Number.isFinite(width) && width >= minPanel ? width : undefined;
  } catch {
    return undefined;
  }
}

export function savePanelWidth(width: number) {
  try {
    window.localStorage.setItem(widthKey, String(width));
  } catch {
    // Resizing still works when the WebView's local storage is unavailable.
  }
}

// Only constrain the displayed width. A smaller window must not overwrite the preference.
export function panelSplit(width: number, gap: number, panelWidth?: number) {
  const space = Math.max(0, width - gap);
  const max = Math.max(0, space - minPanel);
  const min = Math.min(268, max);
  const clamp = (x: number) => Math.max(min, Math.min(max, x));
  const paper = clamp(space - (panelWidth ?? Math.min(380, width * 0.35)));
  return { space, min, max, paper, clamp };
}
