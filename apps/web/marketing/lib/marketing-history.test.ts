import assert from "node:assert/strict";
import test from "node:test";
import { MARKETING_LOCALES } from "./i18n";
import { formatHistoryCredits, isHistoryQueueDelayed } from "./marketing-history";

test("history distinguishes settled charges, holds, refunds, and unsettled terminal tasks", () => {
  const task = {
    creditsReserved: 24,
    creditsReservationStatus: "consumed",
    status: "succeeded",
  } as const;
  assert.equal(formatHistoryCredits(task, "zh-CN"), "本次消耗 24 积分");
  assert.equal(formatHistoryCredits({ ...task, creditsReserved: 0 }, "zh-CN"), "本次消耗 0 积分");
  assert.equal(
    formatHistoryCredits(
      { ...task, status: "queued", creditsReservationStatus: "reserved" },
      "zh-CN",
    ),
    "预留 24 积分",
  );
  assert.equal(
    formatHistoryCredits(
      { ...task, status: "cancelled", creditsReservationStatus: "refunded" },
      "zh-CN",
    ),
    "已退回 24 积分",
  );
  assert.equal(
    formatHistoryCredits(
      { ...task, status: "failed", creditsReservationStatus: "reserved" },
      "zh-CN",
    ),
    "24 积分待结算",
  );
  assert.equal(
    formatHistoryCredits({ ...task, creditsReservationStatus: "pending" }, "zh-CN"),
    "积分尚未预留",
  );
  for (const locale of MARKETING_LOCALES) {
    assert.ok(formatHistoryCredits(task, locale).includes("24"));
    assert.ok(!formatHistoryCredits(task, locale).includes("{count}"));
  }
});

test("only queued tasks waiting at least one minute show the cancellation hint", () => {
  const task = { status: "queued", createdAt: "2026-09-07T00:00:00Z" } as const;
  const start = Date.parse(task.createdAt);
  assert.equal(isHistoryQueueDelayed(task, start + 59_999), false);
  assert.equal(isHistoryQueueDelayed(task, start + 60_000), true);
  assert.equal(
    isHistoryQueueDelayed({ ...task, status: "awaiting_submission" }, start + 60_000),
    true,
  );
  assert.equal(isHistoryQueueDelayed({ ...task, status: "running" }, start + 60_000), false);
  assert.equal(isHistoryQueueDelayed({ ...task, status: "succeeded" }, start + 60_000), false);
  assert.equal(isHistoryQueueDelayed({ ...task, createdAt: "unknown" }, start), false);
});
