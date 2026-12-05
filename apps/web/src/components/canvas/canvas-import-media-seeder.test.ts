import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import {
  createCanvasImportSeedLifecycle,
  runCanvasImportSeed,
} from "../../lib/canvas-import-media-seed";

function createDeferred() {
  let resolvePromise: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    resolvePromise = resolve;
  });
  return { promise, resolve: resolvePromise };
}

function createRejectableDeferred() {
  let rejectPromise: (error: Error) => void = () => undefined;
  const promise = new Promise<void>((_, reject) => {
    rejectPromise = reject;
  });
  return { promise, reject: rejectPromise };
}

test("failed media placement reports the failure and settles once without saving", async () => {
  const placementError = new Error("invalid media URL");
  let saveCount = 0;
  let settledCount = 0;
  const reportedErrors: unknown[] = [];

  await runCanvasImportSeed({
    placeMedia: () => Promise.reject(placementError),
    requestSave: () => {
      saveCount += 1;
    },
    onSettled: () => {
      settledCount += 1;
    },
    reportFailure: (error) => reportedErrors.push(error),
  });

  assert.equal(saveCount, 0);
  assert.equal(settledCount, 1);
  assert.deepEqual(reportedErrors, [placementError]);
});

test("successful media placement requests a save and settles once", async () => {
  let saveCount = 0;
  let settledCount = 0;
  let failureCount = 0;

  await runCanvasImportSeed({
    placeMedia: () => Promise.resolve(),
    requestSave: () => {
      saveCount += 1;
    },
    onSettled: () => {
      settledCount += 1;
    },
    reportFailure: () => {
      failureCount += 1;
    },
  });

  assert.equal(saveCount, 1);
  assert.equal(settledCount, 1);
  assert.equal(failureCount, 0);
});

test("failed placement releases the same media id for a later retry", async () => {
  let settledCount = 0;
  let placementCount = 0;
  let saveCount = 0;
  const lifecycle = createCanvasImportSeedLifecycle({
    current: () => {
      settledCount += 1;
    },
  });
  lifecycle.attach("same-media");

  async function attemptPlacement(shouldFail: boolean) {
    const attempt = lifecycle.begin("same-media");
    if (!attempt) return false;
    await runCanvasImportSeed({
      placeMedia: async () => {
        placementCount += 1;
        if (shouldFail) throw new Error("decode failed");
      },
      requestSave: () => {
        saveCount += 1;
      },
      onSettled: lifecycle.settle,
      reportFailure: () => lifecycle.fail("same-media", attempt),
      onCancelled: () => lifecycle.cancel("same-media", attempt),
      onSucceeded: () => lifecycle.complete("same-media", attempt),
      isCancelled: () => !lifecycle.canCommit("same-media", attempt),
    });
    return true;
  }

  assert.equal(await attemptPlacement(true), true);
  lifecycle.detach("same-media");
  lifecycle.attach("same-media");
  assert.equal(await attemptPlacement(false), true);
  assert.equal(placementCount, 2);
  assert.equal(saveCount, 1);
  assert.equal(settledCount, 2);
  assert.equal(lifecycle.begin("same-media"), null);
});

test("updating callback identity does not restart or block an in-flight import", async () => {
  let firstCallbackCount = 0;
  let latestCallbackCount = 0;
  let placementCount = 0;
  const placement = createDeferred();
  const onSettledRef = {
    current: () => {
      firstCallbackCount += 1;
    },
  };
  const lifecycle = createCanvasImportSeedLifecycle(onSettledRef);

  lifecycle.attach("in-flight-media");
  const attempt = lifecycle.begin("in-flight-media");
  assert.ok(attempt);
  const runningImport = runCanvasImportSeed({
    placeMedia: () => {
      placementCount += 1;
      return placement.promise;
    },
    requestSave: () => undefined,
    onSettled: lifecycle.settle,
    reportFailure: () => lifecycle.fail("in-flight-media", attempt),
    onCancelled: () => lifecycle.cancel("in-flight-media", attempt),
    onSucceeded: () => lifecycle.complete("in-flight-media", attempt),
    isCancelled: () => !lifecycle.canCommit("in-flight-media", attempt),
  });

  onSettledRef.current = () => {
    latestCallbackCount += 1;
  };
  assert.equal(lifecycle.begin("in-flight-media"), null);
  placement.resolve();
  await runningImport;

  assert.equal(placementCount, 1);
  assert.equal(firstCallbackCount, 0);
  assert.equal(latestCallbackCount, 1);
});

