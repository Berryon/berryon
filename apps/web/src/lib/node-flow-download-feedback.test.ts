import assert from "node:assert/strict";
import test from "node:test";
import {
  clampNodeFlowDownloadProgress,
  getNodeFlowDownloadOutcome,
} from "./node-flow-download-feedback";

test("zero failures report success, including an empty result", () => {
  assert.deepEqual(getNodeFlowDownloadOutcome(2, 0), {
    kind: "success",
    downloaded: 2,
    failed: 0,
  });
  assert.deepEqual(getNodeFlowDownloadOutcome(0, 0), {
    kind: "success",
    downloaded: 0,
    failed: 0,
  });
});

test("only failures report failed and keep the failed count", () => {
  assert.deepEqual(getNodeFlowDownloadOutcome(0, 3), {
    kind: "failed",
    downloaded: 0,
    failed: 3,
  });
  assert.deepEqual(getNodeFlowDownloadOutcome(-2, 4), {
    kind: "failed",
    downloaded: 0,
    failed: 4,
  });
});

test("mixed results report partial with both counts", () => {
  assert.deepEqual(getNodeFlowDownloadOutcome(2, 1), {
    kind: "partial",
    downloaded: 2,
    failed: 1,
  });
});

test("negative and non-finite counts are treated as zero", () => {
  assert.deepEqual(getNodeFlowDownloadOutcome(Number.NaN, 2), {
    kind: "failed",
    downloaded: 0,
    failed: 2,
  });
  assert.deepEqual(getNodeFlowDownloadOutcome(1, Number.NaN), {
    kind: "success",
    downloaded: 1,
    failed: 0,
  });
  assert.deepEqual(getNodeFlowDownloadOutcome(-1, -2), {
    kind: "success",
    downloaded: 0,
    failed: 0,
  });
  assert.deepEqual(getNodeFlowDownloadOutcome(Number.POSITIVE_INFINITY, 0), {
    kind: "success",
    downloaded: 0,
    failed: 0,
  });
});

test("fractional counts are truncated for display", () => {
  assert.deepEqual(getNodeFlowDownloadOutcome(1.9, 0), {
    kind: "success",
    downloaded: 1,
    failed: 0,
  });
  assert.deepEqual(getNodeFlowDownloadOutcome(0.4, 1.2), {
    kind: "failed",
    downloaded: 0,
    failed: 1,
  });
});

test("progress clamps to the target range", () => {
  assert.deepEqual(clampNodeFlowDownloadProgress(5, 3), { completed: 3, total: 3 });
  assert.deepEqual(clampNodeFlowDownloadProgress(-2, 4), { completed: 0, total: 4 });
  assert.deepEqual(clampNodeFlowDownloadProgress(1, 4), { completed: 1, total: 4 });
});

test("progress truncates the completed count", () => {
  assert.deepEqual(clampNodeFlowDownloadProgress(1.9, 4), { completed: 1, total: 4 });
  assert.deepEqual(clampNodeFlowDownloadProgress(3.99, 4), { completed: 3, total: 4 });
});

test("an unusable total reports 0/0", () => {
  assert.deepEqual(clampNodeFlowDownloadProgress(2, 0), { completed: 0, total: 0 });
  assert.deepEqual(clampNodeFlowDownloadProgress(2, -3), { completed: 0, total: 0 });
  assert.deepEqual(clampNodeFlowDownloadProgress(2, Number.NaN), { completed: 0, total: 0 });
  assert.deepEqual(clampNodeFlowDownloadProgress(2, Number.POSITIVE_INFINITY), {
    completed: 0,
    total: 0,
  });
});

test("non-finite completed counts collapse to zero", () => {
  assert.deepEqual(clampNodeFlowDownloadProgress(Number.NaN, 4), { completed: 0, total: 4 });
  assert.deepEqual(clampNodeFlowDownloadProgress(Number.NEGATIVE_INFINITY, 4), {
    completed: 0,
    total: 4,
  });
});

test("helpers are pure and never touch the network or document state", () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (() => {
    calls += 1;
    return Promise.reject(new Error("download feedback must not fetch"));
  }) as typeof fetch;
  try {
    const outcome = getNodeFlowDownloadOutcome(1, 1);
    const progress = clampNodeFlowDownloadProgress(1, 2);
    assert.equal(outcome.kind, "partial");
    assert.deepEqual(progress, { completed: 1, total: 2 });
    assert.deepEqual(getNodeFlowDownloadOutcome(2, 1), {
      kind: "partial",
      downloaded: 2,
      failed: 1,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(calls, 0);
});
