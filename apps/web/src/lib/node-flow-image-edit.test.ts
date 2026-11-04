import assert from "node:assert/strict";
import test from "node:test";
import type { NodeFlowImageDraft } from "@repo/shared";
import { createNodeFlowNode, getNodeFlowNodeSize } from "./node-flow.ts";
import {
  applyNodeFlowImageDraftEdit,
  mergeNodeFlowImageDraftPatch,
  withNodeFlowImageNegativePrompt,
} from "./node-flow-image-edit.ts";

const image: NodeFlowImageDraft = {
  model: "seedream-5-lite",
  imageSize: "2K",
  aspectRatio: "1:1",
};
function emptyImage() {
  return {
    ...createNodeFlowNode("image", { x: 103.5, y: -17 }, { prompt: "Keep this prompt", count: 3 }),
    draft: { prompt: "Keep this prompt", count: 3 as const, image },
  };
}

test("all eight measured ratios retain the horizontal center and bottom without grid snapping", () => {
  for (const [aspectRatio, width, height] of [
    ["1:1", 250, 250],
    ["4:3", 333, 250],
    ["3:4", 250, 333],
    ["16:9", 444, 250],
    ["9:16", 250, 444],
    ["3:2", 375, 250],
    ["2:3", 250, 375],
    ["21:9", 583, 250],
  ] as const) {
    const original = {
      ...emptyImage(),
      size: { width: 510, height: 390 },
      draft: { ...emptyImage().draft, image: { ...image, aspectRatio: "auto" as const } },
    };
    const result = applyNodeFlowImageDraftEdit(original, { image: { ...image, aspectRatio } });
    const size = getNodeFlowNodeSize(result);
    assert.deepEqual(size, { width, height });
    assert.equal(result.position.x + size.width / 2, original.position.x + 255);
    assert.equal(result.position.y + size.height, original.position.y + 390);
    assert.equal(result.draft.image?.aspectRatio, aspectRatio);
    assert.equal(result.draft.prompt, original.draft.prompt);
  }
});

test("legacy nodes without explicit image settings transition from their current geometry", () => {
  const original = createNodeFlowNode("image", { x: 15, y: 45 });
  const result = applyNodeFlowImageDraftEdit(original, {
    image: { ...image, aspectRatio: "16:9" },
  });
  assert.deepEqual(result.size, { width: 444, height: 250 });
  assert.deepEqual(result.position, { x: -82, y: 45 });
  assert.equal(original.draft.image, undefined);
  assert.equal(original.size, undefined);
});

test("quality, resolution and count edits preserve geometry and unchanged object references", () => {
  const original = { ...emptyImage(), size: { width: 600, height: 420 } };
  for (const update of [
    { image: { ...image, quality: "high" as const } },
    { image: { ...image, imageSize: "3K" as const } },
    { count: 4 as const },
  ]) {
    const result = applyNodeFlowImageDraftEdit(original, update);
    assert.notEqual(result, original);
    assert.equal(result.position, original.position);
    assert.equal(result.size, original.size);
    assert.equal(result.media, original.media);
    assert.equal(result.origin, original.origin);
    assert.equal(result.draft.prompt, original.draft.prompt);
  }
  assert.equal(
    applyNodeFlowImageDraftEdit(original, { count: 4 }).draft.image,
    original.draft.image,
  );
});

test("media nodes retain size, position, prompt and origin when their draft ratio changes", () => {
  const original = {
    ...emptyImage(),
    media: { id: "asset", url: "https://img.berryon.art/asset.png", width: 1600, height: 900 },
    origin: { runId: crypto.randomUUID(), mediaId: "asset" },
  };
  const result = applyNodeFlowImageDraftEdit(original, {
    image: { ...image, aspectRatio: "9:16" },
    count: 2,
  });
  assert.equal(result.size, original.size);
  assert.equal(result.position, original.position);
  assert.equal(result.media, original.media);
  assert.equal(result.origin, original.origin);
  assert.equal(result.draft.prompt, original.draft.prompt);
  assert.equal(result.draft.count, 2);
});

