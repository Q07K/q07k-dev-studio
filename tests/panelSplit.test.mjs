import { test } from "node:test";
import assert from "node:assert/strict";
import {
  loadPanelFolded,
  loadPanelWidth,
  panelSplit,
  savePanelFolded,
  savePanelWidth,
} from "../src/panelSplit.ts";

test("the initial writing panel keeps its 35% width and existing limits", () => {
  for (const [width, expected] of [
    [640, 280],
    [1000, 350],
    [1400, 380],
  ]) {
    const { space, paper } = panelSplit(width, 8);
    assert.equal(space - paper, expected);
  }
});

test("the divider uses the space excluding the gap and limits both panes", () => {
  const split = panelSplit(1012, 12, 500);
  assert.equal(split.paper, 500);
  assert.equal(split.clamp(-200), 268);
  assert.equal(split.clamp(1300), 720);
  assert.equal(panelSplit(0, 0).paper, 0);
});

function mockStorage(t) {
  const values = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
    },
  };
  t.after(() => {
    delete globalThis.window;
  });
  return values;
}

test("the panel toggle remembers both states independently from width", (t) => {
  const values = mockStorage(t);
  assert.equal(loadPanelFolded(), undefined);
  savePanelWidth(440);
  savePanelFolded(true);
  assert.equal(loadPanelFolded(), true);
  assert.equal(loadPanelWidth(), 440);
  savePanelFolded(false);
  savePanelWidth(500);
  assert.equal(loadPanelFolded(), false);
  values.set("studio.writingPanelFolded", "invalid");
  assert.equal(loadPanelFolded(), undefined);
});

test("the left sidebar and writing panel keep separate preferences", (t) => {
  const values = mockStorage(t);
  assert.equal(loadPanelFolded("sidebar"), undefined);
  savePanelFolded(false);
  savePanelFolded(true, "sidebar");
  assert.equal(loadPanelFolded("sidebar"), true);
  assert.equal(loadPanelFolded(), false);
  savePanelFolded(false, "sidebar");
  savePanelFolded(true);
  assert.equal(loadPanelFolded("sidebar"), false);
  assert.equal(loadPanelFolded(), true);
  values.set("studio.sidebarFolded", "invalid");
  assert.equal(loadPanelFolded("sidebar"), undefined);
});

test("new editors use the last panel width even after a temporarily narrow window", (t) => {
  const values = mockStorage(t);
  assert.equal(loadPanelWidth(), undefined);
  savePanelWidth(472.5);
  assert.equal(panelSplit(1008, 8, loadPanelWidth()).paper, 527.5);
  assert.equal(panelSplit(648, 8, loadPanelWidth()).paper, 268);
  assert.equal(panelSplit(1412, 12, loadPanelWidth()).paper, 927.5);
  savePanelWidth(300);
  assert.equal(loadPanelWidth(), 300);
  for (const invalid of ["", "-42", "not a width", "Infinity", "120"]) {
    values.set("studio.writingPanelWidth", invalid);
    assert.equal(loadPanelWidth(), undefined);
  }
});

test("unavailable local storage does not block editing", () => {
  assert.equal(loadPanelFolded(), undefined);
  assert.doesNotThrow(() => savePanelFolded(true));
  assert.equal(loadPanelWidth(), undefined);
  assert.doesNotThrow(() => savePanelWidth(450));
});
