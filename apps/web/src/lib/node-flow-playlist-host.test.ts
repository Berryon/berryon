import assert from "node:assert/strict";
import test from "node:test";
import {
  insertPlaylistExportNode,
  persistExportedClipDuration,
  summarizeOriginalDownloads,
} from "./node-flow-playlist-host";

test("a successful insert keeps the uploaded asset", async () => {
  let removed = 0;
  const inserted = await insertPlaylistExportNode(
    () => ({ id: "video-node" }),
    async () => {
      removed += 1;
    },
  );
  assert.deepEqual(inserted, { id: "video-node" });
  assert.equal(removed, 0);
});

test("a rejected insert removes the uploaded asset and reports failure", async () => {
  let removed = 0;
  const inserted = await insertPlaylistExportNode(
    () => undefined,
    async () => {
      removed += 1;
    },
  );
  assert.equal(inserted, null);
  assert.equal(removed, 1);
});

test("originals zip status distinguishes success, partial and failed downloads", () => {
  assert.equal(summarizeOriginalDownloads({ success: true, failedCount: 0 }, 3), "success");
  assert.equal(summarizeOriginalDownloads({ success: true, failedCount: 1 }, 3), "partial");
  assert.equal(summarizeOriginalDownloads({ success: true, failedCount: 3 }, 3), "failed");
  assert.equal(summarizeOriginalDownloads({ success: false, failedCount: 0 }, 3), "failed");
});

test("persisting the clip duration removes the node and asset when the metadata commit is rejected", async () => {
  let removedNode = 0;
  let removedAsset = 0;
  const persisted = await persistExportedClipDuration({
    update: () => false,
    removeNode: () => {
      removedNode += 1;
    },
    removeAsset: async () => {
      removedAsset += 1;
    },
  });
  assert.equal(persisted, false);
  assert.equal(removedNode, 1);
  assert.equal(removedAsset, 1);
});

test("persisting the clip duration keeps the node when the metadata commit succeeds", async () => {
  let removedNode = 0;
  let removedAsset = 0;
  const persisted = await persistExportedClipDuration({
    update: () => true,
    removeNode: () => {
      removedNode += 1;
    },
    removeAsset: async () => {
      removedAsset += 1;
    },
  });
  assert.equal(persisted, true);
  assert.equal(removedNode, 0);
  assert.equal(removedAsset, 0);
});