test("StrictMode replay reattaches the original same-id import", async () => {
  let placementCount = 0;
  let saveCount = 0;
  let settledCount = 0;
  const placement = createDeferred();
  const lifecycle = createCanvasImportSeedLifecycle({
    current: () => {
      settledCount += 1;
    },
  });

  lifecycle.attach("strict-media");
  const attempt = lifecycle.begin("strict-media");
  assert.ok(attempt);
  const runningImport = runCanvasImportSeed({
    placeMedia: () => {
      placementCount += 1;
      return placement.promise;
    },
    requestSave: () => {
      saveCount += 1;
    },
    onSettled: lifecycle.settle,
    reportFailure: () => lifecycle.fail("strict-media", attempt),
    onCancelled: () => lifecycle.cancel("strict-media", attempt),
    onSucceeded: () => lifecycle.complete("strict-media", attempt),
    isCancelled: () => !lifecycle.canCommit("strict-media", attempt),
  });

  lifecycle.detach("strict-media");
  lifecycle.attach("strict-media");
  assert.equal(lifecycle.begin("strict-media"), null);
  placement.resolve();
  await runningImport;

  assert.equal(placementCount, 1);
  assert.equal(saveCount, 1);
  assert.equal(settledCount, 1);
});

test("a real detach before placement resolves neither saves nor settles", async () => {
  let saveCount = 0;
  let settledCount = 0;
  const placement = createDeferred();
  const lifecycle = createCanvasImportSeedLifecycle({
    current: () => {
      settledCount += 1;
    },
  });

  lifecycle.attach("unmounted-media");
  const attempt = lifecycle.begin("unmounted-media");
  assert.ok(attempt);
  const runningImport = runCanvasImportSeed({
    placeMedia: () => placement.promise,
    requestSave: () => {
      saveCount += 1;
    },
    onSettled: lifecycle.settle,
    reportFailure: () => lifecycle.fail("unmounted-media", attempt),
    onCancelled: () => lifecycle.cancel("unmounted-media", attempt),
    onSucceeded: () => lifecycle.complete("unmounted-media", attempt),
    isCancelled: () => !lifecycle.canCommit("unmounted-media", attempt),
  });

  lifecycle.detach("unmounted-media");
  placement.resolve();
  await runningImport;

  assert.equal(saveCount, 0);
  assert.equal(settledCount, 0);
  lifecycle.attach("unmounted-media");
  assert.ok(lifecycle.begin("unmounted-media"));
});

test("an active placement failure settles and releases the attempt", async () => {
  let settledCount = 0;
  const lifecycle = createCanvasImportSeedLifecycle({
    current: () => {
      settledCount += 1;
    },
  });
  lifecycle.attach("failed-media");
  const attempt = lifecycle.begin("failed-media");
  assert.ok(attempt);

  await runCanvasImportSeed({
    placeMedia: () => Promise.reject(new Error("decode failed")),
    requestSave: () => assert.fail("failed placement must not save"),
    onSettled: lifecycle.settle,
    reportFailure: () => lifecycle.fail("failed-media", attempt),
    onCancelled: () => lifecycle.cancel("failed-media", attempt),
    onSucceeded: () => lifecycle.complete("failed-media", attempt),
    isCancelled: () => !lifecycle.canCommit("failed-media", attempt),
  });

  assert.equal(settledCount, 1);
  assert.ok(lifecycle.begin("failed-media"));
});

test("an inactive placement failure neither saves nor settles and releases the attempt", async () => {
  let settledCount = 0;
  const placement = createRejectableDeferred();
  const lifecycle = createCanvasImportSeedLifecycle({
    current: () => {
      settledCount += 1;
    },
  });
  lifecycle.attach("inactive-failure");
  const attempt = lifecycle.begin("inactive-failure");
  assert.ok(attempt);
  const runningImport = runCanvasImportSeed({
    placeMedia: () => placement.promise,
    requestSave: () => assert.fail("failed placement must not save"),
    onSettled: lifecycle.settle,
    reportFailure: () => lifecycle.fail("inactive-failure", attempt),
    onCancelled: () => lifecycle.cancel("inactive-failure", attempt),
    onSucceeded: () => lifecycle.complete("inactive-failure", attempt),
    isCancelled: () => !lifecycle.canCommit("inactive-failure", attempt),
  });

  lifecycle.detach("inactive-failure");
  placement.reject(new Error("decode failed"));
  await runningImport;

  assert.equal(settledCount, 0);
  lifecycle.attach("inactive-failure");
  assert.ok(lifecycle.begin("inactive-failure"));
});

