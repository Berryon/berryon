import assert from "node:assert/strict";
import test from "node:test";
import { createLibraryFolderRename, isLibraryOwnerQuery } from "./library-folder-rename";

const folder = { id: "personal-folder", name: "Original" };
test("folder changes invalidate only this owner's node-flow library, save and mention caches", () => {
  for (const key of [
    ["asset-folders", "node-flow-library", "A", "opening"],
    ["assets", "node-flow-library", "A", "opening", null, "search"],
    ["assets", "node-flow-mentions", { userId: "A", folderId: null }],
    ["asset-folders", "node-flow-save", "A"],
    ["assets", "node-flow-mention-recent-search", "A"],
  ])
    assert.equal(isLibraryOwnerQuery(key, "A"), true);
  for (const key of [
    ["asset-folders", "node-flow-library", "B", "opening"],
    ["assets", "node-flow-mentions", { userId: "B" }],
    ["assets", "node-flow-picker", null],
    ["assets"],
    ["asset-folders"],
    ["projects", "A"],
  ])
    assert.equal(isLibraryOwnerQuery(key, "A"), false);
});
test("rename preserves folder identity and only writes after API success", async () => {
  let finish!: (value: typeof folder) => void;
  const writes: (typeof folder)[] = [];
  const calls: string[][] = [];
  const rename = createLibraryFolderRename({
    rename: (id, name) => {
      calls.push([id, name]);
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
    onRenamed: (value) => writes.push(value),
    notify: () => {},
  });
  assert.equal(rename.begin(folder), true);
  rename.change("  Renamed  ");
  const pending = rename.submit();
  assert.equal(rename.snapshot().pending, true);
  assert.deepEqual(writes, []);
  assert.equal(await rename.submit(), false);
  finish({ id: folder.id, name: "Renamed" });
  assert.equal(await pending, true);
  assert.deepEqual(calls, [[folder.id, "Renamed"]]);
  assert.deepEqual(writes, [{ id: folder.id, name: "Renamed" }]);
  assert.equal(rename.snapshot().folder, null);
});

test("blank/oversize names never send, unchanged names exit, and cancel never mutates", async () => {
  const rename = createLibraryFolderRename({
    rename: async () => {
      assert.fail("no request expected");
    },
    onRenamed: () => assert.fail("no write expected"),
    notify: () => {},
  });
  assert.equal(rename.begin({ id: "unfiled", name: "Others" }), false);
  rename.begin(folder);
  for (const name of ["  ", "x".repeat(101)]) {
    rename.change(name);
    assert.equal(await rename.submit(), false);
  }
  rename.change(folder.name);
  assert.equal(await rename.submit(), true);
  assert.equal(rename.snapshot().folder, null);
  rename.begin(folder);
  rename.change("Other");
  rename.cancel();
  assert.equal(await rename.submit(), false);
});

test("API rejection retains the inline input and original folder until an explicit retry", async () => {
  let calls = 0;
  const rename = createLibraryFolderRename({
    rename: async () => {
      calls++;
      throw new Error("offline");
    },
    onRenamed: () => assert.fail("no successful write"),
    notify: () => {},
  });
  rename.begin(folder);
  rename.change("Renamed");
  assert.equal(await rename.submit(), false);
  assert.equal(calls, 1);
  assert.deepEqual(rename.snapshot(), { folder, name: "Renamed", pending: false, failed: true });
});

test("cancel, disabled/re-enabled and dispose/mount permanently reject late results", async () => {
  for (const transition of ["cancel", "disabled", "dispose"]) {
    let finish!: (value: typeof folder) => void;
    const rename = createLibraryFolderRename({
      rename: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
      onRenamed: () => assert.fail("late result must not write"),
      notify: () => {},
    });
    rename.begin(folder);
    rename.change("Late");
    const pending = rename.submit();
    if (transition === "cancel") rename.cancel();
    else if (transition === "disabled") {
      rename.sync(false);
      rename.sync(true);
    } else {
      rename.dispose();
      rename.mount();
    }
    assert.equal(rename.begin({ id: "other", name: "Other" }), false);
    finish({ id: folder.id, name: "Late" });
    assert.equal(await pending, false);
    assert.equal(rename.snapshot().folder, null);
  }
});
