// Browser-only workspace, simulated storage and Advisor. No native access.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const page = await browser.newPage({ viewport: { width: 1240, height: 860 } });
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e);
  console.error(e);
});
page.setDefaultTimeout(6000);
const base = path.resolve("dist");
await page.route("**/*", (r) => {
  const url = new URL(r.request().url()),
    file = path.resolve(
      base,
      "." + (url.pathname === "/" ? "/index.html" : url.pathname),
    );
  return url.origin === "http://localhost" &&
    file.startsWith(base + path.sep) &&
    fs.existsSync(file)
    ? r.fulfill({ path: file })
    : r.abort();
});
await page.addInitScript(() => {
  const docs = JSON.parse(sessionStorage.getItem("docs") || "null") ?? [
    {
      name: "a.md",
      revision: "a",
      text: "---\ntitle: 기존 원고\nupdated: 1234\nsources: []\n---\n첫 단락\n\n## 원래 제목\n그대로 유지",
    },
    {
      name: "b.md",
      revision: "b",
      text: "---\ntitle: 빠른 메모\nupdated: 2345\nsources: []\n---\n한 줄 메모\n두 번째 줄",
    },
    {
      name: "studio.json",
      revision: "c",
      text: JSON.stringify({
        version: 1,
        history: [],
        pins: [],
        scratch: {},
        days: {},
        topics: [
          {
            id: "study",
            title: "비용 비교",
            focus: "q",
            at: 1,
            plans: [],
            questions: [
              {
                id: "q",
                title: "무엇을 비교할까?",
                note: "처음 적은 내용",
                at: 1,
                chat: [
                  {
                    id: "t",
                    question: "다시 생각한 점",
                    answer: "비공개 AI 답변",
                    time: 222,
                  },
                ],
              },
            ],
          },
        ],
      }),
    },
  ];
  let num = 1;
  window.qa = { docs, requests: [], fail: false };
  window.isTauri = true;
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  window.__TAURI_INTERNALS__ = {
    metadata: {
      currentWindow: { label: "main" },
      currentWebview: { label: "main" },
    },
    transformCallback() {
      return num++;
    },
    unregisterCallback() {},
    async invoke(cmd, args) {
      if (cmd === "load_workspace")
        return {
          path: "qa",
          library: { folder: "", notes: [], skipped: 0 },
          documents: structuredClone(docs),
        };
      if (cmd === "save_document") {
        if (window.qa.fail) throw Error("저장 시험");
        let f = docs.find((d) => d.name === args.name);
        if (!f) {
          f = { name: args.name };
          docs.push(f);
        }
        f.text = args.text;
        f.revision = String(num++);
        sessionStorage.setItem("docs", JSON.stringify(docs));
        return f.revision;
      }
      if (cmd === "ask_codex") {
        window.qa.requests.push(args.question);
        return JSON.stringify({
          focus: "비용을 어떻게 비교할까?",
          opening: "처음엔?",
          view: "그 뒤는?",
          end: "결론은?",
          later: "그다음 질문",
        });
      }
      if (cmd === "codex_limits")
        return { plan: "qa", allowed: true, buckets: [] };
      return false;
    },
  };
});
const button = (name, area = page.locator(".wv")) =>
  area.getByRole("button", { name, exact: true });
