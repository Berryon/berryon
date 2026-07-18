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
    if (!lifecycle.begin("same-media")) return false;
    await runCanvasImportSeed({
      placeMedia: async () => {
        placementCount += 1;
        if (shouldFail) throw new Error("decode failed");
      },
      requestSave: () => {
        saveCount += 1;
      },
      onSettled: lifecycle.settle,
      reportFailure: () => lifecycle.fail("same-media"),
      isCancelled: () => !lifecycle.isActive("same-media"),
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
  assert.equal(lifecycle.begin("same-media"), false);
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
  assert.equal(lifecycle.begin("in-flight-media"), true);
  const runningImport = runCanvasImportSeed({
    placeMedia: () => {
      placementCount += 1;
      return placement.promise;
    },
    requestSave: () => undefined,
    onSettled: lifecycle.settle,
    reportFailure: () => lifecycle.fail("in-flight-media"),
    isCancelled: () => !lifecycle.isActive("in-flight-media"),
  });

  onSettledRef.current = () => {
    latestCallbackCount += 1;
  };
  assert.equal(lifecycle.begin("in-flight-media"), false);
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
  assert.equal(lifecycle.begin("strict-media"), true);
  const runningImport = runCanvasImportSeed({
    placeMedia: () => {
      placementCount += 1;
      return placement.promise;
    },
    requestSave: () => {
      saveCount += 1;
    },
    onSettled: lifecycle.settle,
    reportFailure: () => lifecycle.fail("strict-media"),
    isCancelled: () => !lifecycle.isActive("strict-media"),
  });

  lifecycle.detach("strict-media");
  lifecycle.attach("strict-media");
  assert.equal(lifecycle.begin("strict-media"), false);
  placement.resolve();
  await runningImport;

  assert.equal(placementCount, 1);
  assert.equal(saveCount, 1);
  assert.equal(settledCount, 1);
});

test("a real detach without reattach does not settle the import", async () => {
  let settledCount = 0;
  const placement = createDeferred();
  const lifecycle = createCanvasImportSeedLifecycle({
    current: () => {
      settledCount += 1;
    },
  });

  lifecycle.attach("unmounted-media");
  assert.equal(lifecycle.begin("unmounted-media"), true);
  const runningImport = runCanvasImportSeed({
    placeMedia: () => placement.promise,
    requestSave: () => undefined,
    onSettled: lifecycle.settle,
    reportFailure: () => lifecycle.fail("unmounted-media"),
    isCancelled: () => !lifecycle.isActive("unmounted-media"),
  });

  lifecycle.detach("unmounted-media");
  placement.resolve();
  await runningImport;

  assert.equal(settledCount, 0);
});

test("changing media ids makes the older operation inactive", async () => {
  let settledCount = 0;
  const oldPlacement = createDeferred();
  const lifecycle = createCanvasImportSeedLifecycle({
    current: () => {
      settledCount += 1;
    },
  });

  lifecycle.attach("old-media");
  assert.equal(lifecycle.begin("old-media"), true);
  const oldImport = runCanvasImportSeed({
    placeMedia: () => oldPlacement.promise,
    requestSave: () => undefined,
    onSettled: lifecycle.settle,
    reportFailure: () => lifecycle.fail("old-media"),
    isCancelled: () => !lifecycle.isActive("old-media"),
  });

  lifecycle.detach("old-media");
  lifecycle.attach("new-media");
  assert.equal(lifecycle.begin("new-media"), true);
  assert.equal(lifecycle.isActive("old-media"), false);
  assert.equal(lifecycle.isActive("new-media"), true);
  oldPlacement.resolve();
  await oldImport;

  assert.equal(settledCount, 0);
});

test("CanvasImportMediaSeeder logs placement failures through the settled runner", () => {
  const source = readFileSync(
    resolve(import.meta.dirname, "canvas-import-media-seeder.tsx"),
    "utf8",
  );

  assert.match(source, /runCanvasImportSeed\(\{/);
  assert.match(source, /onSettled:\s*lifecycle\.settle/);
  assert.match(source, /reportFailure:\s*\(error\)\s*=>/);
  assert.match(source, /lifecycle\.fail\(currentMedia\.id\)/);
  assert.match(source, /console\.error\("Failed to import media into canvas:", error\)/);
  assert.match(source, /const onSettledRef = useRef\(onSettled\)/);
  assert.match(source, /onSettledRef\.current = onSettled/);
  assert.match(source, /lifecycle\.attach\(currentMedia\.id\)/);
  assert.match(source, /lifecycle\.detach\(currentMedia\.id\)/);
  assert.match(source, /isCancelled:\s*\(\)\s*=>\s*!lifecycle\.isActive\(currentMedia\.id\)/);
  assert.doesNotMatch(source, /let cancelled = false/);
  assert.doesNotMatch(source, /\[editor, media, onSettled\]/);
  assert.match(source, /\[editor, lifecycle, media\]/);
});
