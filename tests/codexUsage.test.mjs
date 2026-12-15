import assert from "node:assert/strict";
import test from "node:test";
import { planName, rows, summary } from "../src/codexUsage.ts";

const quota = {
  plan: "plus",
  allowed: true,
  buckets: [
    {
      limitId: "codex",
      primary: { usedPercent: 31, windowDurationMins: 300, resetsAt: 2000 },
      secondary: {
        usedPercent: 100,
        windowDurationMins: 10080,
        resetsAt: 8000,
      },
    },
  ],
};

test("show the reported plan, remaining percentages and reset times in milliseconds", () => {
  assert.equal(planName(quota.plan), "ChatGPT Plus");
  assert.equal(summary(quota, 1000), "5시간 69% · 주간 0% 남음");
  assert.equal(rows(quota)[0].reset, 2_000_000);
});

test("an elapsed reset time does not imply access or a full quota", () => {
  assert.equal(summary(quota, 2_000_001), "한도 다시 확인");
  assert.equal(
    summary({ ...quota, allowed: false }, 2_000_001),
    "기본 제공량 사용 제한",
  );
});

test("preserve model-specific periods and omit missing windows", () => {
  const extra = {
    limitId: "extra",
    limitName: "다른 모델",
    primary: {
      usedPercent: 102,
      windowDurationMins: 15,
      resetsAt: null,
    },
  };
  const limits = { buckets: [...quota.buckets, extra] };
  assert.equal(summary(limits, 1000), summary(quota, 1000));
  const all = rows(limits);
  assert.equal(all.length, 3);
  assert.equal(all[2].label, "15분");
  assert.equal(all[2].remaining, 0);
  assert.equal(all[2].reset, null);
  assert.equal(summary({ buckets: [extra] }, 1000), "모델별 한도 보기");
  assert.equal(summary({ buckets: [] }, 1000), "한도 정보 없음");
  assert.equal(planName(null), "Codex");
});
