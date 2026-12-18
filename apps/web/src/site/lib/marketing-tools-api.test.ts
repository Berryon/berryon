import assert from "node:assert/strict";
import test from "node:test";
import {
  canReplaceMarketingToolReference,
  consumePendingMarketingGeneration,
  estimateMarketingToolMicroUsd,
  readStorage,
  removeStorage,
  storageKey,
  writeStorage,
} from "./marketing-tools-api";

test("marketing quotes use the same default dimensions as generation for GPT Image models", () => {
  for (const modelId of ["gpt-image-2.5-flare", "gpt-image-2.5-sunburst"]) {
    assert.equal(
      estimateMarketingToolMicroUsd(undefined, { modelId, aspectRatio: "auto" }),
      41_880,
    );
    assert.equal(estimateMarketingToolMicroUsd(undefined, { modelId, aspectRatio: "1:1" }), 41_880);
    assert.equal(estimateMarketingToolMicroUsd(undefined, { modelId, aspectRatio: "4:5" }), 90_000);
  }
  assert.equal(
    estimateMarketingToolMicroUsd(undefined, { modelId: "gpt-image-2", aspectRatio: "auto" }),
    108_000,
  );
});

test("reference replacement is allowed only when no submission or task is in flight", () => {
  assert.equal(canReplaceMarketingToolReference(false, false), true);
  assert.equal(canReplaceMarketingToolReference(true, false), false);
  assert.equal(canReplaceMarketingToolReference(false, true), false);
  assert.equal(canReplaceMarketingToolReference(true, true), false);
});

test("pending login resumes exactly once, and cancellation or a lost upload cannot generate later", (t) => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const entries = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => entries.get(key) ?? null,
        setItem: (key: string, value: string) => entries.set(key, value),
        removeItem: (key: string) => entries.delete(key),
      },
    },
  });
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
  });
  const key = storageKey("ai-character-sheet-generator", "pending-generate");
  const token = "current-mounted-login-attempt";
  const ready = { ready: true, canSubmit: true, expectedToken: token };
  writeStorage(key, token);
  assert.equal(consumePendingMarketingGeneration(key, { ...ready, ready: false }), false);
  assert.equal(readStorage(key), token, "keep pending while session or draft is loading");
  assert.equal(consumePendingMarketingGeneration(key, ready), true);
  assert.equal(consumePendingMarketingGeneration(key, ready), false, "never submit twice");

  writeStorage(key, token);
  removeStorage(key); // Closing the auth modal cancels its generation intent.
  assert.equal(
    consumePendingMarketingGeneration(key, ready),
    false,
    "unrelated sign-in must not resume a cancelled request",
  );

  writeStorage(key, token);
  assert.equal(consumePendingMarketingGeneration(key, { ...ready, canSubmit: false }), false);
  assert.equal(readStorage(key), null, "mobile redirect cannot restore the required File");
  assert.equal(
    consumePendingMarketingGeneration(key, ready),
    false,
    "selecting a new File later requires an explicit submit",
  );

  for (const staleToken of ["1", "previous-mounted-login-attempt"]) {
    writeStorage(key, staleToken);
    assert.equal(consumePendingMarketingGeneration(key, ready), false);
    assert.equal(readStorage(key), null, "discard legacy or mismatched attempts");
  }
  writeStorage(key, token);
  assert.equal(consumePendingMarketingGeneration(key, { ...ready, expectedToken: null }), false);
  assert.equal(
    readStorage(key),
    null,
    "SPA revisit or mobile return has no matching mounted attempt",
  );
});
