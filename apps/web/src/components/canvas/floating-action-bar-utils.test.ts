import assert from "node:assert/strict";
import test from "node:test";
import type { ImageMeta } from "@/lib/image-assets";
import {
  DEFAULT_ASPECT_RATIO,
  DEFAULT_IMAGE_SIZE,
  DEFAULT_MODEL,
  DEFAULT_NUMBER_OF_IMAGES,
  DEFAULT_VIDEO_ASPECT_RATIO,
  DEFAULT_VIDEO_DURATION,
  DEFAULT_VIDEO_MODEL,
} from "@/stores/ai-store-constants";
import { getImageModelConfig } from "@repo/shared";
import type { SelectionState } from "@/hooks/use-selection-state";
import { deriveInitialParams, getSelectionKey } from "./floating-action-bar-utils";

// Typed constructors keep scenarios readable while keeping the union tight.
const makeSingleImage = (shapeId: string, meta?: ImageMeta): SelectionState => ({
  type: "single-image",
  shapeId,
  image: {
    id: `${shapeId}-asset`,
    src: "https://example.com/a.png",
    meta,
  },
});

const makeMultiImage = (shapeIds: string[], firstMeta?: ImageMeta): SelectionState => ({
  type: "multi-image",
  count: shapeIds.length,
  images: shapeIds.map((id, i) => ({
    id: `${id}-asset`,
    src: `https://example.com/${id}.png`,
    meta: i === 0 ? firstMeta : undefined,
  })),
});

const makePlaceholder = (
  shapeId: string,
  mediaType: "image" | "video",
  meta?: ImageMeta,
): SelectionState => ({
  type: "single-placeholder",
  shapeId,
  mediaType,
  meta,
});

// ---------------------------------------------------------------------------
// deriveInitialParams — single-image
// ---------------------------------------------------------------------------

test("deriveInitialParams: single-image with valid nano-banana-2 + 1:1 + 1K", () => {
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "nano-banana-2",
    aspectRatio: "1:1",
    imageSize: "1K",
    numberOfImages: 2,
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.mediaMode, "image");
  assert.equal(params.currentModel.id, "nano-banana-2");
  assert.equal(params.aspectRatio, "1:1");
  assert.equal(params.imageSize, "1K");
  assert.equal(params.numberOfImages, 2);
});

test("deriveInitialParams: single-image with valid seedream-5-lite + 16:9 + 2K", () => {
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "seedream-5-lite",
    aspectRatio: "16:9",
    imageSize: "2K",
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.currentModel.id, "seedream-5-lite");
  assert.equal(params.aspectRatio, "16:9");
  assert.equal(params.imageSize, "2K");
  // numberOfImages defaults to 1 when meta has none
  assert.equal(params.numberOfImages, 1);
});

test("deriveInitialParams: seedream-4.5 + 1K falls back to model.supportedSizes[0] = 2K", () => {
  // Old data may have illegal combos like seedream-4.5 + 1K (seedream-4.5 only
  // supports 2K). The fallback must match setCurrentModel's existing policy.
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "seedream-4.5",
    aspectRatio: "1:1",
    imageSize: "1K",
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.currentModel.id, "seedream-4.5");
  assert.equal(params.imageSize, "2K");
});

test("deriveInitialParams: unsupported aspect ratio falls back to model.supportedAspectRatios[0]", () => {
  // seedream-4.5 doesn't support "auto"; it should fall back to "1:1" (first
  // entry in its supportedAspectRatios list).
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "seedream-4.5",
    aspectRatio: "auto",
    imageSize: "2K",
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  const seedream = getImageModelConfig("seedream-4.5");
  assert.equal(params.aspectRatio, seedream.supportedAspectRatios[0]);
});

test("deriveInitialParams: numberOfImages clamps to 1 for supportsN=false models", () => {
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "flux-2-pro",
    aspectRatio: "1:1",
    imageSize: "1K",
    numberOfImages: 10,
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.numberOfImages, 1);
});

