import assert from "node:assert/strict";
import test from "node:test";
import type { SaveFromCanvas } from "@repo/shared";
import { createNodeFlowAssetSaveBatch } from "./save-assets-batch";

const items = [
  { mediaId: "image", type: "image" as const, title: "Image", url: "image-url" },
  { mediaId: "video", type: "video" as const, title: "Video", url: "video-url" },
];

test("a partial retry skips confirmed image copies and saves the remaining video into its folder", async () => {
  const batch = createNodeFlowAssetSaveBatch([...items, items[0]]);
  const requests: SaveFromCanvas[] = [];
  const save = async (input: SaveFromCanvas) => {
    requests.push(input);
    if (requests.length === 2) throw new Error("Storage unavailable");
    return { id: `asset-${input.aiImageId}` };
  };
  assert.deepEqual(await batch.save("folder", save), { status: "failed" });
  assert.deepEqual(batch.completed, [{ mediaId: "image", assetId: "asset-image" }]);
  assert.deepEqual(await batch.save("folder", save), { status: "saved" });
  assert.deepEqual(requests, [
    { aiImageId: "image", title: "Image", folderId: "folder" },
    { aiImageId: "video", title: "Video", folderId: "folder" },
    { aiImageId: "video", title: "Video", folderId: "folder" },
  ]);
  assert.equal(batch.completed.length, 2);
  assert.equal(batch.size, 2);
});

test("directories remain changeable until a confirmed copy, then retries must use that directory", async () => {
  const batch = createNodeFlowAssetSaveBatch(items);
  const requests: SaveFromCanvas[] = [];
  const save = async (input: SaveFromCanvas) => {
    requests.push(input);
    if (requests.length === 1 || requests.length === 3) throw new Error("Storage unavailable");
    return { id: `asset-${input.aiImageId}` };
  };
  assert.deepEqual(await batch.save("folder-1", save), { status: "failed" });
  assert.deepEqual(batch.completed, []);
  assert.deepEqual(await batch.save(null, save), { status: "failed" });
  assert.deepEqual(batch.completed, [{ mediaId: "image", assetId: "asset-image" }]);
  assert.deepEqual(await batch.save("folder-2", save), { status: "folder-mismatch" });
  assert.equal(requests.length, 3);
  assert.deepEqual(await batch.save(null, save), { status: "saved" });
  assert.deepEqual(
    requests.map((input) => [input.aiImageId, input.folderId]),
    [
      ["image", "folder-1"],
      ["image", null],
      ["video", null],
      ["video", null],
    ],
  );
});

test("closing during an in-flight copy prevents the next request and never resumes the old session", async () => {
  const batch = createNodeFlowAssetSaveBatch(items);
  let settle: ((asset: { id: string }) => void) | undefined;
  const requests: SaveFromCanvas[] = [];
  const save = (input: SaveFromCanvas) => {
    requests.push(input);
    return new Promise<{ id: string }>((resolve) => {
      settle = resolve;
    });
  };
  const result = batch.save(null, save);
  assert.equal(await batch.save(null, save), null);
  batch.stop();
  settle?.({ id: "confirmed-before-close" });
  assert.deepEqual(await result, { status: "stopped" });
  assert.equal(requests.length, 1);
  assert.equal(await batch.save(null, save), null);
  assert.deepEqual(batch.completed, [{ mediaId: "image", assetId: "confirmed-before-close" }]);
  const next = createNodeFlowAssetSaveBatch(items);
  assert.deepEqual(next.completed, []);
});

test("the batch freezes source identity and omits an empty title", async () => {
  const source = { ...items[0], title: " " };
  const batch = createNodeFlowAssetSaveBatch([source]);
  source.mediaId = "changed-preview";
  const requests: SaveFromCanvas[] = [];
  await batch.save(null, async (input) => {
    requests.push(input);
    return { id: "asset-image" };
  });
  assert.deepEqual(requests, [{ aiImageId: "image", folderId: null }]);
});
