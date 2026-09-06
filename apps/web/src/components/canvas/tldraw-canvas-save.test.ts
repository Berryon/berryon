import assert from "node:assert/strict";
import test from "node:test";
import { createCanvasSaveQueue, saveBeforeCanvasDeparture } from "../../lib/canvas-save-queue";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("canvas saves serialize snapshots and an old completion leaves newer edits dirty", async () => {
  const queue = createCanvasSaveQueue();
  const first = deferred();
  const starts: number[] = [];
  queue.markDirty();
  const one = queue.save(async () => {
    starts.push(1);
    await first.promise;
  });
  await Promise.resolve();
  queue.markDirty();
  const two = queue.save(async () => {
    starts.push(2);
  });
  assert.deepEqual(starts, [1]);
  first.resolve();
  await one;
  assert.equal(queue.isDirty(), true);
  await two;
  assert.equal(queue.isDirty(), false);
  assert.deepEqual(starts, [1, 2]);
});

test("failed saves remain dirty and permit a later successful retry", async () => {
  const queue = createCanvasSaveQueue();
  queue.markDirty();
  await assert.rejects(
    queue.save(async () => {
      throw new Error("offline");
    }),
  );
  assert.equal(queue.isDirty(), true);
  await queue.save(async () => {});
  assert.equal(queue.isDirty(), false);
});

test("departure waits for persistence and stays when saving fails or new edits arrive", async () => {
  const queue = createCanvasSaveQueue();
  queue.markDirty();
  const first = deferred();
  const decisions: string[] = [];
  const save = async () => {
    await queue.save(() => first.promise);
    return true;
  };
  const departure = saveBeforeCanvasDeparture(
    save,
    queue.isDirty,
    () => decisions.push("leave"),
    () => decisions.push("stay"),
  );
  await Promise.resolve();
  assert.equal(decisions.length, 0);
  first.resolve();
  await departure;
  assert.deepEqual(decisions, ["leave"]);
  await saveBeforeCanvasDeparture(
    async () => false,
    queue.isDirty,
    () => decisions.push("leave"),
    () => decisions.push("stay"),
  );
  await saveBeforeCanvasDeparture(
    async () => {
      queue.markDirty();
      return true;
    },
    queue.isDirty,
    () => decisions.push("leave"),
    () => decisions.push("stay"),
  );
  assert.deepEqual(decisions, ["leave", "stay", "stay"]);
  assert.equal(
    createCanvasSaveQueue().isDirty(),
    false,
    "another project owns an independent queue",
  );
});
