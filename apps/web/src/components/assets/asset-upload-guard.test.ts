import assert from "node:assert/strict";
import test from "node:test";
import { createAssetUploadGuard } from "./asset-upload-guard";

const item = (name: string, size: number) => ({ file: new File(["x".repeat(size)], name) });

function started(...items: ReturnType<typeof item>[]) {
  const guard = createAssetUploadGuard();
  guard.sync("alice");
  const batch = guard.start("alice", items);
  assert.ok(batch);
  return { guard, batch };
}

test("progress follows the bytes of the whole batch", () => {
  const { guard, batch } = started(item("small.png", 100), item("large.mp4", 300));
  assert.deepEqual(guard.progress(batch), {
    completed: 0,
    total: 2,
    fraction: 0,
    fileName: "small.png",
    processing: false,
  });
  assert.equal(guard.send(batch, 0.5)?.fraction, 0.125);
  assert.equal(guard.send(batch, 1)?.processing, true);
  assert.deepEqual(guard.complete(batch), {
    completed: 1,
    total: 2,
    fraction: 0.25,
    fileName: "large.mp4",
    processing: false,
  });
  assert.equal(guard.send(batch, 0.5)?.fraction, 0.625);
  const last = guard.complete(batch);
  assert.equal(last?.fraction, 1);
  assert.equal(last?.fileName, "large.mp4");
});

test("updates that change nothing on screen are skipped and progress never goes back", () => {
  const { guard, batch } = started(item("clip.mp4", 1000));
  assert.ok(guard.send(batch, 0.5));
  assert.equal(guard.send(batch, 0.501), null);
  assert.equal(guard.send(batch, 0.2), null);
  assert.equal(guard.progress(batch).fraction, 0.501);
});

test("a second attempt starts the file over", () => {
  const { guard, batch } = started(item("clip.mp4", 1000));
  guard.send(batch, 1);
  const restarted = guard.send(batch, 0);
  assert.equal(restarted?.fraction, 0);
  assert.equal(restarted?.processing, false);
});

test("empty files count by number", () => {
  const { guard, batch } = started(item("a", 0), item("b", 0));
  assert.equal(guard.progress(batch).fraction, 0);
  assert.equal(guard.complete(batch)?.fraction, 0.5);
});

test("later files join the running batch of the same scope only", () => {
  const { guard, batch } = started(item("a", 100));
  guard.send(batch, 0.5);
  assert.equal(guard.append("alice", [item("b", 100)]), batch);
  assert.equal(guard.progress(batch).total, 2);
  assert.equal(guard.progress(batch).fraction, 0.25);
  assert.equal(guard.append("bob", [item("c", 100)]), null);
  assert.equal(guard.canStart("alice"), false);
  assert.equal(guard.canStart("alice", true), true);
  guard.finish(batch);
  assert.equal(guard.append("alice", [item("d", 100)]), null);
});

test("cancel, a new scope and unmount abort the request, finishing does not", () => {
  for (const stop of ["cancel", "sync", "unmount"] as const) {
    const { guard, batch } = started(item("a", 100));
    if (stop === "sync") guard.sync("bob");
    else guard[stop]();
    assert.equal(batch.controller.signal.aborted, true, stop);
    assert.equal(batch.cancelled, stop === "cancel");
    assert.equal(guard.isCurrent(batch), false);
    assert.equal(guard.send(batch, 1), null);
  }
  const { guard, batch } = started(item("a", 100));
  guard.finish(batch);
  assert.equal(batch.controller.signal.aborted, false);
  assert.ok(guard.start("alice", [item("b", 100)]));
});
