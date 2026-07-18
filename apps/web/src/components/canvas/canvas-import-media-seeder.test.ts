import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import {
  createCanvasImportSeedLifecycle,
  runCanvasImportSeed,
} from "../../lib/canvas-import-media-seed";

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
    });
    return true;
  }

  assert.equal(await attemptPlacement(true), true);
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
  let resolvePlacement: () => void = () => undefined;
  const placement = new Promise<void>((resolve) => {
    resolvePlacement = resolve;
  });
  const onSettledRef = {
    current: () => {
      firstCallbackCount += 1;
    },
  };
  const lifecycle = createCanvasImportSeedLifecycle(onSettledRef);

  assert.equal(lifecycle.begin("in-flight-media"), true);
  const runningImport = runCanvasImportSeed({
    placeMedia: () => {
      placementCount += 1;
      return placement;
    },
    requestSave: () => undefined,
    onSettled: lifecycle.settle,
    reportFailure: () => lifecycle.fail("in-flight-media"),
  });

  onSettledRef.current = () => {
    latestCallbackCount += 1;
  };
  assert.equal(lifecycle.begin("in-flight-media"), false);
  resolvePlacement();
  await runningImport;

  assert.equal(placementCount, 1);
  assert.equal(firstCallbackCount, 0);
  assert.equal(latestCallbackCount, 1);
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
  assert.doesNotMatch(source, /\[editor, media, onSettled\]/);
  assert.match(source, /\[editor, lifecycle, media\]/);
});
