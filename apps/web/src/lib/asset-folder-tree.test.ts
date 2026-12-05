import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assetFolderDescendantIds,
  assetFolderPath,
  buildAssetFolderTree,
} from "./asset-folder-tree";

test("folder tree preserves sibling order and root-to-leaf paths", () => {
  const folders = [
    { id: "leaf", name: "same", parentId: "child" },
    { id: "root", name: "Root" },
    { id: "child", name: "same", parentId: "root" },
    { id: "sibling", name: "same", parentId: "root" },
    { id: "other", name: "Other" },
  ];
  const tree = buildAssetFolderTree(folders);
  assert.deepEqual(
    tree.map((branch) => branch.folder.id),
    ["root", "other"],
  );
  assert.deepEqual(
    tree[0]?.children.map((branch) => branch.folder.id),
    ["child", "sibling"],
  );
  assert.deepEqual(
    assetFolderPath(folders, "leaf").map((folder) => folder.id),
    ["root", "child", "leaf"],
  );
  assert.deepEqual(assetFolderDescendantIds(folders, "child"), new Set(["child", "leaf"]));
  assert.deepEqual(assetFolderPath(folders, "missing"), []);
});

test("orphans, self links, cycles and duplicate ids remain finite and visible once", () => {
  const folders = [
    { id: "orphan", name: "Orphan", parentId: "missing" },
    { id: "a", name: "A", parentId: "b" },
    { id: "b", name: "B", parentId: "a" },
    { id: "self", name: "Self", parentId: "self" },
    { id: "a", name: "Duplicate" },
  ];
  const tree = buildAssetFolderTree(folders);
  const ids = tree.flatMap((branch) => [
    branch.folder.id,
    ...branch.children.map((child) => child.folder.id),
  ]);
  assert.deepEqual(ids, ["orphan", "a", "b", "self"]);
  assert.deepEqual(
    assetFolderPath(folders, "b").map((folder) => folder.id),
    ["a", "b"],
  );
  assert.deepEqual(assetFolderDescendantIds(folders, "a"), new Set(["a", "b"]));
});
