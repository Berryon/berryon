import assert from "node:assert/strict";
import test from "node:test";
import type { NodeFlowReference } from "../../lib/node-flow-references";
import {
  collapseMentionRows,
  filterMentionReferences,
  type MentionAssetRecord,
  type MentionRow,
  mentionAssetFolderPath,
  mentionAssetFromRecord,
  mentionAssetsFromRecords,
  mentionChildFolders,
  mentionParentFolder,
  mentionRootFolders,
  mentionUnfiledLabel,
} from "./mention-library-model";

const record = (id: string, title = "Image"): MentionAssetRecord => ({
  id,
  type: "image",
  title,
  folderId: null,
  r2Url: `https://example.com/${id}.png`,
  thumbnailR2Url: `https://example.com/${id}-thumb.png`,
  width: 1024,
  height: 768,
});

test("real Others folders and a child keep UUID paths separate from legacy unfiled assets", () => {
  const folders = Object.freeze([
    Object.freeze({ id: "11111111-1111-4111-8111-111111111111", name: "Others" }),
    Object.freeze({ id: "22222222-2222-4222-8222-222222222222", name: "Others" }),
    Object.freeze({ id: "33333333-3333-4333-8333-333333333333", name: "Portraits" }),
    Object.freeze({
      id: "44444444-4444-4444-8444-444444444444",
      name: "Child",
      parentId: "11111111-1111-4111-8111-111111111111",
    }),
  ]);
  const before = JSON.stringify(folders);
  const label = mentionUnfiledLabel(folders, "Unfiled", "Unfiled assets");
  assert.equal(label, "Unfiled");
  const root = mentionRootFolders(folders, true, label);
  assert.deepEqual(root.slice(0, 3), folders.slice(0, 3));
  assert.equal(root[0], folders[0]);
  assert.equal(root[1], folders[1]);
  assert.deepEqual(root.at(-1), { id: null, name: "Unfiled" });
  assert.deepEqual(mentionChildFolders(folders, root[0].id), [folders[3]]);
  assert.deepEqual(mentionChildFolders(folders, root[1].id), []);
  assert.deepEqual(mentionChildFolders(folders, null), []);
  assert.equal(mentionAssetFolderPath(null, folders, label), `/${root.at(-1)?.name}`);
  assert.equal(mentionAssetFolderPath(folders[0].id, folders, label), "/Others");
  assert.equal(mentionAssetFolderPath(folders[1].id, folders, label), "/Others");
  assert.equal(mentionAssetFolderPath(folders[3].id, folders, label), "/Others/Child");
  assert.equal(JSON.stringify(folders), before);
});

test("unfiled collision matching trims and ignores case without changing real folder names", () => {
  for (const name of ["Unfiled", " unfiled ", "uNfIlEd"]) {
    assert.equal(
      mentionUnfiledLabel([{ id: "real-folder", name }], "Unfiled", "Unfiled assets"),
      "Unfiled assets",
    );
  }
  const folders = [
    { id: "real-folder", name: "Unfiled 2" },
    { id: "another-folder", name: "My Unfiled" },
  ];
  const label = mentionUnfiledLabel(folders, "Unfiled", "Unfiled assets");
  assert.equal(label, "Unfiled");
  assert.equal(mentionAssetFolderPath(null, folders, label), "/Unfiled");
  assert.equal(mentionAssetFolderPath("real-folder", folders, label), "/Unfiled 2");
  assert.equal(mentionAssetFolderPath("missing-folder", folders, label), undefined);
  assert.equal(
    mentionUnfiledLabel([{ id: null, name: "Unfiled" }], "Unfiled", "Unfiled assets"),
    "Unfiled",
  );
});

test("the virtual unfiled folder follows real folders only after account folder data is available", () => {
  const folders = [
    { id: "folder-a", name: "Portraits" },
    { id: "folder-b", name: "Landscapes" },
    { id: "folder-c", name: "Products" },
  ];
  assert.deepEqual(mentionRootFolders([], false, "Others"), []);
  assert.deepEqual(mentionRootFolders(folders, false, "Others"), folders);
  assert.deepEqual(mentionRootFolders([], true, "Others"), [{ id: null, name: "Others" }]);
  const adapted = mentionRootFolders(folders, true, "Others");
  assert.deepEqual(adapted, [...folders, { id: null, name: "Others" }]);
  assert.equal(folders.length, 3);
  assert.deepEqual(
    collapseMentionRows(
      adapted.map((folder) => ({ kind: "folder", folder })),
      "library",
      false,
    ).at(-1),
    { kind: "more", section: "library", count: 1 },
  );
});