test("deriveInitialParams: numberOfImages clamps to model.maxImages for supportsN=true", () => {
  // nano-banana-2 has maxImages = 4; meta asks for 10.
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "nano-banana-2",
    aspectRatio: "1:1",
    imageSize: "1K",
    numberOfImages: 10,
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.numberOfImages, 4);
});

test("deriveInitialParams: unknown modelId returns hardcoded defaults", () => {
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "some-deleted-model-id",
    aspectRatio: "1:1",
    imageSize: "1K",
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.currentModel.id, DEFAULT_MODEL.id);
  assert.equal(params.aspectRatio, DEFAULT_ASPECT_RATIO);
  assert.equal(params.imageSize, DEFAULT_IMAGE_SIZE);
  assert.equal(params.numberOfImages, DEFAULT_NUMBER_OF_IMAGES);
});

test("deriveInitialParams: uploaded image with no modelId returns hardcoded defaults", () => {
  const meta: ImageMeta = { source: "uploaded" };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.currentModel.id, DEFAULT_MODEL.id);
  assert.equal(params.mediaMode, "image");
});

test("deriveInitialParams: single-image with no meta returns hardcoded defaults", () => {
  const params = deriveInitialParams(makeSingleImage("shape-1"));
  assert.equal(params.currentModel.id, DEFAULT_MODEL.id);
  assert.equal(params.aspectRatio, DEFAULT_ASPECT_RATIO);
});

// ---------------------------------------------------------------------------
// deriveInitialParams — single-placeholder
// ---------------------------------------------------------------------------

test("deriveInitialParams: single-placeholder with image mediaType + full meta", () => {
  const meta: ImageMeta = {
    source: "draft",
    modelId: "nano-banana-2",
    aspectRatio: "16:9",
    imageSize: "2K",
  };
  const params = deriveInitialParams(makePlaceholder("shape-1", "image", meta));
  assert.equal(params.mediaMode, "image");
  assert.equal(params.currentModel.id, "nano-banana-2");
  assert.equal(params.aspectRatio, "16:9");
  assert.equal(params.imageSize, "2K");
});

test("deriveInitialParams: single-placeholder with video mediaType returns video defaults", () => {
  const params = deriveInitialParams(makePlaceholder("shape-1", "video"));
  assert.equal(params.mediaMode, "video");
  assert.equal(params.currentVideoModel.id, DEFAULT_VIDEO_MODEL.id);
  assert.equal(params.videoAspectRatio, DEFAULT_VIDEO_ASPECT_RATIO);
  assert.equal(params.videoDuration, DEFAULT_VIDEO_DURATION);
});

test("deriveInitialParams: single-placeholder with image mediaType but no meta", () => {
  const params = deriveInitialParams(makePlaceholder("shape-1", "image"));
  assert.equal(params.mediaMode, "image");
  assert.equal(params.currentModel.id, DEFAULT_MODEL.id);
});

// ---------------------------------------------------------------------------
// deriveInitialParams — multi-image
// ---------------------------------------------------------------------------

test("deriveInitialParams: multi-image uses first image's meta", () => {
  const firstMeta: ImageMeta = {
    source: "ai-generated",
    modelId: "seedream-5-lite",
    aspectRatio: "3:2",
    imageSize: "2K",
  };
  const params = deriveInitialParams(makeMultiImage(["shape-1", "shape-2"], firstMeta));
  assert.equal(params.currentModel.id, "seedream-5-lite");
  assert.equal(params.aspectRatio, "3:2");
});

test("deriveInitialParams: multi-image where first has no meta returns defaults", () => {
  const params = deriveInitialParams(makeMultiImage(["shape-1", "shape-2"]));
  assert.equal(params.currentModel.id, DEFAULT_MODEL.id);
});

test("deriveInitialParams: multi-image with empty images array returns defaults", () => {
  const selection: SelectionState = { type: "multi-image", count: 0, images: [] };
  const params = deriveInitialParams(selection);
  assert.equal(params.currentModel.id, DEFAULT_MODEL.id);
});

