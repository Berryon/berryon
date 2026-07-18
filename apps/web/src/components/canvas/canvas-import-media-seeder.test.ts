import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { runCanvasImportSeed } from "../../lib/canvas-import-media-seed";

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

test("CanvasImportMediaSeeder logs placement failures through the settled runner", () => {
  const source = readFileSync(
    resolve(import.meta.dirname, "canvas-import-media-seeder.tsx"),
    "utf8",
  );

  assert.match(source, /runCanvasImportSeed\(\{/);
  assert.match(source, /onSettled,/);
  assert.match(source, /reportFailure:\s*\(error\)\s*=>/);
  assert.match(source, /console\.error\("Failed to import media into canvas:", error\)/);
});
