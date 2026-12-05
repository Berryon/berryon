import assert from "node:assert/strict";
import test from "node:test";
import {
  isNodeFlowDownloadBusy,
  runNodeFlowDownload,
  subscribeNodeFlowDownload,
} from "./node-flow-download-controller.ts";

test("download batches run one at a time and the second request is ignored", async () => {
  let release: (() => void) | null = null;
  const first = runNodeFlowDownload(
    () =>
      new Promise<void>((resolve) => {
        release = resolve;
      }),
  );
  assert.equal(isNodeFlowDownloadBusy(), true);
  let secondRan = false;
  const second = await runNodeFlowDownload(async () => {
    secondRan = true;
  });
  assert.equal(second, false);
  assert.equal(secondRan, false);

  assert.ok(release);
  (release as () => void)();
  assert.equal(await first, true);
  assert.equal(isNodeFlowDownloadBusy(), false);
  assert.equal(await runNodeFlowDownload(async () => {}), true);
});

test("download subscribers see busy transitions and can unsubscribe", async () => {
  const states: boolean[] = [];
  let release: (() => void) | null = null;
  const unsubscribe = subscribeNodeFlowDownload(() => states.push(isNodeFlowDownloadBusy()));
  const run = runNodeFlowDownload(
    () =>
      new Promise<void>((resolve) => {
        release = resolve;
      }),
  );
  unsubscribe();
  assert.ok(release);
  (release as () => void)();
  await run;
  assert.deepEqual(states, [true]);
  assert.equal(isNodeFlowDownloadBusy(), false);
});

test("a throwing subscriber cannot wedge the shared gate", async () => {
  const unsubscribe = subscribeNodeFlowDownload(() => {
    throw new Error("subscriber failed");
  });
  let ran = false;
  assert.equal(
    await runNodeFlowDownload(async () => {
      ran = true;
    }),
    true,
  );
  assert.equal(ran, true);
  assert.equal(isNodeFlowDownloadBusy(), false);
  unsubscribe();
  assert.equal(await runNodeFlowDownload(async () => {}), true);
});

test("a failing batch resets the shared gate", async () => {
  await assert.rejects(() =>
    runNodeFlowDownload(async () => {
      throw new Error("boom");
    }),
  );
  assert.equal(isNodeFlowDownloadBusy(), false);
  assert.equal(await runNodeFlowDownload(async () => {}), true);
});
