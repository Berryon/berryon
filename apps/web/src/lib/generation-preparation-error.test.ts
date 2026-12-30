import assert from "node:assert/strict";
import test from "node:test";
import { env } from "@/env";
import { canvasErrors } from "@/locales/en/canvas-errors";
import { nodeFlow } from "@/locales/en/node-flow";
import {
  getNodeFlowErrorKey,
  getNodeFlowErrorSubKey,
  resolveGenerationErrorMessage,
} from "./generation-preparation-error";

const translate = (_key: string, defaultValue: string) => defaultValue;

function withSelfHost(value: boolean, run: () => void) {
  const original = env.VITE_SELF_HOST_MODE;
  env.VITE_SELF_HOST_MODE = value;
  try {
    run();
  } finally {
    env.VITE_SELF_HOST_MODE = original;
  }
}

test("a lost result promises a refund only on the hosted service", () => {
  const overrides = { deliveryTimeout: "Your balance was refunded.", translate };

  withSelfHost(false, () => {
    assert.equal(
      resolveGenerationErrorMessage("GENERATION_DELIVERY_TIMEOUT", overrides),
      "Your balance was refunded.",
    );
    assert.equal(getNodeFlowErrorSubKey("GENERATION_DELIVERY_TIMEOUT"), "deliveryTimeout");
  });
  withSelfHost(true, () => {
    const message = resolveGenerationErrorMessage("GENERATION_DELIVERY_TIMEOUT", overrides);
    assert.equal(message, canvasErrors.generation.resultUnknown);
    assert.doesNotMatch(message ?? "", /refund|returned/i);
    assert.equal(getNodeFlowErrorSubKey("GENERATION_DELIVERY_TIMEOUT"), "resultUnknown");
  });
});

test("storage and key failures explain what to check", () => {
  for (const [code, key] of [
    ["GENERATION_STORAGE_FAILED", "storageFailed"],
    ["BYOK_CREDENTIALS_UNAVAILABLE", "keyUnavailable"],
  ] as const) {
    assert.equal(resolveGenerationErrorMessage(code, { translate }), canvasErrors.generation[key]);
    assert.equal(getNodeFlowErrorSubKey(code), key);
    assert.ok(nodeFlow.errors[key]);
  }
});

test("desktop AI source failures name the cause in both canvases", () => {
  assert.equal(getNodeFlowErrorKey("AI_SOURCE_REQUIRED"), "errors.source");
  assert.equal(getNodeFlowErrorKey("CLOUD_UNREACHABLE"), "errors.cloudUnreachable");
  assert.equal(getNodeFlowErrorKey("CLOUD_UPLOAD_FAILED"), "errors.cloudUpload");
  assert.match(resolveGenerationErrorMessage("CLOUD_BALANCE_EMPTY") ?? "", /balance is too low/);
  assert.match(resolveGenerationErrorMessage("PRICE_CHANGED") ?? "", /price changed/);
});

test("retired models have a selection error in both canvas views", () => {
  assert.equal(
    resolveGenerationErrorMessage("MODEL_RETIRED", { translate }),
    canvasErrors.generation.modelRetired,
  );
  assert.equal(getNodeFlowErrorKey("MODEL_RETIRED"), "errors.modelRetired");
});
