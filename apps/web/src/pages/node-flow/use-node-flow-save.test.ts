import assert from "node:assert/strict";
import test from "node:test";
import type { NodeFlowDocument } from "@repo/shared";
import { ApiError, deferred, flush, setup } from "./use-node-flow-test-harness.ts";

function move(harness: ReturnType<typeof setup>, x: number) {
  harness.render().change((doc) => ({ ...doc, viewport: { ...doc.viewport, x } }));
}
async function exhaust(harness: ReturnType<typeof setup>) {
  await flush();
  for (const delay of [2600, 5100, 10100]) {
    harness.advance(delay);
    await flush();
  }
}

test("third failure reports once; edits and automatic flushes cannot bypass cooldown or clear drafts", async () => {
  let offline = true;
  const harness = setup({
    autosave: true,
    persist: async () => {
      if (offline) throw new Error("offline");
    },
  });
  move(harness, 1);
  const pending = harness.render().save();
  await flush();
  harness.advance(2600);
  await flush();
  assert.equal(harness.render().persistFailed, false);
  harness.advance(5100);
  await flush();
  assert.equal(harness.render().persistFailed, true);
  assert.deepEqual(harness.errors, ["persist.repeatedFailure"]);
  move(harness, 2);
  harness.advance(10100);
  assert.equal(await pending, false);
  assert.equal(harness.snapshots.length, 4);
  assert.equal(
    harness.snapshots.every((snapshot) => snapshot.viewport.x === 1),
    true,
  );
  assert.equal(harness.render().dirty, true);
  assert.equal(harness.blocksNavigation(), true);
  move(harness, 3);
  harness.advance(700);
  await flush();
  assert.equal(harness.snapshots.length, 4);
  offline = false;
  harness.advance(24300);
  await flush();
  assert.deepEqual(
    harness.snapshots.map((snapshot) => snapshot.revision),
    [1, 1, 1, 1, 1, 2],
  );
  assert.equal(harness.snapshots.at(-1)?.viewport.x, 3);
  assert.equal(harness.render().dirty, false);
  assert.equal(harness.render().persistFailed, false);
  assert.equal(harness.render().saveError, null);
  assert.deepEqual(harness.errors, ["persist.repeatedFailure"]);
});

test("manual retry coalesces a waiting cycle and immediately restarts cooldown", async () => {
  let offline = true;
  const harness = setup({
    persist: async () => {
      if (offline) throw new Error("offline");
    },
  });
  move(harness, 1);
  const first = harness.render().save();
  await flush();
  const second = harness.render().retryPersist();
  await flush();
  assert.equal(harness.snapshots.length, 1);
  await exhaust(harness);
  assert.deepEqual(await Promise.all([first, second]), [false, false]);
  offline = false;
  assert.equal(await harness.render().retryPersist(), true);
  assert.equal(harness.snapshots.length, 5);
  harness.advance(100000);
  await flush();
  assert.equal(harness.snapshots.length, 5);
});

test("a lost PATCH response is confirmed on 409, retains later edits, and advances the next revision", async () => {
  let remote: { name: string; canvasData: NodeFlowDocument } | undefined;
  let requests = 0;
  const harness = setup({
    persist: async (snapshot) => {
      requests++;
      if (remote && snapshot.revision <= remote.canvasData.revision)
        throw new ApiError("conflict", 409);
      remote = { name: "Test canvas", canvasData: structuredClone(snapshot) };
      if (requests === 1) throw new Error("response aborted after commit");
    },
    readProject: async () => {
      assert.ok(remote);
      return remote;
    },
  });
  move(harness, 1);
  const pending = harness.render().save();
  await flush();
  move(harness, 2);
  harness.advance(2600);
  assert.equal(await pending, true);
  assert.deepEqual(
    harness.snapshots.map((snapshot) => snapshot.revision),
    [1, 1, 2],
  );
  assert.equal(harness.snapshots.at(-1)?.viewport.x, 2);
  assert.equal(harness.render().document.revision, 2);
  assert.equal(harness.render().conflict, false);
  assert.equal(harness.render().dirty, false);
  assert.deepEqual(harness.errors, []);
});

test("a 409 cannot be acknowledged by revision alone or by a matching canvas with another name", async () => {
  for (const changed of ["name", "canvas"] as const) {
    let remote: { name: string; canvasData: NodeFlowDocument };
    const harness = setup({
      persist: async (snapshot) => {
        remote = {
          name: changed === "name" ? "Other client" : "Test canvas",
          canvasData: structuredClone(snapshot),
        };
        if (changed === "canvas") remote.canvasData.viewport.y = 99;
        throw new ApiError("conflict", 409);
      },
      readProject: async () => remote,
    });
    move(harness, 1);
    assert.equal(await harness.render().save(), false);
    assert.equal(harness.render().conflict, true);
    assert.equal(harness.render().persistFailed, false);
    assert.equal(harness.render().dirty, true);
    assert.equal(harness.render().document.revision, 0);
    assert.equal(harness.render().document.viewport.y, 0);
    assert.equal(harness.snapshots.length, 1);
  }
});

