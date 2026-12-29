import assert from "node:assert/strict";
import test from "node:test";
import { env } from "@/env";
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

test("in the desktop app the task's payer decides whether a refund is mentioned", () => {
  const selfHost = env.VITE_SELF_HOST_MODE;
  env.VITE_SELF_HOST_MODE = true;
  try {
    assert.match(describeStudioFailure({ ...failed, provider: "desktop_cloud" }, "en"), /refunded/);
    assert.doesNotMatch(describeStudioFailure({ ...failed, provider: "fal" }, "en"), /refund/);
  } finally {
    env.VITE_SELF_HOST_MODE = selfHost;
  }
});

test("Cloud problems name their cause instead of a general failure", () => {
  const reason = (errorCode: string) =>
    describeStudioFailure({ status: "failed", errorCode }, "en");
  assert.match(reason("CLOUD_BALANCE_EMPTY"), /balance is too low/);
  assert.match(reason("CLOUD_FEATURE_UNAVAILABLE"), /doesn't support this yet/);
  assert.match(reason("PRICE_CHANGED"), /price changed/);
});

test("a model Cloud cannot run asks for another model", () => {
  const task = { status: "failed", errorCode: "MODEL_PROVIDER_UNAVAILABLE" } as const;
  const cloud = { ...task, provider: "desktop_cloud" };
  assert.match(describeStudioFailure(cloud, "en"), /Choose another model/);
  assert.doesNotMatch(describeStudioFailure(task, "en"), /Choose another model/);
});