test("unmeasured ratios do not infer geometry and non-image nodes are untouched", () => {
  const original = { ...emptyImage(), size: { width: 600, height: 420 } };
  for (const aspectRatio of ["auto", "5:4", "1:8"] as const) {
    const result = applyNodeFlowImageDraftEdit(original, { image: { ...image, aspectRatio } });
    assert.equal(result.size, original.size);
    assert.equal(result.position, original.position);
  }
  for (const type of ["video", "audio", "text"] as const) {
    const node = createNodeFlowNode(type, { x: 0, y: 0 });
    assert.equal(applyNodeFlowImageDraftEdit(node, { image, count: 4 }), node);
  }
});

test("no-op edits return the original node and editing never mutates the input", () => {
  const original = emptyImage();
  const before = structuredClone(original);
  Object.freeze(original);
  Object.freeze(original.position);
  Object.freeze(original.draft);
  Object.freeze(original.draft.image);
  assert.equal(applyNodeFlowImageDraftEdit(original, {}), original);
  assert.equal(
    applyNodeFlowImageDraftEdit(original, {
      image: { aspectRatio: "1:1", imageSize: "2K", model: "seedream-5-lite" },
      count: 3,
    }),
    original,
  );
  const update = { image: { ...image, aspectRatio: "3:4" as const }, count: 2 as const };
  const result = applyNodeFlowImageDraftEdit(original, update);
  assert.notEqual(result, original);
  assert.deepEqual(original, before);
  assert.deepEqual(update, { image: { ...image, aspectRatio: "3:4" }, count: 2 });
});

test("changing only the negative prompt updates the image draft and clearing removes it", () => {
  const original = emptyImage();
  const withNegative = applyNodeFlowImageDraftEdit(original, {
    image: { ...image, negativePrompt: "blurry, watermark" },
  });
  assert.notEqual(withNegative, original);
  assert.equal(withNegative.draft.image?.negativePrompt, "blurry, watermark");
  assert.equal(withNegative.draft.image?.aspectRatio, image.aspectRatio);
  assert.deepEqual(original.draft.image, image);
  assert.equal(
    applyNodeFlowImageDraftEdit(
      { ...original, draft: { ...original.draft, image: { ...image, negativePrompt: "a" } } },
      { image: { ...image, negativePrompt: "a" } },
    ).draft.image?.negativePrompt,
    "a",
  );
  const cleared = applyNodeFlowImageDraftEdit(withNegative, { image: { ...image } });
  assert.equal(cleared.draft.image && "negativePrompt" in cleared.draft.image, false);
});

test("image patch merge clears negativePrompt only when the key is explicitly undefined", () => {
  const withNegative = { ...image, negativePrompt: "blurry" };
  const kept = mergeNodeFlowImageDraftPatch(withNegative, { aspectRatio: "4:3" });
  assert.equal(kept.negativePrompt, "blurry");
  assert.equal(kept.aspectRatio, "4:3");
  const updated = mergeNodeFlowImageDraftPatch(withNegative, { negativePrompt: "watermark" });
  assert.equal(updated.negativePrompt, "watermark");
  const cleared = mergeNodeFlowImageDraftPatch(withNegative, { negativePrompt: undefined });
  assert.equal("negativePrompt" in cleared, false);
  assert.equal(cleared.aspectRatio, withNegative.aspectRatio);
  const untouched = mergeNodeFlowImageDraftPatch(image, { negativePrompt: "blurry" });
  assert.equal(untouched.negativePrompt, "blurry");
});

test("model-switch patches keep the node negative prompt", () => {
  const settings = { image: { ...image, aspectRatio: "4:3" as const }, count: 2 as const };
  const preserved = withNodeFlowImageNegativePrompt(settings, "blurry, watermark");
  assert.equal(preserved?.image.negativePrompt, "blurry, watermark");
  assert.equal(preserved?.image.aspectRatio, "4:3");
  assert.equal(preserved?.count, 2);
  assert.deepEqual(withNodeFlowImageNegativePrompt(settings, undefined), settings);
  assert.equal(withNodeFlowImageNegativePrompt(null, "blurry"), null);
});
