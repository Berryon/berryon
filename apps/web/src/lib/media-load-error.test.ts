import assert from "node:assert/strict";
import test from "node:test";
import {
  INITIAL_MEDIA_LOAD_RETRY,
  mediaLoadFailed,
  mediaLoadRemountKey,
  mediaLoadRetried,
  mediaLoadSucceeded,
  shouldShowPrimaryImageError,
} from "./media-load-error";

const url = "https://img.berryon.art/media/one.png";

test("a load failure stays visible until the same URL loads successfully", () => {
  const failed = mediaLoadFailed(INITIAL_MEDIA_LOAD_RETRY);
  assert.deepEqual(failed, { attempt: 0, failed: true });
  assert.equal(mediaLoadFailed(failed), failed);

  const retried = mediaLoadRetried(failed);
  assert.deepEqual(retried, { attempt: 1, failed: true });
  assert.equal(mediaLoadSucceeded(retried).failed, false);
  assert.deepEqual(mediaLoadSucceeded(retried), { attempt: 1, failed: false });
  assert.equal(mediaLoadSucceeded(INITIAL_MEDIA_LOAD_RETRY), INITIAL_MEDIA_LOAD_RETRY);
});

test("retry increments the remount key while the URL itself stays identical", () => {
  const first = mediaLoadRemountKey(url, 0);
  const second = mediaLoadRemountKey(url, 1);
  const retriedTwice = mediaLoadRetried(
    mediaLoadRetried(mediaLoadFailed(INITIAL_MEDIA_LOAD_RETRY)),
  );
  const third = mediaLoadRemountKey(url, retriedTwice.attempt);

  assert.notEqual(first, second);
  assert.ok(first.startsWith(url));
  assert.ok(second.startsWith(url));
  assert.ok(third.startsWith(url));
  assert.equal(mediaLoadRemountKey(url, 0), first);
});

test("the error shows only when the failed frame has no loaded visible fallback", () => {
  const current = [{ requestId: 0, phase: "current" } as const];
  const withPending = [
    { requestId: 0, phase: "current" } as const,
    { requestId: 1, phase: "pending" } as const,
  ];
  // An unloaded current frame has nothing visible behind it.
  assert.equal(shouldShowPrimaryImageError(current, 0, new Set()), true);
  // A failed pending variant keeps the already loaded current image and stays silent.
  assert.equal(shouldShowPrimaryImageError(withPending, 1, new Set([0])), false);
  // The same pending failure is visible when the retained current frame never loaded either.
  assert.equal(shouldShowPrimaryImageError(withPending, 1, new Set()), true);
  // A frame that already loaded once is never reported as a fresh failure.
  assert.equal(shouldShowPrimaryImageError(current, 0, new Set([0])), false);
  assert.equal(
    shouldShowPrimaryImageError([{ requestId: 0, phase: "previous" }], 0, new Set()),
    false,
  );
});

test("retry bookkeeping never calls the network or submits generation work", () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (() => {
    calls += 1;
    return Promise.reject(new Error("retry must not fetch"));
  }) as typeof fetch;
  try {
    const failed = mediaLoadFailed(INITIAL_MEDIA_LOAD_RETRY);
    const retried = mediaLoadRetried(mediaLoadRetried(failed));
    mediaLoadSucceeded(retried);
    mediaLoadRemountKey(url, retried.attempt);
    shouldShowPrimaryImageError([{ requestId: 0, phase: "current" }], 0, new Set());
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(calls, 0);
});
