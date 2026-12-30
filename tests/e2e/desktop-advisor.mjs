// Run against npm run build output with Playwright and a local Chromium.
// Only these two synthetic pages communicate. No network, user profile or native IPC.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = path.resolve(process.env.STUDIO_TEST_DIST ?? "dist");
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM_PATH,
});
const context = await browser.newContext({
  viewport: { width: 1360, height: 860 },
  deviceScaleFactor: 1.25,
  serviceWorkers: "block",
});
const errors = [];
context.on("page", (page) =>
  page.on("pageerror", (err) => {
    errors.push(err.message);
    console.error(err.message.slice(0, 200));
  }),
);
await context.route("**/*", (r) => {
  const u = new URL(r.request().url());
  const f = path.resolve(
    base,
    "." + (u.pathname === "/" ? "/index.html" : u.pathname),
  );
  if (
    u.origin !== "http://localhost" ||
    !f.startsWith(base + path.sep) ||
    !fs.existsSync(f)
  )
    return r.abort();
  return r.fulfill({ path: f });
});
await context.addInitScript(() => {
  if (location.origin !== "http://localhost") return;
  const label = location.search ? "advisor" : "main",
    callbacks = new Map(),
    events = new Map();
  const first = {
    id: "first",
    question: "alpha-qa",
    answer: "answer-one",
    thread: "main",
    time: 1234,
  };
  const journal = {
    version: 1,
    history: [],
    pins: [],
    prompt: null,
    scratch: {},
    days: {},
    writing: true,
    lastDraft: "a",
    studies: {
      a: {
        goal: "",
        questions: [],
        chat: [
          first,
          {
            ...first,
            id: "second",
            question: "beta-qa",
            answer: "other-branch",
            thread: "branch",
          },
        ],
      },
    },
  };
  const doc =
    "---\ntitle: QA\ncreated: 1234\nupdated: 1234\nsources: []\n---\nqa-body";
  const documents = JSON.parse(sessionStorage.getItem("restart") ?? "null") ?? [
    { name: "a.md", text: doc, revision: "a" },
    { name: "studio.json", text: JSON.stringify(journal), revision: "b" },
  ];
  let id = 0;
  window.qa = {
    blocked: JSON.parse(sessionStorage.getItem("blocked") ?? "[3]"),
    visible: true,
    failSave: false,
    requests: [],
    pending: new Map(),
    documents,
    event: (event, payload = {}) =>
      callbacks.get(events.get(event))?.({ event, id: 1, payload }),
    finish: (reply, fail = false) => {
      const [key, p] = window.qa.pending.entries().next().value;
      if (fail) p.reject(reply);
      else p.resolve(reply);
      window.qa.pending.delete(key);
    },
  };
  window.isTauri = true;
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label }, currentWebview: { label } },
    transformCallback(fn) {
      callbacks.set(++id, fn);
      return id;
    },
    unregisterCallback(n) {
      callbacks.delete(n);
    },
    async invoke(cmd, args = {}) {
      const qa = window.qa;
      if (cmd === "advisor_edges") return qa.blocked;
      if (cmd === "advisor_shape") {
        qa.rects = args.rects;
        return;
      }
      if (cmd === "plugin:event|listen") {
        events.set(args.event, args.handler);
        return args.handler;
      }
      if (cmd === "plugin:window|close") {
        await qa.event("tauri://close-requested");
        return;
      }
      if (cmd === "plugin:window|destroy") {
        qa.destroyed = true;
        return;
      }
      if (cmd === "studio_visibility") {
        qa.visible = args.visible;
        return;
      }
      if (cmd === "load_workspace")
        return {
          path: "qa",
          library: { folder: "test", notes: [], skipped: 0 },
          documents: structuredClone(documents),
        };
      if (cmd === "save_document") {
        if (qa.failSave) throw Error("QA-save-failed");
        let file = documents.find((d) => d.name === args.name);
        if (!file) {
          file = { name: args.name };
          documents.push(file);
        }
        file.text = args.text;
        return (file.revision = String(++id));
      }
      if (cmd === "ask_codex") {
        qa.requests.push({
          question: args.question,
          history: args.history,
          peer: args.peer,
        });
        let index = 0;
        qa.emitText = (text, reset = true) =>
          callbacks.get(args.stream.id)({
            message: { type: "delta", text, reset },
            index: index++,
          });
        return new Promise((resolve, reject) =>
          qa.pending.set(args.request, { resolve, reject }),
        );
      }
      if (cmd === "stop_chat") {
        qa.pending.get(args.request)?.reject("QA-stopped");
        qa.pending.delete(args.request);
        return;
      }
      if (cmd === "codex_limits")
        return { plan: "qa", allowed: true, buckets: [] };
      return false;
    },
  };
});
context.setDefaultTimeout(10000);
const m = await context.newPage(),
  a = await context.newPage();
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const status = (p) => p.locator("[role=log]");
const input = m.locator('[aria-label="AI에게 질문"][contenteditable=true]');
const checks = [];
async function check(label, fn) {
  try {
    await fn();
    checks.push([label, true]);
    console.log("PASS", label);
  } catch (e) {
    checks.push([label, false]);
    console.log("FAIL", label, String(e.stack || e).slice(0, 500));
    if (label.startsWith("11e"))
      console.log(
        await a.evaluate(() => ({
          regions: qa.rects,
          spot: localStorage.getItem("desktop-advisor-position"),
          expanded: document.querySelector(".da-grip")?.ariaExpanded,
        })),
      );
  }
}
const wait = async (loc, text, timeout = 3500) =>
  loc.getByText(text, { exact: false }).first().waitFor({ timeout });