test("asset adaptation preserves the complete title and separates full media from its preview", () => {
  const title = "Long asset ".repeat(20);
  const asset = mentionAssetFromRecord(record("asset-a", title));
  assert.deepEqual(asset?.part, {
    type: "asset",
    assetId: "asset-a",
    title,
    media: { url: "https://example.com/asset-a.png", width: 1024, height: 768 },
    previewUrl: "https://example.com/asset-a-thumb.png",
  });
  assert.equal(mentionAssetFromRecord({ ...record("video"), type: "video" }), null);
  assert.equal(mentionAssetFromRecord({ ...record("missing"), r2Url: null }), null);
  assert.equal(mentionAssetFromRecord(record("long", "a".repeat(256))), null);
  assert.deepEqual(
    mentionAssetFromRecord({ ...record("unknown"), width: 0, height: null })?.part.media,
    {
      url: "https://example.com/unknown.png",
    },
  );
});

test("single-page adaptation retains response order and excludes duplicates and unusable records", () => {
  const result = mentionAssetsFromRecords([
    record("a"),
    record("b"),
    record("b"),
    { ...record("c"), type: "prompt" },
    record("d"),
  ]);
  assert.deepEqual(
    result.map((asset) => asset.part.assetId),
    ["a", "b", "d"],
  );
});

test("linked filtering keeps reference numbering stable and treats numeric input as a filter", () => {
  const references = [
    {
      nodeId: "a",
      edgeId: "ea",
      number: 2,
      title: "Portrait",
      type: "image",
      media: { id: "ma", url: "https://example.com/a" },
    },
    {
      nodeId: "b",
      edgeId: "eb",
      number: 5,
      title: "Landscape",
      type: "image",
      media: { id: "mb", url: "https://example.com/b" },
    },
    { nodeId: "c", edgeId: "ec", number: 1, title: "Portrait pending", type: "image", media: null },
  ] satisfies NodeFlowReference[];
  assert.deepEqual(
    filterMentionReferences(references, "#5").map((item) => item.nodeId),
    ["b"],
  );
  assert.deepEqual(
    filterMentionReferences(references, " PORTRAIT ").map((item) => item.number),
    [2],
  );
  assert.deepEqual(filterMentionReferences(references, "3"), []);
});

test("each section expands independently with a selectable more row in its original position", () => {
  const rows: MentionRow[] = [1, 2, 3, 4, 5].map((id) => ({
    kind: "folder",
    folder: { id: String(id), name: String(id) },
  }));
  assert.deepEqual(collapseMentionRows(rows, "library", false), [
    ...rows.slice(0, 3),
    { kind: "more", section: "library", count: 2 },
  ]);
  assert.deepEqual(collapseMentionRows(rows, "library", true), rows);
  assert.deepEqual(collapseMentionRows(rows.slice(0, 3), "linked", false), rows.slice(0, 3));
});

test("nested mentions show only direct child folders, return to their parent, and distinguish same names by full paths", () => {
  const folders = [
    { id: "root-a", name: "A" },
    { id: "root-b", name: "B" },
    { id: "child-a", name: "Same", parentId: "root-a" },
    { id: "child-b", name: "Same", parentId: "root-b" },
    { id: "grandchild", name: "Deep", parentId: "child-a" },
  ];
  assert.deepEqual(
    mentionRootFolders(folders, true, "Others").map((folder) => folder.id),
    ["root-a", "root-b", null],
  );
  assert.deepEqual(
    mentionChildFolders(folders, "root-a").map((folder) => folder.id),
    ["child-a"],
  );
  assert.deepEqual(
    mentionChildFolders(folders, "child-a").map((folder) => folder.id),
    ["grandchild"],
  );
  assert.deepEqual(mentionChildFolders(folders, null), []);
  assert.deepEqual(mentionChildFolders(folders, "missing"), []);
  assert.equal(mentionParentFolder(folders, "grandchild")?.id, "child-a");
  assert.equal(mentionParentFolder(folders, "child-a")?.id, "root-a");
  assert.equal(mentionParentFolder(folders, "root-a"), null);
  assert.equal(mentionParentFolder(folders, null), null);
  assert.equal(mentionAssetFolderPath("child-a", folders, "Others"), "/A/Same");
  assert.equal(mentionAssetFolderPath("child-b", folders, "Others"), "/B/Same");
  assert.equal(mentionAssetFolderPath("grandchild", folders, "Others"), "/A/Same/Deep");
});

test("malformed mention trees expose orphan folders and break cycles for navigation and paths", () => {
  const folders = [
    { id: "orphan", name: "Orphan", parentId: "missing" },
    { id: "a", name: "A", parentId: "b" },
    { id: "b", name: "B", parentId: "a" },
    { id: "self", name: "Self", parentId: "self" },
  ];
  const seen = new Set<string | null>();
  const pending = mentionRootFolders(folders, false, "Others");
  while (pending.length) {
    const folder = pending.pop();
    assert.ok(folder);
    assert.equal(seen.has(folder.id), false);
    seen.add(folder.id);
    pending.push(...mentionChildFolders(folders, folder.id));
  }
  assert.equal(seen.size, folders.length);
  assert.equal(mentionAssetFolderPath("orphan", folders, "Others"), "/Orphan");
  assert.equal(mentionParentFolder(folders, "self"), null);
});