test("failed confirmation stays dirty without declaring conflict or allowing a paid submission", async () => {
  const harness = setup({
    persist: async () => {
      throw new ApiError("conflict", 409);
    },
    readProject: async () => {
      throw new Error("GET offline");
    },
  });
  const pending = harness.render().run("image");
  await exhaust(harness);
  await pending;
  assert.equal(harness.render().conflict, false);
  assert.equal(harness.render().persistFailed, true);
  assert.equal(harness.render().dirty, true);
  assert.equal(harness.blocksNavigation(), true);
  assert.deepEqual(harness.submittedKeys, []);
  assert.equal(harness.render().document.runs[0].status, "unknown");
  harness.unmount();
});

test("an old save completion cannot unset saving while a newer snapshot is pending", async () => {
  const first = deferred<void>();
  const second = deferred<void>();
  let requests = 0;
  const harness = setup({ persist: () => (++requests === 1 ? first.promise : second.promise) });
  move(harness, 1);
  const a = harness.render().save();
  await flush();
  move(harness, 2);
  const b = harness.render().save();
  first.resolve();
  await flush();
  assert.equal(harness.snapshots.length, 2);
  assert.equal(harness.render().saving, true);
  assert.equal(harness.render().dirty, true);
  second.resolve();
  assert.deepEqual(await Promise.all([a, b]), [true, true]);
  assert.equal(harness.render().saving, false);
  assert.equal(harness.render().dirty, false);
});

test("generation joining an older save waits for its own frozen identity snapshot", async () => {
  const first = deferred<void>();
  const second = deferred<void>();
  let requests = 0;
  const harness = setup({
    persist: () => {
      requests++;
      if (requests === 1) return first.promise;
      if (requests === 2) return second.promise;
      return Promise.resolve();
    },
  });
  move(harness, 1);
  const saving = harness.render().save();
  await flush();
  const running = harness.render().run("image");
  await flush();
  first.resolve();
  await flush();
  assert.equal(harness.snapshots[0].runs.length, 0);
  assert.equal(harness.snapshots[1].runs[0].status, "submitting");
  assert.deepEqual(harness.submittedKeys, []);
  second.resolve();
  await Promise.all([saving, running]);
  assert.deepEqual(harness.submittedKeys, [harness.snapshots[1].runs[0].id]);
});

test("failed title-only save has no automatic retry or global dirty; preserved text drafts still block departure", async () => {
  const harness = setup({
    autosave: true,
    persist: async () => {
      throw new Error("offline");
    },
  });
  harness.render().updateTitle("Unconfirmed title");
  assert.equal(harness.blocksNavigation(), true);
  await flush();
  assert.equal(harness.render().dirty, false);
  assert.equal(harness.render().persistFailed, false);
  harness.render().onUncommittedDraftChange(true);
  harness.advance(100000);
  await flush();
  assert.deepEqual(harness.savedTitles, ["Unconfirmed title"]);
  assert.equal(harness.blocksNavigation(), true);
  harness.render().onUncommittedDraftChange(false);
  assert.equal(harness.blocksNavigation(), false);
  move(harness, 5);
  assert.equal(harness.blocksNavigation(), true, "cancelling the title cannot waive node changes");
  harness.unmount();
});

test("a rename during cooldown settles the frozen canvas request before submitting its own title", async () => {
  let remote: { name: string; canvasData: NodeFlowDocument } | undefined;
  let offline = true;
  const harness = setup({
    persist: async (snapshot) => {
      if (!remote) remote = { name: "Test canvas", canvasData: structuredClone(snapshot) };
      if (offline) throw new Error("lost response / offline");
      if (snapshot.revision <= remote.canvasData.revision) throw new ApiError("conflict", 409);
      remote.canvasData = structuredClone(snapshot);
    },
    readProject: async () => {
      assert.ok(remote);
      return remote;
    },
  });
  move(harness, 10);
  const failed = harness.render().save();
  await exhaust(harness);
  assert.equal(await failed, false);
  offline = false;
  assert.equal(harness.render().updateTitle("After cooldown"), true);
  await flush();
  assert.equal(harness.render().conflict, false);
  assert.equal(harness.render().title, "After cooldown");
  assert.equal(harness.render().titleSaveOutcome?.saved, true);
  assert.equal(harness.render().document.revision, 2);
  assert.equal(harness.render().dirty, false);
  assert.deepEqual(harness.savedTitles, [...Array(5).fill("Test canvas"), "After cooldown"]);
});

