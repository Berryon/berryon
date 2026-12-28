import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { useRechargeStore } from "../stores/use-recharge-store.ts";
import {
  classifyNodeFlowTtsError,
  describeNodeFlowTtsFailure,
  openNodeFlowTtsPurchase,
  shouldResetNodeFlowTtsAttempt,
} from "./node-flow-tts-error.ts";

afterEach(() => useRechargeStore.getState().close());

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}:${JSON.stringify(options)}` : key;

test("classifies 402 INSUFFICIENT_BALANCE, 429 retry windows, and terminal retry codes", () => {
  assert.deepEqual(classifyNodeFlowTtsError({ status: 402, code: "INSUFFICIENT_BALANCE" }), {
    kind: "insufficientBalance",
  });
  assert.deepEqual(classifyNodeFlowTtsError({ status: 429, details: { retryAfterSeconds: 7.1 } }), {
    kind: "rateLimited",
    retryAfterSeconds: 8,
  });
  assert.deepEqual(classifyNodeFlowTtsError({ status: 429, details: { retryAfterSeconds: 0 } }), {
    kind: "rateLimited",
    retryAfterSeconds: null,
  });
  assert.deepEqual(classifyNodeFlowTtsError({ status: 429, details: "oops" }), {
    kind: "rateLimited",
    retryAfterSeconds: null,
  });
  for (const [status, code] of [
    [429, "TTS_ATTEMPTS_EXHAUSTED"],
    [409, "TTS_ASSET_MISSING"],
    [502, "AUDIO_TASK_FAILED"],
    [409, "TTS_REQUEST_KEY_MISMATCH"],
  ] as const) {
    assert.deepEqual(classifyNodeFlowTtsError({ status, code }), { kind: "other" });
    assert.equal(shouldResetNodeFlowTtsAttempt({ status, code }), true);
  }
  assert.equal(shouldResetNodeFlowTtsAttempt({ status: 429, code: "RATE_LIMITED" }), false);
});

test("everything else, including storage limits and non-errors, stays generic", () => {
  assert.deepEqual(classifyNodeFlowTtsError({ status: 402, code: "INSUFFICIENT_STORAGE" }), {
    kind: "other",
  });
  assert.deepEqual(classifyNodeFlowTtsError(new Error("network down")), { kind: "other" });
  assert.deepEqual(classifyNodeFlowTtsError(null), { kind: "other" });
  assert.deepEqual(classifyNodeFlowTtsError("402"), { kind: "other" });
});

test("describes failures with the requested locale namespace", () => {
  const stale = { status: 409, code: "QUOTE_CHANGED" };
  assert.equal(describeNodeFlowTtsFailure(stale, t, "audio", "generic"), "refreshPrice");
  assert.equal(shouldResetNodeFlowTtsAttempt(stale), false);
  assert.equal(
    describeNodeFlowTtsFailure(
      { status: 402, code: "INSUFFICIENT_BALANCE" },
      t,
      "audio",
      "generic",
    ),
    "audio.insufficientBalance",
  );
  assert.equal(
    describeNodeFlowTtsFailure(
      { status: 429, details: { retryAfterSeconds: 30 } },
      t,
      "audioNode",
      "generic",
    ),
    'audioNode.retryAfter:{"seconds":30}',
  );
  assert.equal(
    describeNodeFlowTtsFailure({ status: 429 }, t, "audioNode", "generic"),
    "audioNode.rateLimited",
  );
  assert.equal(describeNodeFlowTtsFailure(new Error("x"), t, "audio", "generic"), "generic");
});

test("opens the top-up dialog when there is no signed-in user to prompt", async () => {
  assert.equal(useRechargeStore.getState().isOpen, false);
  await openNodeFlowTtsPurchase();
  assert.equal(useRechargeStore.getState().isOpen, true);
  assert.equal(useRechargeStore.getState().reason, "insufficient_balance");
});
