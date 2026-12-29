import assert from "node:assert/strict";
import test from "node:test";
import { describeStudioFailure } from "./studio-failure";

const failed = { status: "failed", errorCode: null } as const;

test("only a billed installation promises a refund", () => {
  assert.match(describeStudioFailure(failed, "en", true), /refunded/);
  for (const task of [
    failed,
    { status: "cancelled", errorCode: null } as const,
    { status: "failed", errorCode: "content_policy_violation" } as const,
  ]) {
    assert.doesNotMatch(describeStudioFailure(task, "zh-CN", false), /退回/);
    assert.doesNotMatch(describeStudioFailure(task, "en", false), /refund/);
  }
});

test("a self-hosted safety rejection is told apart from a general failure", () => {
  const blocked = { status: "failed", errorCode: "content_policy_violation" } as const;
  assert.notEqual(
    describeStudioFailure(blocked, "en", false),
    describeStudioFailure(failed, "en", false),
  );
});