test("deferred A to B to A reuses A and only the active A saves and settles", async () => {
  let aPlacementCount = 0;
  let aSaveCount = 0;
  let bPlacementCount = 0;
  let bSaveCount = 0;
  let settledCount = 0;
  const aPlacement = createDeferred();
  const bPlacement = createDeferred();
  const lifecycle = createCanvasImportSeedLifecycle({
    current: () => {
      settledCount += 1;
    },
  });

  lifecycle.attach("media-a");
  const aAttempt = lifecycle.begin("media-a");
  assert.ok(aAttempt);
  const aImport = runCanvasImportSeed({
    placeMedia: () => {
      aPlacementCount += 1;
      return aPlacement.promise;
    },
    requestSave: () => {
      aSaveCount += 1;
    },
    onSettled: lifecycle.settle,
    reportFailure: () => lifecycle.fail("media-a", aAttempt),
    onCancelled: () => lifecycle.cancel("media-a", aAttempt),
    onSucceeded: () => lifecycle.complete("media-a", aAttempt),
    isCancelled: () => !lifecycle.canCommit("media-a", aAttempt),
  });

  lifecycle.detach("media-a");
  lifecycle.attach("media-b");
  const bAttempt = lifecycle.begin("media-b");
  assert.ok(bAttempt);
  const bImport = runCanvasImportSeed({
    placeMedia: () => {
      bPlacementCount += 1;
      return bPlacement.promise;
    },
    requestSave: () => {
      bSaveCount += 1;
    },
    onSettled: lifecycle.settle,
    reportFailure: () => lifecycle.fail("media-b", bAttempt),
    onCancelled: () => lifecycle.cancel("media-b", bAttempt),
    onSucceeded: () => lifecycle.complete("media-b", bAttempt),
    isCancelled: () => !lifecycle.canCommit("media-b", bAttempt),
  });

  lifecycle.detach("media-b");
  lifecycle.attach("media-a");
  assert.equal(lifecycle.begin("media-a"), null);

  bPlacement.resolve();
  await bImport;
  assert.equal(bPlacementCount, 1);
  assert.equal(bSaveCount, 0);
  assert.equal(settledCount, 0);

  aPlacement.resolve();
  await aImport;

  assert.equal(aPlacementCount, 1);
  assert.equal(aSaveCount, 1);
  assert.equal(settledCount, 1);
  assert.equal(lifecycle.begin("media-a"), null);
});

test("CanvasImportMediaSeeder logs placement failures through the settled runner", () => {
  const source = readFileSync(
    resolve(import.meta.dirname, "canvas-import-media-seeder.tsx"),
    "utf8",
  );

  assert.match(source, /runCanvasImportSeed\(\{/);
  assert.match(source, /onSettled:\s*lifecycle\.settle/);
  assert.match(source, /reportFailure:\s*\(error\)\s*=>/);
  assert.match(source, /lifecycle\.fail\(currentMedia\.id, attempt\)/);
  assert.match(source, /console\.error\("Failed to import media into canvas:", error\)/);
  assert.match(source, /const onSettledRef = useRef\(onSettled\)/);
  assert.match(source, /onSettledRef\.current = onSettled/);
  assert.match(source, /lifecycle\.attach\(currentMedia\.id\)/);
  assert.match(source, /lifecycle\.detach\(currentMedia\.id\)/);
  assert.match(source, /const attempt = lifecycle\.begin\(currentMedia\.id\)/);
  assert.match(source, /lifecycle\.cancel\(currentMedia\.id, attempt\)/);
  assert.match(source, /lifecycle\.complete\(currentMedia\.id, attempt\)/);
  assert.match(
    source,
    /isCancelled:\s*\(\)\s*=>\s*!lifecycle\.canCommit\(currentMedia\.id, attempt\)/,
  );
  assert.doesNotMatch(source, /let cancelled = false/);
  assert.doesNotMatch(source, /\[editor, media, onSettled\]/);
  assert.match(source, /\[editor, lifecycle, media, ready\]/);
});
