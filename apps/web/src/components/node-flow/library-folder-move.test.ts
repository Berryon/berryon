import assert from "node:assert/strict";
import test from "node:test";
import { createLibraryFolderMove } from "./library-folder-move";

const folders = [
  { id: "source", name: "Same name", parentId: null },
  { id: "child", name: "Child", parentId: "source" },
  { id: "target", name: "Same name", parentId: null },
];
const source = folders[0]!;

test("moving preserves identity, allows repeated names and writes only after confirmed success", async () => {
  let finish!: (folder: typeof source) => void;
  const writes: (typeof source)[] = [];
  const calls: string[][] = [];
  const move = createLibraryFolderMove({
    move: (folderId, parentId) => {
      calls.push([folderId, parentId]);
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
    onMoved: (folder) => writes.push(folder as typeof source),
    onSettled: () => {},
    notify: () => {},
  });
  assert.equal(move.begin(source), true);
  const pending = move.submit("target", folders);
  assert.deepEqual(writes, []);
  assert.equal(await move.submit("target", folders), false);
  assert.equal(move.begin(folders[2]!), false);
  finish({ ...source, parentId: "target" });
  assert.equal(await pending, true);
  assert.deepEqual(calls, [["source", "target"]]);
  assert.deepEqual(writes, [{ ...source, parentId: "target" }]);
  assert.equal(move.snapshot().folder, null);
});

test("self, descendant and unknown destinations never send requests", async () => {
  const move = createLibraryFolderMove({
    move: async () => assert.fail("invalid target sent"),
    onMoved: () => assert.fail("invalid move applied"),
    onSettled: () => {},
    notify: () => {},
  });
  move.begin(source);
  for (const target of ["source", "child", "missing"])
    assert.equal(await move.submit(target, folders), false);
});

test("rejection or an unconfirmed destination keeps the dialog retryable", async () => {
  let calls = 0;
  const writes: string[] = [];
  const move = createLibraryFolderMove({
    move: async () => {
      ++calls;
      if (calls === 1) throw new Error("offline");
      if (calls === 2) return source;
      return { ...source, parentId: "target" };
    },
    onMoved: (folder) => writes.push(folder.id),
    onSettled: () => {},
    notify: () => {},
  });
  move.begin(source);
  assert.equal(await move.submit("target", folders), false);
  assert.equal(move.snapshot().failed, true);
  assert.equal(await move.submit("target", folders), false);
  assert.equal(move.snapshot().folder?.id, source.id);
  assert.equal(await move.submit("target", folders), true);
  assert.deepEqual(writes, [source.id]);
});

test("cancel, disable/re-enable and unmount reject late results and keep pending work locked", async () => {
  for (const transition of ["cancel", "disable", "unmount"]) {
    let finish!: (folder: typeof source) => void;
    let settled = 0;
    const move = createLibraryFolderMove({
      move: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
      onMoved: () => assert.fail("late result applied"),
      onSettled: () => {
        ++settled;
      },
      notify: () => {},
    });
    move.begin(source);
    const pending = move.submit("target", folders);
    if (transition === "cancel") move.cancel();
    else if (transition === "disable") {
      move.sync(false);
      move.sync(true);
    } else {
      move.dispose();
      move.mount();
    }
    assert.equal(move.begin(folders[2]!), false);
    finish({ ...source, parentId: "target" });
    assert.equal(await pending, false);
    assert.equal(move.snapshot().folder, null);
    assert.equal(move.snapshot().pending, false);
    assert.equal(
      settled,
      1,
      "settled requests refresh server truth without applying late UI results",
    );
  }
});
