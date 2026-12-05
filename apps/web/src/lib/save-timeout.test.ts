import assert from "node:assert/strict";
import test from "node:test";
import { CanvasSaveTimeoutError, runWithSaveTimeout } from "./save-timeout";

const SHORT_TIMEOUT_MS = 10;
const GENEROUS_TIMEOUT_MS = 60_000;

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
}

// A leaked `setTimeout` stays in the runtime's active resources until it fires, so comparing
// the active timer count before and after the primitive settles is a real leak check without
// mocking the clock. Test durations stay short because only the timeout cases wait on a timer.
function countActiveTimeoutResources(): number {
  return process.getActiveResourcesInfo().filter((resource) => resource === "Timeout").length;
}

function assertNoActiveTimerLeak(activeTimersBefore: number) {
  assert.equal(countActiveTimeoutResources(), activeTimersBefore);
}

// Node emits `unhandledRejection` only after the current turn's microtasks drain,
// so give the runtime one real macrotask turn before asserting that nothing leaked.
function waitForUnhandledRejectionCheck(): Promise<void> {
  return new Promise((checkDone) => setTimeout(checkDone, SHORT_TIMEOUT_MS * 3));
}

test("resolves with the operation value when it settles before the timeout", async () => {
  const result = await runWithSaveTimeout(Promise.resolve("saved"), GENEROUS_TIMEOUT_MS);
  assert.equal(result, "saved");
});

test("rejects with the original error identity when the operation fails before the timeout", async () => {
  const failure = new Error("save request failed");

  await assert.rejects(
    runWithSaveTimeout(Promise.reject(failure), GENEROUS_TIMEOUT_MS),
    (error: unknown) => {
      assert.equal(error, failure);
      return true;
    },
  );
});

test("rejects with CanvasSaveTimeoutError carrying the timeout when the operation never settles", async () => {
  const pending = deferred<never>();

  await assert.rejects(runWithSaveTimeout(pending.promise, SHORT_TIMEOUT_MS), (error: unknown) => {
    if (!(error instanceof CanvasSaveTimeoutError)) {
      assert.fail(`expected CanvasSaveTimeoutError, received ${String(error)}`);
    }
    assert.equal(error.timeoutMs, SHORT_TIMEOUT_MS);
    assert.equal(error.name, "CanvasSaveTimeoutError");
    assert.match(error.message, new RegExp(`${SHORT_TIMEOUT_MS}ms`));
    return true;
  });
});

test("does not report an unhandled rejection when the operation rejects after the timeout", async () => {
  const pending = deferred<never>();
  const unhandledRejections: unknown[] = [];
  const onUnhandledRejection = (reason: unknown) => {
    unhandledRejections.push(reason);
  };

  process.on("unhandledRejection", onUnhandledRejection);
  try {
    await assert.rejects(
      runWithSaveTimeout(pending.promise, SHORT_TIMEOUT_MS),
      CanvasSaveTimeoutError,
    );
    pending.reject(new Error("late save failure"));
    await waitForUnhandledRejectionCheck();
    assert.deepEqual(unhandledRejections, []);
  } finally {
    process.off("unhandledRejection", onUnhandledRejection);
  }
});

test("settles once: a late resolution cannot override the timeout rejection", async () => {
  const pending = deferred<number>();
  const wrapped = runWithSaveTimeout(pending.promise, SHORT_TIMEOUT_MS);

  await assert.rejects(wrapped, CanvasSaveTimeoutError);
  pending.resolve(42);
  await assert.rejects(wrapped, CanvasSaveTimeoutError);
});

test("leaves no active timeout timer when the operation resolves before the deadline", async () => {
  const activeTimersBefore = countActiveTimeoutResources();

  const result = await runWithSaveTimeout(Promise.resolve("saved"), GENEROUS_TIMEOUT_MS);

  assert.equal(result, "saved");
  assertNoActiveTimerLeak(activeTimersBefore);
});

test("leaves no active timeout timer when the operation rejects before the deadline", async () => {
  const activeTimersBefore = countActiveTimeoutResources();

  await assert.rejects(
    runWithSaveTimeout(Promise.reject(new Error("save failed")), GENEROUS_TIMEOUT_MS),
    /save failed/,
  );
  assertNoActiveTimerLeak(activeTimersBefore);
});

test("leaves no active timeout timer after the deadline rejects", async () => {
  const activeTimersBefore = countActiveTimeoutResources();

  await assert.rejects(
    runWithSaveTimeout(new Promise<never>(() => {}), SHORT_TIMEOUT_MS),
    CanvasSaveTimeoutError,
  );
  assertNoActiveTimerLeak(activeTimersBefore);
});

test("throws TypeError synchronously for non-positive or non-finite timeout values", () => {
  const pending = deferred<never>();
  const invalidTimeouts = [0, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];

  for (const timeoutMs of invalidTimeouts) {
    assert.throws(
      () => runWithSaveTimeout(pending.promise, timeoutMs),
      (error: unknown) => {
        if (!(error instanceof TypeError)) {
          assert.fail(`expected TypeError, received ${String(error)}`);
        }
        assert.ok(!(error instanceof CanvasSaveTimeoutError));
        return true;
      },
    );
  }
});