const label = (name) => page.getByLabel(name, { exact: true });
const check = async (desc) => {
  await page.waitForTimeout(180);
  const overflow = await page
    .locator("main")
    .evaluate((el) => el.scrollWidth - el.clientWidth);
  assert(overflow <= 2, desc + " overflow " + overflow);
  if (process.env.WEAVE_SHOTS)
    await page.screenshot({
      path: path.join(process.env.WEAVE_SHOTS, desc + ".png"),
    });
};
try {
  await page.goto("http://localhost");
  await page.locator(".topicHome").getByText("기록으로 쓰기").click();
  await page
    .locator(".wvPick")
    .filter({ hasText: "다시 생각한 점" })
    .locator("input")
    .check();
  await page
    .locator(".wvPick")
    .filter({ hasText: "두 번째 줄" })
    .locator("input")
    .check();
  await check("pick");
  await button("Advisor에게 글감 제안받기").click();
  assert(
    (await label("Codex에 보낼 내용").inputValue()).includes("두 번째 줄"),
  );
  assert.equal(await page.evaluate(() => qa.requests.length), 0);
  await button("확인하고 보내기").click();
  await button("이 질문 선택").click();
  await button("첫 문장 쓰기").click();
  await label("첫 문장").fill("내가 쓴 첫 문장");
  await check("first");
  await page.waitForTimeout(700);
  assert.equal(await page.evaluate(() => qa.docs.length), 3);
  await page.reload();
  await page
    .locator(".topicHome")
    .getByText("기록으로 쓰기", { exact: false })
    .first()
    .click();
  assert.equal(await page.locator(".wvText").inputValue(), "내가 쓴 첫 문장");
  await button("근거 대조").click();
  await label("공식 문서 주소").fill("https://example.org/docs");
  await label("대조할 원문").fill("공개하지 않을 구절");
  await label("공식 설명").fill("공식 설명의 범위");
  await label("공식 설명과 출처를 본문에 넣기").check();
  await label("원문에서 이 설명과 적용 범위를 확인했어요").check();
  await check("proof");
  await button("판단의 변화").click();
  await label("내 견해").fill("내 해석");
  await button("결론과 제목").click();
  await label("결론").fill("내 결론");
  await label("이제 제목 붙이기").fill("제목 시험");
  await label("가정이나 계산 예시도 넣기").check();
  await label("가정과 예시").fill("가정한 예시");
  await button("한 편 읽기").click();
  await check("preview");
  await label("문단별 출처 보기").check();
  await button("내 원고에 비공개로 저장").click();
  await page.locator(".editor").waitFor();
  await page.waitForTimeout(700);
  let docs = await page.evaluate(() => qa.docs);
  assert.equal(docs.length, 4);
  const txt = docs.at(-1).text;
  assert.match(
    txt,
    /내가 쓴 첫 문장.*공식 설명의 범위.*https:\/\/example.org\/docs.*내 해석.*가정한 예시.*내 결론/s,
  );
  assert.doesNotMatch(
    txt,
    /공개하지 않을 구절|비공개 AI 답변|다시 생각한 점|두 번째 줄/,
  );
  console.log("PASS new, source boundary, reload");
  await page
    .locator(".rail summary")
    .filter({ hasText: "내 원고" })
    .locator("button")
    .last()
    .click();
  await page
    .locator(".draftCard")
    .getByText("기존 원고", { exact: true })
    .click();
  await page.locator(".topicBridge").getByText("기록으로 이어 쓰기").click();
  await page
    .getByLabel("문단을 넣을 위치", { exact: false })
    .selectOption({ index: 1 });
  await page
    .locator(".wvPick")
    .filter({ hasText: "두 번째 줄" })
    .locator("input")
    .check();
  await button("내 말 다듬기").click();
  await page.locator(".wvOriginal").evaluate((e) => e.setSelectionRange(5, 9));
  await label("내 견해").fill("여기에 추가");
  await button("근거 구분").click();
  await page.evaluate(() => (qa.fail = true));
  await button("독자 화면").click();
  await page.setViewportSize({ width: 850, height: 740 });
  await check("append");
  await button("이 원고에 추가").click();
  await page.getByText("저장 실패", { exact: true }).first().waitFor();
  assert(await button("이 원고에 추가").isVisible());
  await page.evaluate(() => (qa.fail = false));
  await page.keyboard.press("Control+s");
  await page.getByText("저장됨", { exact: true }).first().waitFor();
  await page.evaluate(() => (qa.fail = true));
  await button("이 원고에 추가").click();
  await page.locator(".editor").waitFor();
  await page.getByText("저장 실패", { exact: true }).first().waitFor();
  await page.evaluate(() => (qa.fail = false));
  await page.keyboard.press("Control+s");
  await page.waitForTimeout(800);
  docs = await page.evaluate(() => qa.docs);
  assert(
    docs[0].text.endsWith(
      "첫 단락\n\n여기에 추가\n\n## 원래 제목\n그대로 유지",
    ),
  );
  assert.equal(
    JSON.parse(docs[2].text).studies.a.versions[0].body,
    "첫 단락\n\n## 원래 제목\n그대로 유지",
  );
  assert.equal(docs.length, 4);
  await page.reload();
  await page.locator(".editor").waitFor();
  assert.equal(
    (await page.locator(".cm-content").first().innerText()).split("여기에 추가")
      .length,
    2,
  );
  console.log("PASS existing, failure retry, version, no duplication");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