// ---------------------------------------------------------------------------
// deriveInitialParams — other selection types
// ---------------------------------------------------------------------------

test("deriveInitialParams: single-video returns video defaults", () => {
  const selection: SelectionState = { type: "single-video", shapeId: "v1" };
  const params = deriveInitialParams(selection);
  assert.equal(params.mediaMode, "video");
  assert.equal(params.currentVideoModel.id, DEFAULT_VIDEO_MODEL.id);
  assert.equal(params.videoAspectRatio, DEFAULT_VIDEO_ASPECT_RATIO);
});

test("deriveInitialParams: none selection returns hardcoded defaults", () => {
  const params = deriveInitialParams({ type: "none" });
  assert.equal(params.currentModel.id, DEFAULT_MODEL.id);
  assert.equal(params.currentVideoModel.id, DEFAULT_VIDEO_MODEL.id);
  assert.equal(params.mediaMode, "image");
});

test("deriveInitialParams: mixed selection returns hardcoded defaults", () => {
  const params = deriveInitialParams({ type: "mixed", count: 5 });
  assert.equal(params.currentModel.id, DEFAULT_MODEL.id);
});

test("deriveInitialParams: single-storyboard-table returns hardcoded defaults", () => {
  const params = deriveInitialParams({
    type: "single-storyboard-table",
    shapeId: "st-1",
  });
  assert.equal(params.currentModel.id, DEFAULT_MODEL.id);
});

// ---------------------------------------------------------------------------
// deriveInitialParams — always fills all 8 fields
// ---------------------------------------------------------------------------

test("deriveInitialParams: every return always has all 8 param fields populated", () => {
  const scenarios: SelectionState[] = [
    { type: "none" },
    makeSingleImage("a"),
    makePlaceholder("b", "video"),
    makeMultiImage(["c"]),
    { type: "single-video", shapeId: "d" },
  ];
  for (const selection of scenarios) {
    const p = deriveInitialParams(selection);
    assert.ok(p.currentModel, "currentModel");
    assert.ok(p.currentVideoModel, "currentVideoModel");
    assert.ok(p.mediaMode, "mediaMode");
    assert.ok(p.aspectRatio, "aspectRatio");
    assert.ok(p.videoAspectRatio, "videoAspectRatio");
    assert.ok(p.imageSize, "imageSize");
    assert.ok(typeof p.numberOfImages === "number", "numberOfImages");
    assert.ok(typeof p.videoDuration === "number", "videoDuration");
  }
});

// ---------------------------------------------------------------------------
// getSelectionKey (hoisted from floating-action-bar.tsx)
// ---------------------------------------------------------------------------

test("getSelectionKey: none", () => {
  assert.equal(getSelectionKey({ type: "none" }), "none");
});

test("getSelectionKey: single-image uses shapeId", () => {
  assert.equal(getSelectionKey(makeSingleImage("abc")), "si:abc");
});

test("getSelectionKey: single-placeholder uses shapeId", () => {
  assert.equal(getSelectionKey(makePlaceholder("pq", "image")), "sp:pq");
});

test("getSelectionKey: single-video uses shapeId", () => {
  assert.equal(getSelectionKey({ type: "single-video", shapeId: "v1" }), "sv:v1");
});

test("getSelectionKey: multi-image joins sorted asset ids", () => {
  // Key must be deterministic across re-selection of the same set regardless
  // of editor.getSelectedShapes() order.
  const key = getSelectionKey(makeMultiImage(["a", "b", "c"]));
  assert.equal(key.startsWith("mi:"), true);
  assert.ok(key.includes("a-asset"));
  assert.ok(key.includes("b-asset"));
  assert.ok(key.includes("c-asset"));
});

test("getSelectionKey: single-storyboard-table", () => {
  assert.equal(
    getSelectionKey({ type: "single-storyboard-table", shapeId: "st-1" }),
    "st:st-1",
  );
});

test("getSelectionKey: mixed uses count", () => {
  assert.equal(getSelectionKey({ type: "mixed", count: 7 }), "mx:7");
});
