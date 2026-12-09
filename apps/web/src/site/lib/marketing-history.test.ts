import assert from "node:assert/strict";
import test from "node:test";
import { MARKETING_LOCALES } from "./i18n";
import { formatHistoryCharge, isHistoryQueueDelayed } from "./marketing-history";

test("history distinguishes settled charges, holds, refunds, and unsettled terminal tasks", () => {
  const task = {
    reservedMicroUsd: 573_750,
    chargedMicroUsd: 303_750,
    reservationStatus: "consumed",
    status: "succeeded",
  } as const;
  // Settled tasks report the final charge, not the reservation.
  assert.equal(formatHistoryCharge(task, "zh-CN"), "本次扣费 $0.304");
  assert.equal(formatHistoryCharge({ ...task, chargedMicroUsd: null }, "zh-CN"), "本次扣费 $0.574");
  assert.equal(
    formatHistoryCharge({ ...task, status: "queued", reservationStatus: "reserved" }, "zh-CN"),
    "预扣 $0.574",
  );
  assert.equal(
    formatHistoryCharge({ ...task, status: "cancelled", reservationStatus: "refunded" }, "zh-CN"),
    "已退回 $0.574",
  );
  assert.equal(
    formatHistoryCharge({ ...task, status: "failed", reservationStatus: "reserved" }, "zh-CN"),
    "$0.574 待结算",
  );
  assert.equal(formatHistoryCharge({ ...task, reservationStatus: "pending" }, "zh-CN"), "尚未扣费");
  for (const locale of MARKETING_LOCALES) {
    assert.ok(formatHistoryCharge(task, locale).includes("$0.304"));
    assert.ok(!formatHistoryCharge(task, locale).includes("{count}"));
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
