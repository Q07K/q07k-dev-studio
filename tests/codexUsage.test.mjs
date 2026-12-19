import assert from "node:assert/strict";
import test from "node:test";
import {
  planName,
  quotaArc,
  quotaRings,
  rows,
  summary,
} from "../src/codexUsage.ts";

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

test("rings show the short window first and omit expired or unavailable limits", () => {
  const bucket = quota.buckets[0];
  const reversed = {
    buckets: [
      { ...bucket, primary: bucket.secondary, secondary: bucket.primary },
    ],
  };
  assert.deepEqual(
    quotaRings(reversed, 1000).map((r) => [r.minutes, r.remaining]),
    [
      [300, 69],
      [10080, 0],
    ],
  );
  assert.deepEqual(
    quotaRings(quota, 2_000_000).map((r) => r.minutes),
    [10080],
  );
  assert.deepEqual(quotaRings({ ...quota, allowed: false }, 1000), []);
  assert.deepEqual(
    quotaRings({ buckets: [{ ...bucket, limitId: "other" }] }, 1000),
    [],
  );
});

test("the weekly ring keeps its position if the five-hour limit is missing", () => {
  const bucket = quota.buckets[0];
  assert.deepEqual(
    quotaRings(quota, 1000).map((r) => r.ring),
    ["outer", "inner"],
  );
  assert.deepEqual(
    quotaRings({ buckets: [{ ...bucket, primary: null }] }, 1000).map(
      (r) => r.ring,
    ),
    ["inner"],
  );
  assert.deepEqual(
    quotaRings(
      {
        buckets: [
          {
            ...bucket,
            primary: { ...bucket.primary, windowDurationMins: 15 },
            secondary: null,
          },
        ],
      },
      1000,
    ),
    [],
  );
});

test("round caps preserve the displayed fraction and distinguish empty, low and full", () => {
  for (const radius of [42, 23]) {
    assert.equal(quotaArc(radius, 0).kind, "empty");
    assert.equal(quotaArc(radius, 1).kind, "dot");
    assert.equal(quotaArc(radius, 100).kind, "full");
    for (const value of [65, 89, 99.9]) {
      const arc = quotaArc(radius, value);
      assert.equal(arc.kind, "arc");
      const sweep = arc.length / radius + 2 * Math.asin(6.5 / radius);
      assert.ok(Math.abs(sweep / (2 * Math.PI) - value / 100) < 1e-8);
    }
  }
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