const finish = async (text, error = false) =>
  m.evaluate(([t, e]) => qa.finish(t, e), [text, error]);
const grip = a.locator(".da-grip");
const panel = a.locator(".da-panel");
async function dragPanel(left, top) {
  const before = await grip.boundingBox();
  const position = await a.evaluate(() =>
    localStorage.getItem("desktop-advisor-position"),
  );
  const start = await panel.boundingBox();
  await a.mouse.move(start.x + 180, start.y + 24);
  await a.mouse.down();
  await a.mouse.move(left + 180, top + 24, { steps: 6 });
  await a.mouse.up();
  assert.deepEqual(await grip.boundingBox(), before);
  assert.equal(
    await a.evaluate(() => localStorage.getItem("desktop-advisor-position")),
    position,
  );
  const end = await panel.boundingBox();
  assert.equal(end.x, Math.max(12, Math.min(left, 1360 - end.width - 12)));
  assert.equal(end.y, Math.max(40, Math.min(top, 860 - end.height - 12)));
  assert.ok(
    await a.evaluate(() =>
      qa.rects.every(([l, t, r, b]) => r - l < 1600 || b - t < 1000),
    ),
  );
  return end;
}
const foldedTop = () =>
  a.waitForFunction(
    () =>
      document.querySelector(".da").dataset.motion === "idle" &&
      qa.rects?.length > 1 &&
      qa.rects.every((r) => r[3] <= 8),
  );
async function checkGripPixels() {
  const result = await a.evaluate(() => {
    const canvas = document.querySelector("canvas.da-shape");
    const box = canvas.getBoundingClientRect();
    const button = document.querySelector(".da-grip").getBoundingClientRect();
    const scale = devicePixelRatio;
    const left = Math.round(box.left * scale),
      top = Math.round(box.top * scale);
    const { width, height } = canvas;
    const pixels = canvas
      .getContext("2d")
      .getImageData(0, 0, width, height).data;
    let solid = 0;
    const shades = new Set();
    let clipped = 0,
      partial = 0,
      excluded = 0;
    for (let i = 0; i < width * height; i++) {
      const x = left + (i % width),
        y = top + Math.floor(i / width);
      const alpha = pixels[i * 4 + 3];
      const inside = qa.rects.some(
        ([l, t, r, b]) => x >= l && x < r && y >= t && y < b,
      );
      if (alpha === 255) solid++;
      if (alpha > 0 && alpha < 255) shades.add(alpha);
      if (!inside) excluded++;
      if (!inside && alpha > 0) clipped++;
      if (inside && alpha > 8 && alpha < 247) partial++;
    }
    return {
      clipped,
      partial,
      excluded,
      solid,
      shades: shades.size,
      dimensions: [button.width, button.height].sort((a, b) => a - b),
      // A 70px span starting halfway through a pixel covers 71 columns.
      canvasBounds: [left, top, left + width, top + height],
      buttonBounds: [
        Math.floor(button.left * scale),
        Math.floor(button.top * scale),
        Math.ceil(button.right * scale),
        Math.ceil(button.bottom * scale),
      ],
      aligned: [
        box.left * scale - left,
        box.top * scale - top,
        box.width * scale - width,
        box.height * scale - height,
      ].every((v) => Math.abs(v) < 0.03),
    };
  });
  assert.ok(result.aligned);
  assert.deepEqual(result.dimensions, [6, 56]);
  assert.deepEqual(result.canvasBounds, result.buttonBounds);
  assert.ok(result.solid > 80);
  assert.ok(result.shades >= 45);
  assert.equal(result.clipped, 0);
  assert.ok(result.partial >= 95);
  assert.ok(result.excluded > 60);
}
async function menu(name) {
  await a.keyboard.press("Escape");
  await grip.focus();
  await grip.press("ArrowDown");
  await btn(a, name).click();
}
const row = (title) => a.locator(".da-row").filter({ hasText: title }).first();
async function open(title = "alpha-qa") {
  await menu("대화 이어가기");
  await row(title).click();
  await wait(status(a), title, 3500);
}
async function sendMain(q) {
  await input.click();
  await m.keyboard.insertText(q);
  await btn(m, "질문 전송").click();
  await btn(m, "답변 중지").waitFor();
  await m.waitForFunction(() => qa.pending.size === 1);
}
const answers = async () =>
  m.evaluate(() =>
    JSON.parse(qa.documents.find((d) => d.name === "studio.json").text)
      .studies.a.chat.filter((t) => t.thread === "main")
      .map((t) => t.answer),
  );