test("a lost title response is confirmed by an immediate fresh read without reopening or repeating the rename", async () => {
  let remote: { name: string; canvasData: NodeFlowDocument };
  let reads = 0;
  const harness = setup({
    persist: async (snapshot) => {
      remote = { name: "Verified title", canvasData: structuredClone(snapshot) };
      throw new Error("response aborted after commit");
    },
    readProject: async () => {
      reads++;
      return remote;
    },
  });
  harness.render().updateTitle("Verified title");
  await flush();
  assert.equal(reads, 1);
  assert.equal(harness.render().title, "Verified title");
  assert.equal(harness.render().titleSaveOutcome?.saved, true);
  assert.equal(harness.render().document.revision, 1);
  assert.equal(harness.render().dirty, false);
  assert.equal(harness.render().persistFailed, false);
  assert.deepEqual(harness.errors, []);
  harness.advance(100000);
  await flush();
  assert.deepEqual(harness.savedTitles, ["Verified title"]);
});

test("unknown title outcomes remain dirty after cancelling text; explicit readback match or mismatch resolves without another PATCH", async () => {
  for (const match of [true, false]) {
    let online = false;
    let reads = 0;
    let remote: { name: string; canvasData: NodeFlowDocument };
    const harness = setup({
      autosave: true,
      persist: async (snapshot) => {
        remote = { name: "Unknown title", canvasData: structuredClone(snapshot) };
        throw new Error("accepted response lost");
      },
      readProject: async () => {
        reads++;
        if (!online) throw new Error("confirmation offline");
        return remote;
      },
    });
    const initial = structuredClone(harness.render().document);
    harness.render().updateTitle("Unknown title");
    await flush();
    harness.render().onUncommittedDraftChange(false);
    assert.equal(harness.render().title, "Test canvas");
    assert.equal(harness.render().dirty, true);
    assert.equal(harness.render().persistFailed, true);
    assert.equal(harness.blocksNavigation(), true);
    harness.advance(100000);
    await flush();
    assert.equal(reads, 1, "pure unknown titles must not create an automatic timer loop");
    online = true;
    if (!match) remote = { name: "Test canvas", canvasData: initial };
    assert.equal(await harness.render().save(), true);
    assert.equal(reads, 2, "a clean graph still requires an explicit unknown-title readback");
    assert.equal(harness.render().dirty, false);
    assert.equal(harness.render().persistFailed, false);
    assert.equal(harness.blocksNavigation(), false);
    assert.equal(harness.render().title, match ? "Unknown title" : "Test canvas");
    assert.equal(harness.render().document.revision, match ? 1 : 0);
    assert.deepEqual(harness.savedTitles, ["Unknown title"]);
    harness.unmount();
  }
});

test("failed explicit unknown-title confirmation cannot report saved or permit departure", async () => {
  const harness = setup({
    persist: async () => {
      throw new Error("response lost");
    },
    readProject: async () => {
      throw new Error("confirmation offline");
    },
  });
  harness.render().updateTitle("Unknown title");
  await flush();
  harness.render().onUncommittedDraftChange(false);
  const pending = harness.render().save();
  await exhaust(harness);
  assert.equal(await pending, false);
  assert.equal(harness.render().dirty, true);
  assert.equal(harness.render().persistFailed, true);
  assert.equal(harness.blocksNavigation(), true);
  assert.equal(harness.render().conflict, false);
  assert.deepEqual(harness.savedTitles, ["Unknown title"]);
  harness.unmount();
});

test("unknown-title acknowledgement cannot clear node edits made while readback is pending", async () => {
  const readback = deferred<{ name: string; canvasData: NodeFlowDocument }>();
  const nodeSave = deferred<void>();
  let remote: { name: string; canvasData: NodeFlowDocument };
  let reads = 0;
  let writes = 0;
  const harness = setup({
    persist: async (snapshot) => {
      if (++writes === 1) {
        remote = { name: "Unknown title", canvasData: structuredClone(snapshot) };
        throw new Error("accepted response lost");
      }
      return nodeSave.promise;
    },
    readProject: async () => {
      if (++reads === 1) throw new Error("confirmation offline");
      return readback.promise;
    },
  });
  harness.render().updateTitle("Unknown title");
  await flush();
  const pending = harness.render().save();
  await flush();
  move(harness, 99);
  readback.resolve(remote!);
  await flush();
  assert.equal(harness.snapshots.length, 2);
  assert.equal(harness.snapshots[1].revision, 2);
  assert.equal(harness.snapshots[1].viewport.x, 99);
  assert.equal(harness.render().document.viewport.x, 99);
  assert.equal(harness.render().dirty, true);
  assert.equal(harness.blocksNavigation(), true);
  nodeSave.resolve();
  assert.equal(await pending, true);
  assert.equal(harness.render().dirty, false);
  assert.equal(harness.render().document.viewport.x, 99);
  assert.equal(harness.render().document.revision, 2);
  assert.equal(harness.snapshots.length, 2, "only the changed graph requires another PATCH");
});
