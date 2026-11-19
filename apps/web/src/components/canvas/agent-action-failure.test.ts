import assert from "node:assert/strict";
import test from "node:test";
import { ERROR_CODES } from "@repo/shared";
import { getAgentActionFailureCta } from "./agent-action-failure";

test("insufficient credits offers a recharge CTA instead of a dead retry", () => {
  assert.deepEqual(getAgentActionFailureCta(ERROR_CODES.INSUFFICIENT_CREDITS), {
    kind: "recharge",
  });
  assert.deepEqual(getAgentActionFailureCta(ERROR_CODES.PAYMENT_REQUIRED), { kind: "recharge" });
});

test("limit and subscription failures offer an upgrade CTA", () => {
  assert.deepEqual(getAgentActionFailureCta(ERROR_CODES.LIMIT_REACHED), { kind: "upgrade" });
  assert.deepEqual(getAgentActionFailureCta(ERROR_CODES.SUBSCRIPTION_REQUIRED), {
    kind: "upgrade",
  });
});

test("a blocked prompt never offers a replay", () => {
  assert.deepEqual(getAgentActionFailureCta(ERROR_CODES.GENERATION_CONTENT_BLOCKED), {
    kind: "none",
  });
});

test("reference failures require a new selection before submitting again", () => {
  assert.deepEqual(getAgentActionFailureCta("MODEL_REFERENCE_NOT_FOUND"), { kind: "none" });
  assert.deepEqual(getAgentActionFailureCta("MODEL_REFERENCE_LIMIT_EXCEEDED"), { kind: "none" });
});

test("other failures replay the turn", () => {
  assert.deepEqual(getAgentActionFailureCta(ERROR_CODES.PROVIDER_EXECUTION_FAILED), {
    kind: "retry",
  });
  assert.deepEqual(getAgentActionFailureCta(undefined), { kind: "retry" });
});