try {
  await m.goto("http://localhost/");
  await a.goto("http://localhost/?advisor");
  await input.waitFor();
  await grip.waitFor();
  await check("11d edge center is usable on screen", async () => {
    const box = await grip.boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    assert.ok(x > 0 && x < 1360 && y > 0 && y < 860);
    await a.mouse.move(x, y);
    await btn(a, "대화 이어가기").waitFor();
    assert.equal(await a.locator(".da-orb:visible").count(), 5);
    await a.mouse.move(300, 300);
  });
  await check("11e drag to top, fold and restore at 125%", async () => {
    await a.mouse.move(1358, 430);
    await a.mouse.down();
    await a.mouse.move(1100, 430, { steps: 6 });
    await a.mouse.move(680, 2, { steps: 8 });
    await a.waitForTimeout(100); // Place it without imparting tangential velocity.
    await a.mouse.up();
    await a.mouse.move(500, 400);
    assert.equal(
      await a.evaluate(
        () =>
          JSON.parse(localStorage.getItem("desktop-advisor-position"))?.edge,
      ),
      2,
    );
    await foldedTop();
    await a.mouse.move(680, 2);
    await btn(a, "대화 이어가기").waitFor();
    await a.keyboard.press("Escape");
    await a.mouse.move(500, 400);
    await foldedTop();
    await a.mouse.move(680, 2);
    await btn(a, "대화 이어가기").click();
    await row("alpha-qa").waitFor();
    const panel = await a.locator(".da-panel").boundingBox();
    assert.ok(panel.y >= 40 && panel.y + panel.height <= 860);
    const regions = await a.evaluate(() => qa.rects);
    assert.ok(regions.some(([, top]) => top >= 45));
    await a.keyboard.press("Escape");
    await m.bringToFront();
    await a.bringToFront();
    await a.reload();
    await grip.waitFor();
    await foldedTop();
    await checkGripPixels();
    const [left, top, right, bottom] = await a.evaluate(() => qa.rects[0]);
    console.log("Folded physical region", { left, top, right, bottom });
    assert.ok(
      left <= 850 && right >= 850 && top <= 0 && bottom > 0 && bottom <= 8,
    );
    assert.ok(right - left <= 71);
  });
  await check("11k smooth pull, free ball, reattach and recoil", async () => {
    await a.mouse.move(680, 2);
    await a.mouse.down();
    const frames = [];
    try {
      for (const y of [18, 44, 69, 70, 120, 58, 57, 29]) {
        await a.mouse.move(680, y);
        await a.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
              ),
            ),
        );
        const sample = await a.evaluate(() => {
          const c = document.querySelector("canvas.da-shape");
          const pixels = c
            .getContext("2d")
            .getImageData(0, 0, c.width, c.height).data;
          let bottom = 0,
            partial = 0,
            solid = 0;
          for (let i = 3; i < pixels.length; i += 4) {
            if (pixels[i] > 8 && pixels[i] < 247) partial++;
            if (pixels[i] === 255) solid++;
            if (pixels[i] > 8) bottom = 1 + Math.floor(i / (4 * c.width));
          }
          return {
            partial,
            solid,
            ball: c.classList.contains("da-ball"),
            bottom:
              c.getBoundingClientRect().top +
              (bottom * c.getBoundingClientRect().height) / c.height,
          };
        });
        frames.push(sample);
      }
      await a.evaluate(() => {
        qa.recoil = [];
        let handle;
        function sample() {
          handle = requestAnimationFrame(sample);
          const c = document.querySelector("canvas.da-shape");
          if (document.querySelector(".da").dataset.motion !== "settle" || !c)
            return;
          const p = c
            .getContext("2d")
            .getImageData(0, 0, c.width, c.height).data;
          let height = 0,
            partial = 0;
          for (let i = 3; i < p.length; i += 4) {
            if (p[i] > 8) height = 1 + Math.floor(i / (4 * c.width));
            if (p[i] > 8 && p[i] < 247) partial++;
          }
          qa.recoil.push({
            height,
            partial,
            wave: !!document.querySelector(".da-wave"),
          });
        }
        handle = requestAnimationFrame(sample);
        qa.stopRecoil = () => cancelAnimationFrame(handle);
      });
    } finally {
      await a.mouse.up();
      await a.mouse.move(500, 400);
    }
    await foldedTop();
    const recoil = await a.evaluate(() => {
      qa.stopRecoil();
      return qa.recoil;
    });
    assert.deepEqual(
      frames.map((f) => f.ball),
      [false, false, false, true, true, true, false, false],
    );
    assert.ok(frames.every((f) => f.partial > 150 && f.solid > 300));
    assert.ok(Math.abs(frames[2].bottom - 96) < 4);
    // During coalescence the travelling lobe belongs to the wave canvas.
    assert.ok(recoil.some((f) => f.wave));
    assert.ok(recoil.some((f) => f.height > 10 && f.partial > 40));
    assert.ok(
      recoil.every((f) => f.partial > 40 || (f.height === 0 && f.wave)),
    );
    await checkGripPixels();
  });
  await check(
    "11l throw a detached grip, coast after release and re-dock",
    async () => {
      await a.mouse.move(680, 2);
      await a.mouse.down();
      await a.mouse.move(680, 340, { steps: 12 });
      await a.waitForTimeout(115);
      assert.equal(await a.locator(".da-orb:visible").count(), 0);
      await a.mouse.up();
      await a.mouse.move(470, 340);
      await a.locator(".da[data-motion=idle][data-edge='-1']").waitFor();
      assert.equal(await grip.getAttribute("aria-expanded"), "false");
      const box = await grip.boundingBox();
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      assert.ok(Math.abs(y - 340) < 3);
      await a.mouse.move(x, y);
      await a.locator(".da-fan.open").waitFor({ state: "attached" });
      await a.mouse.down();
      // Use the captured pointer, with timed samples to keep launch speed
      // independent of the machine running the browser.
      await a.evaluate(
        ([x, y]) => {
          qa.air = [];
          let handle;
          function record() {
            const root = document.querySelector(".da");
            const b = root.querySelector(".da-grip").getBoundingClientRect();
            const masks = qa.rects;
            qa.air.push({
              mode: root.dataset.motion,
              edge: root.dataset.edge,
              y: b.y + b.height / 2,
              wave: !!root.querySelector(".da-wave"),
              icons: root.querySelector(".da-orb").getClientRects().length,
              n: masks.length,
              full: masks.some(([l, t, r, b]) => r - l > 1650 && b - t > 1000),
            });
            handle = requestAnimationFrame(record);
          }
          handle = requestAnimationFrame(record);
          qa.stopAir = () => cancelAnimationFrame(handle);
          const grip = document.querySelector(".da-grip");
          const now = performance.now();
          for (let i = 1; i <= 7; i++) {
            const e = new PointerEvent("pointermove", {
              bubbles: true,
              buttons: 1,
              pointerId: 1,
              clientX: x,
              clientY: y - i * 20,
              pointerType: "mouse",
            });
            Object.defineProperty(e, "timeStamp", { value: now - (7 - i) * 9 });
            grip.dispatchEvent(e);
          }
          const up = new PointerEvent("pointerup", {
            bubbles: true,
            button: 0,
            pointerId: 1,
            clientX: x,
            clientY: y - 140,
            pointerType: "mouse",
          });
          Object.defineProperty(up, "timeStamp", { value: now });
          grip.dispatchEvent(up);
        },
        [x, y],
      );
      await a.mouse.up();
      await a.mouse.move(400, 350);
      await foldedTop();
      const air = await a.evaluate(() => {
        qa.stopAir();
        return qa.air;
      });
      assert.ok(air.some((p) => p.mode === "flight" && p.y < 192 && p.y > 20));
      assert.ok(
        air.some((p) => p.mode === "settle" && p.edge === "2" && p.wave),
      );
      assert.ok(air.every((p) => !p.full && p.n <= 64 && p.n > 0));
      assert.ok(
        air
          .filter((p) => p.mode === "flight" || p.mode === "settle")
          .every((p) => p.icons === 0),
      );
      assert.equal(
        await a.evaluate(
          () =>
            JSON.parse(localStorage.getItem("desktop-advisor-position"))?.edge,
        ),
        2,
      );
      await checkGripPixels();
    },
  );
  await check(
    "11h top fan survives repeated hover without a web background",
    async () => {
      for (let pass = 0; pass < 3; pass++) {
        await a.mouse.move(680, 2);
        await btn(a, "대화 이어가기").waitFor();
        await a.waitForFunction(() => qa.rects[0][2] - qa.rects[0][0] >= 322);
        assert.equal(await a.locator(".da-orb:visible").count(), 5);
        // Check the space between the two outer buttons, under the top grip.
        // Native caption painting is checked separately in the Windows build.
        await a
          .locator(".da-fan")
          .evaluate((fan) =>
            Promise.all(
              fan.getAnimations({ subtree: true }).map((anim) => anim.finished),
            ),
          );
        assert.ok(
          await a.evaluate(() =>
            document
              .elementsFromPoint(680, 18)
              .every(
                (el) =>
                  getComputedStyle(el).backgroundColor === "rgba(0, 0, 0, 0)",
              ),
          ),
        );
        await a.mouse.move(500, 400);
        await foldedTop();
        await checkGripPixels();
      }
    },
  );
  await check(
    "11i rapid return while dragging from outside stays folded",
    async () => {
      for (let i = 0; i < 6; i++) {
        await a.mouse.move(680, 2);
        await btn(a, "대화 이어가기").waitFor();
        await a.mouse.move(850, 290);
        await a.mouse.down();
        try {
          await a.mouse.move(680, 2);
          assert.equal(await grip.getAttribute("aria-expanded"), "false");
          await checkGripPixels();
        } finally {
          await a.mouse.move(850, 290);
          await a.mouse.up();
        }
      }
    },
  );
  await check(
    "11j fast click after leaving then click in an empty gap",
    async () => {
      for (let i = 0; i < 3; i++) {
        await a.mouse.move(680, 2);
        await a.mouse.move(850, 290);
        await a.mouse.click(680, 2);
        await a.locator(".da-panel").waitFor();
        await a.keyboard.press("Escape");
        await foldedTop();
        await checkGripPixels();
        await a.mouse.move(850, 290);
        await a.mouse.move(680, 2);
        await a.mouse.click(762, 96);
        await foldedTop();
        await checkGripPixels();
      }
    },
  );
  const savedEdge = () =>
    a.evaluate(
      () => JSON.parse(localStorage.getItem("desktop-advisor-position")).edge,
    );
  for (const [edge, end] of [
    [0, [1, 430]],
    [1, [1359, 430]],
    [2, [680, 1]],
    [3, [680, 859]],
  ]) {
    await check(
      "11f skip taskbar on side " + edge + " during restore and drag",
      async () => {
        await a.evaluate((edge) => {
          sessionStorage.setItem("blocked", JSON.stringify([edge]));
          localStorage.setItem(
            "desktop-advisor-position",
            JSON.stringify({ edge, x: 0.5, y: 0.5 }),
          );
        }, edge);
        await a.reload();
        await a.waitForFunction(() => !!qa.rects);
        assert.equal(await savedEdge(), edge ^ 1);
        await checkGripPixels();
        const box = await grip.boundingBox();
        await a.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await a.mouse.down();
        await a.mouse.move(680, 430, { steps: 5 });
        await a.mouse.move(...end, { steps: 6 });
        await a.waitForTimeout(100);
        assert.equal(await a.locator(".da-ball").count(), 1);
        await a.mouse.up();
        assert.equal(await savedEdge(), -1);
        await a.locator(".da[data-motion=idle]").waitFor();
        const ball = await grip.boundingBox();
        assert.ok(ball.width === 56 && ball.height === 56);
        assert.ok(
          ball.x > 50 &&
            ball.x + ball.width < 1310 &&
            ball.y > 50 &&
            ball.y + ball.height < 810,
        );
        await a.mouse.move(300, 300);
      },
    );
  }
  await check(
    "11g follow taskbar changes including keyboard and tray reset",
    async () => {
      await grip.press("Space");
      assert.equal(await savedEdge(), 1);
      await a.evaluate(() => {
        qa.blocked = [1];
      });
      await a.waitForFunction(
        () =>
          JSON.parse(localStorage.getItem("desktop-advisor-position")).edge ===
          0,
      );
      await grip.press("Space");
      assert.equal(await savedEdge(), -1);
      await grip.press("Space");
      assert.equal(await savedEdge(), 0);
      await a.evaluate(() => qa.event("advisor-reset", qa.blocked));
      assert.equal(await savedEdge(), 0);
      await a.evaluate(() => {
        sessionStorage.removeItem("blocked");
        localStorage.setItem(
          "desktop-advisor-position",
          JSON.stringify({ edge: 2, x: 0.5, y: 0 }),
        );
      });
      await a.reload();
      await a.waitForFunction(() => !!qa.rects);
    },
  );
  await check(
    "13a move chat independently, clamp and restore after reload",
    async () => {
      await grip.press("Enter");
      await a.locator("textarea").fill("moving text");
      await dragPanel(1030, 420);
      await dragPanel(0, 0);
      const end = await dragPanel(460, 164);
      assert.equal(await a.locator("textarea").inputValue(), "moving text");
      await btn(a, "닫기").click();
      // Start the notification checks on a known horizontal bezel, after
      // the earlier simulated taskbar change and reset have settled.
      await a.evaluate(() =>
        localStorage.setItem(
          "desktop-advisor-position",
          JSON.stringify({ edge: 2, x: 0.5, y: 0 }),
        ),
      );
      await a.reload();
      await foldedTop();
      await grip.press("Enter");
      await panel.waitFor();
      assert.deepEqual(await panel.boundingBox(), end);
      await btn(a, "닫기").click();
    },
  );
  await check(
    "13b memo, search and history use the same movable panel",
    async () => {
      await menu("빠른 메모");
      await a.locator("textarea").fill("memo move");
      const moved = await dragPanel(132, 140);
      await a.locator("textarea").fill("");
      await menu("내 기록 찾기");
      assert.deepEqual(await panel.boundingBox(), moved);
      await dragPanel(348, 175);
      await menu("대화 이어가기");
      await dragPanel(410, 124);
    },
  );
  await open();
  await a.locator("textarea").fill("draft-keep");
  await sendMain("new-from-studio");
  await btn(m, "창 닫기").click();
  await check("01 hidden after close", () =>
    m.waitForFunction(() => !qa.visible, null, { timeout: 1700 }),
  );
  await check("04a active panel receives question", () =>
    wait(status(a), "new-from-studio"),
  );
  await check("07 pending blocks another send", async () => {
    assert.ok(await btn(a, "보내기").isDisabled());
  });
  await a.locator("textarea").press("Enter");
  await check("07b one request and draft retained", async () => {
    assert.equal(await m.evaluate(() => qa.requests.length), 1);
    assert.equal(await a.locator("textarea").inputValue(), "draft-keep");
  });
  await m.evaluate(() => qa.emitText("partial-output"));
  await wait(status(m), "partial-output", 3500);
  await check("04c live partial response", () =>
    wait(status(a), "partial-output"),
  );
  await finish("auto-reply");
  await check("04b active panel receives answer", () =>
    wait(status(a), "auto-reply"),
  );
  await check("07c send unlocks after reply", async () => {
    assert.ok(await btn(a, "보내기").isEnabled());
    assert.equal(await a.locator(".da-error").count(), 0);
  });
  await check("08 unsent text retained during refresh", async () =>
    assert.equal(await a.locator("textarea").inputValue(), "draft-keep"),
  );
  await open();
  await check("03 reopen sees saved answer", () =>
    wait(status(a), "auto-reply"),
  );
  await btn(a, "Studio 열기").click();
  await m.waitForFunction(() => qa.visible);
  await sendMain("wait-for-this");
  await open();
  await check("05a pending state", () => wait(status(a), "답변을 기다리고"));
  await finish("second-reply");
  await check("05b completed once", async () => {
    await wait(status(a), "second-reply");
    assert.equal(await status(a).getByText("second-reply").count(), 1);
  });
  await menu("대화 이어가기");
  await a.locator("input[type=search]").fill("live-preview");
  await sendMain("live-preview");
  await check("06a list changes", () =>
    row("live-preview").waitFor({ timeout: 1600 }),
  );
  await finish("preview-result");
  await check("06b search result refresh", async () => {
    await row("preview-result").waitFor({ timeout: 1600 });
    assert.equal(
      await a.locator("input[type=search]").inputValue(),
      "live-preview",
    );
  });
  await sendMain("separate-chat");
  await open("beta-qa");
  await a.locator("textarea").fill("branch-draft");
  await finish("only-in-alpha");
  await wait(status(m), "only-in-alpha");
  await check("08 branch isolation", async () => {
    assert.ok(!(await status(a).innerText()).includes("only-in-alpha"));
    assert.equal(await a.locator("textarea").inputValue(), "branch-draft");
  });
  await open();
  await sendMain("failure-case");
  await finish("QA-rejected", true);
  await check("09a remote failure visible", () =>
    wait(status(a), "QA-rejected"),
  );
  await sendMain("stop-from-studio");
  await btn(m, "답변 중지").click();
  await wait(status(m), "QA-stopped", 3000);
  await check("09c remote stop visible", () => wait(status(a), "QA-stopped"));
  await open();
  await a.locator("textarea").fill("stop-me");
  await btn(a, "보내기").click();
  await m.waitForFunction(() => qa.pending.size === 1);
  await check("09d existing thread streams before stop", async () => {
    await wait(status(a), "stop-me");
    await m.evaluate(() => qa.emitText("partial-before-stop"));
    await wait(status(a), "partial-before-stop");
  });
  await a.keyboard.press("Escape");
  await grip.focus();
  await grip.press("Enter");
  await btn(a, "중지").click();
  await check("09b local stop", () => wait(status(a), "QA-stopped"));
  await a.locator("textarea").fill("retry-once");
  await btn(a, "보내기").click();
  await m.waitForFunction(() => qa.pending.size === 1);
  await finish("retry-ok");
  await check("02 retry arrives both ways", async () => {
    await wait(status(a), "retry-ok");
    await wait(status(m), "retry-ok");
    assert.equal(await grip.getAttribute("data-unread"), null);
    assert.equal((await answers()).filter((x) => x === "retry-ok").length, 1);
  });
  await check("10 restored after re-opening panel", async () => {
    await wait(status(a), "stop-me");
    assert.equal(await status(a).getByText("retry-once").count(), 1);
  });
  await menu("빠른 메모");
  await a.locator("textarea").fill("memo-e2e");
  await btn(a, "저장").click();
  await check("11a memo search", async () => {
    await a.locator("aside h2").waitFor();
    await menu("내 기록 찾기");
    await a.locator("input[type=search]").fill("memo-e2e");
    await row("memo-e2e").waitFor();
    assert.equal(
      await m.evaluate(() =>
        qa.requests.some((t) => t.question === "memo-e2e"),
      ),
      false,
    );
  });
  await menu("동료에게 설명");
  await a.locator("textarea").fill("peer-e2e");
  await btn(a, "설명하기").click();
  await m.waitForFunction(() => qa.pending.size === 1);
  await check(
    "11m new peer question, streaming, draft and outside click",
    async () => {
      const box = a.locator("textarea");
      await wait(status(a), "peer-e2e");
      assert.equal(await box.inputValue(), "");
      await status(a).getByRole("status").waitFor();
      await box.fill("next-question");
      await box.press("Enter");
      assert.equal(await m.evaluate(() => qa.pending.size), 1);
      await m.evaluate(() => {
        qa.emitText("first");
        qa.emitText("-second", false);
      });
      await wait(status(a), "first-second");
      assert.equal(await status(a).getByRole("status").count(), 0);
      await a.mouse.click(20, 800);
      await status(a).waitFor({ state: "hidden" });
      await m.evaluate(() => qa.emitText("-third", false));
      await grip.press("Enter");
      await wait(status(a), "first-second-third");
      assert.equal(await box.inputValue(), "next-question");
      await m.evaluate(() => qa.emitText("row\n".repeat(80)));
      await a.waitForFunction(
        () => document.querySelector("[role=log]").scrollTop > 200,
      );
      await status(a).evaluate((el) => {
        el.scrollTop = 0;
      });
      await a.waitForFunction(
        () => document.querySelector("[role=log]").scrollTop === 0,
      );
      await m.evaluate(() => qa.emitText("last-line", false));
      await wait(status(a), "last-line");
      assert.equal(await status(a).evaluate((el) => el.scrollTop), 0);
      await a.evaluate(() => window.dispatchEvent(new Event("blur")));
      await status(a).waitFor({ state: "hidden" });
      assert.equal(await grip.getAttribute("data-unread"), null);
    },
  );
  await finish("peer-ok");
  await check(
    "11n hidden reply marks the dock and the detached grip",
    async () => {
      await a.locator('.da-grip[data-unread="edge"]').waitFor();
      assert.equal(await a.locator(".da-panel").count(), 0);
      assert.equal(await savedEdge(), 2);
      await a.waitForFunction(
        () => document.querySelector(".da-grip").offsetWidth === 140,
      );
      const notice = a.locator("canvas.da-notice");
      const green = () =>
        notice.evaluate((canvas) => {
          const data = canvas
            .getContext("2d")
            .getImageData(0, 0, canvas.width, canvas.height).data;
          return data.some(
            (v, i) =>
              i % 4 === 1 && v > 210 && data[i - 1] < 150 && data[i + 2] > 200,
          );
        });
      assert.ok(await green());
      await grip.press("Space");
      await a.locator('.da-grip[data-unread="pill"]').waitFor();
      await a.waitForFunction(
        () => document.querySelector(".da-grip").style.height === "29px",
      );
      assert.ok(await green());
      await grip.press("Space");
      await a.waitForFunction(
        () => document.querySelector(".da-grip").offsetHeight === 140,
      );
      assert.ok(await green());
      assert.equal((await grip.boundingBox()).width, 30);
      await grip.press("Space");
      await grip.press("ArrowDown");
      assert.equal(
        await btn(a, "대화 이어가기").getAttribute("data-unread"),
        "dot",
      );
      await a.keyboard.press("Escape");
      assert.equal(await grip.getAttribute("data-unread"), "pill");
    },
  );
  await check("11b peer isolated", async () => {
    await grip.press("Enter");
    await wait(status(a), "peer-ok");
    assert.equal(await grip.getAttribute("data-unread"), null);
    assert.equal(await a.locator("textarea").inputValue(), "next-question");
    assert.equal(await status(a).getByText("peer-e2e").count(), 1);
    assert.equal(await status(a).locator(".da-partial").count(), 0);
    assert.equal(await m.evaluate(() => qa.requests.at(-1).peer), true);
    assert.ok(!(await answers()).includes("peer-ok"));
  });
  await check(
    "13c moving a peer chat leaves the floating circle in place",
    async () => {
      await a.locator("canvas.da-notice").waitFor({ state: "detached" });
      await dragPanel(100, 200);
      assert.equal(await a.locator("textarea").inputValue(), "next-question");
    },
  );
  await check("11c new peer starts with no history", async () =>
    assert.equal(await m.evaluate(() => qa.requests.at(-1).history.length), 0),
  );
  await check(
    "11o closing with X, unrelated history, opening the unread reply",
    async () => {
      await btn(a, "닫기").click();
      await menu("대화 이어가기");
      await row("alpha-qa").click();
      await wait(status(a), "retry-ok");
      await a.locator("textarea").fill("hidden-answer");
      await btn(a, "보내기").click();
      await m.waitForFunction(() => qa.pending.size === 1);
      await btn(a, "닫기").click();
      await finish("unread-complete");
      await a.locator(".da-grip[data-unread]").waitFor();
      await menu("대화 이어가기");
      await row("alpha-qa").getByText("새 답변").waitFor();
      await row("beta-qa").click();
      await wait(status(a), "other-branch");
      assert.ok(await grip.getAttribute("data-unread"));
      await btn(a, "닫기").click();
      await grip.press("Enter");
      await wait(status(a), "unread-complete");
      assert.equal(await grip.getAttribute("data-unread"), null);
    },
  );
  await check("11p hidden error does not mark the widget", async () => {
    await a.locator("textarea").fill("hidden-error");
    await btn(a, "보내기").click();
    await m.waitForFunction(() => qa.pending.size === 1);
    await btn(a, "닫기").click();
    await finish("failed-while-hidden", true);
    await wait(status(m), "failed-while-hidden");
    await grip.press("Enter");
    await wait(status(a), "failed-while-hidden");
    assert.equal(await grip.getAttribute("data-unread"), null);
  });
  await check("12b restart restores the same saved conversation", async () => {
    const previous = await answers();
    await m.evaluate(() =>
      sessionStorage.setItem("restart", JSON.stringify(qa.documents)),
    );
    await m.reload();
    await input.waitFor();
    await open();
    await wait(status(a), "retry-ok");
    assert.deepEqual(await answers(), previous);
    assert.equal(await status(a).getByText("retry-ok").count(), 1);
    assert.equal(await m.evaluate(() => qa.requests.length), 0);
  });
  await m.evaluate(() => {
    qa.failSave = true;
    qa.visible = true;
  });
  await input.click();
  await m.keyboard.insertText("protect-save");
  await btn(m, "창 닫기").click();
  await check("12 failed save does not hide main", async () => {
    await wait(m.locator("body"), "저장 실패", 3000);
    assert.ok(await m.evaluate(() => qa.visible && !qa.destroyed));
  });
  assert.deepEqual(errors, []);
} finally {
  console.log(
    "checks",
    checks.length,
    "failed",
    checks.filter((x) => !x[1]).length,
  );
  await browser.close();
}
if (checks.some((x) => !x[1])) process.exitCode = 1;
