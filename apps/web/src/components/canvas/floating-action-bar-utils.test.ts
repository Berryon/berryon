import assert from "node:assert/strict";
import test from "node:test";
import { getImageModelConfig } from "@repo/shared";
import type { SelectionState } from "@/hooks/use-selection-state";
import type { ImageMeta } from "@/lib/image-assets";
import {
  DEFAULT_ASPECT_RATIO,
  DEFAULT_IMAGE_SIZE,
  DEFAULT_MODEL,
  DEFAULT_NUMBER_OF_IMAGES,
  DEFAULT_VIDEO_ASPECT_RATIO,
  DEFAULT_VIDEO_DURATION,
  DEFAULT_VIDEO_MODEL,
  DEFAULT_VIDEO_RESOLUTION,
} from "@/stores/ai-store-constants";
import {
  clampImageParamsForModel,
  computeSideCardPosition,
  DEFAULT_INPAINT_REMOVAL_PROMPT,
  deriveInitialParams,
  getSelectionKey,
  getToolbarSafeViewport,
  QUICK_EDIT_CHIP_KEYS,
  shouldShowFloatingActionBar,
} from "./floating-action-bar-utils";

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

const makeSingleVideo = (shapeId: string): SelectionState => ({
  type: "single-video",
  shapeId,
  video: {
    id: shapeId,
    src: "https://example.com/a.mp4",
    width: 1280,
    height: 720,
    duration: 5,
  },
});

// ---------------------------------------------------------------------------
// deriveInitialParams — single-image
// ---------------------------------------------------------------------------

test("deriveInitialParams: single-image with nano-banana-2 + 1:1 + 1K clamps image count", () => {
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
  assert.equal(params.numberOfImages, 1);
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
  // seedream-4.5 has maxImages = 4; meta asks for 10.
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "seedream-4.5",
    aspectRatio: "1:1",
    imageSize: "2K",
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
  assert.equal(params.videoResolution, DEFAULT_VIDEO_RESOLUTION);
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
  const selection = makeSingleVideo("v1");
  const params = deriveInitialParams(selection);
  assert.equal(params.mediaMode, "video");
  assert.equal(params.currentVideoModel.id, DEFAULT_VIDEO_MODEL.id);
  assert.equal(params.videoAspectRatio, DEFAULT_VIDEO_ASPECT_RATIO);
  assert.equal(params.videoResolution, DEFAULT_VIDEO_RESOLUTION);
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
// deriveInitialParams — always fills all 9 fields
// ---------------------------------------------------------------------------

test("deriveInitialParams: every return always has all 9 param fields populated", () => {
  const scenarios: SelectionState[] = [
    { type: "none" },
    makeSingleImage("a"),
    makePlaceholder("b", "video"),
    makeMultiImage(["c"]),
    makeSingleVideo("d"),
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
    assert.ok(p.videoResolution, "videoResolution");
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
  assert.equal(getSelectionKey(makeSingleVideo("v1")), "sv:v1");
});

test("getSelectionKey: multi-image joins asset ids in deterministic order", () => {
  const key = getSelectionKey(makeMultiImage(["a", "b", "c"]));
  assert.equal(key, "mi:a-asset,b-asset,c-asset");
});

test("getSelectionKey: multi-image is order-independent across re-selection", () => {
  // Key must be deterministic across re-selection of the same set regardless
  // of editor.getSelectedShapes() order — tldraw does not guarantee stable
  // ordering on re-selection, so the key must sort ids before joining.
  const forward = getSelectionKey(makeMultiImage(["a", "b", "c"]));
  const reverse = getSelectionKey(makeMultiImage(["c", "b", "a"]));
  const shuffled = getSelectionKey(makeMultiImage(["b", "a", "c"]));
  assert.equal(forward, reverse);
  assert.equal(forward, shuffled);
});

test("getSelectionKey: single-storyboard-table", () => {
  assert.equal(getSelectionKey({ type: "single-storyboard-table", shapeId: "st-1" }), "st:st-1");
});

test("getSelectionKey: mixed uses count", () => {
  assert.equal(getSelectionKey({ type: "mixed", count: 7 }), "mx:7");
});

// ---------------------------------------------------------------------------
// clampImageParamsForModel — shared fallback policy used by both
// deriveInitialParams and FloatingActionBar.setCurrentModel
// ---------------------------------------------------------------------------

test("clampImageParamsForModel: preserves supported wish values verbatim", () => {
  const seedream = getImageModelConfig("seedream-4.5");
  const clamped = clampImageParamsForModel(seedream, {
    aspectRatio: "16:9",
    imageSize: "2K",
    numberOfImages: 3,
  });
  assert.equal(clamped.aspectRatio, "16:9");
  assert.equal(clamped.imageSize, "2K");
  assert.equal(clamped.numberOfImages, 3);
});

test("clampImageParamsForModel: falls back to model.supportedSizes[0] for unsupported size", () => {
  const seedream = getImageModelConfig("seedream-4.5");
  const clamped = clampImageParamsForModel(seedream, {
    aspectRatio: "1:1",
    imageSize: "1K", // seedream-4.5 only supports "2K"
  });
  assert.equal(clamped.imageSize, "2K");
});

test("clampImageParamsForModel: falls back to model.supportedAspectRatios[0] for unsupported ratio", () => {
  const seedream = getImageModelConfig("seedream-4.5");
  const clamped = clampImageParamsForModel(seedream, {
    aspectRatio: "auto", // seedream-4.5 does not include "auto"
    imageSize: "2K",
  });
  assert.equal(clamped.aspectRatio, seedream.supportedAspectRatios[0]);
});

test("clampImageParamsForModel: numberOfImages clamps to 1 for supportsN=false", () => {
  const flux = getImageModelConfig("flux-2-pro");
  const clamped = clampImageParamsForModel(flux, { numberOfImages: 10 });
  assert.equal(clamped.numberOfImages, 1);
});

test("clampImageParamsForModel: numberOfImages clamps to model.maxImages for supportsN=true", () => {
  const seedream = getImageModelConfig("seedream-4.5"); // maxImages = 4
  const clamped = clampImageParamsForModel(seedream, { numberOfImages: 99 });
  assert.equal(clamped.numberOfImages, 4);
});

test("clampImageParamsForModel: numberOfImages floors to 1 for non-positive wish", () => {
  const seedream = getImageModelConfig("seedream-4.5");
  assert.equal(clampImageParamsForModel(seedream, { numberOfImages: 0 }).numberOfImages, 1);
  assert.equal(clampImageParamsForModel(seedream, { numberOfImages: -5 }).numberOfImages, 1);
});

test("clampImageParamsForModel: missing wish fields use model's first supported options", () => {
  const seedream = getImageModelConfig("seedream-5-lite");
  const clamped = clampImageParamsForModel(seedream, {});
  assert.equal(clamped.aspectRatio, seedream.supportedAspectRatios[0]);
  assert.equal(clamped.imageSize, seedream.supportedSizes[0]);
  assert.equal(clamped.numberOfImages, DEFAULT_NUMBER_OF_IMAGES);
});

// ---------------------------------------------------------------------------
// gpt-image-1.5 — quality support
// ---------------------------------------------------------------------------

test("deriveInitialParams: gpt-image-1.5 with quality meta preserves quality", () => {
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "gpt-image-1.5",
    aspectRatio: "3:2",
    imageSize: "1K",
    quality: "high",
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.currentModel.id, "gpt-image-1.5");
  assert.equal(params.aspectRatio, "3:2");
  assert.equal(params.quality, "high");
});

test("deriveInitialParams: gpt-image-1.5 without quality meta defaults to medium", () => {
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "gpt-image-1.5",
    aspectRatio: "1:1",
    imageSize: "1K",
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.quality, "medium");
});

test("deriveInitialParams: gpt-image-1.5 with unsupported aspect ratio falls back to 1:1", () => {
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "gpt-image-1.5",
    aspectRatio: "16:9",
    imageSize: "1K",
    quality: "medium",
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.aspectRatio, "1:1");
});

test("deriveInitialParams: non-gpt model returns undefined quality", () => {
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "nano-banana-2",
    aspectRatio: "1:1",
    imageSize: "1K",
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.quality, undefined);
});

test("clampImageParamsForModel: gpt-image-1.5 keeps supported quality", () => {
  const gpt = getImageModelConfig("gpt-image-1.5");
  const clamped = clampImageParamsForModel(gpt, {
    aspectRatio: "1:1",
    imageSize: "1K",
    quality: "high",
  });
  assert.equal(clamped.quality, "high");
});

test("clampImageParamsForModel: gpt-image-1.5 defaults missing quality to medium", () => {
  const gpt = getImageModelConfig("gpt-image-1.5");
  const clamped = clampImageParamsForModel(gpt, {
    aspectRatio: "1:1",
    imageSize: "1K",
  });
  assert.equal(clamped.quality, "medium");
});

test("clampImageParamsForModel: non-gpt model returns undefined quality", () => {
  const nano = getImageModelConfig("nano-banana-2");
  const clamped = clampImageParamsForModel(nano, {
    aspectRatio: "1:1",
    imageSize: "1K",
    quality: "high",
  });
  assert.equal(clamped.quality, undefined);
});

test("shouldShowFloatingActionBar keeps a bare image selection clean until quick edit or inpaint", () => {
  const image = makeSingleImage("shape:a", { source: "uploaded" } as ImageMeta);
  assert.equal(shouldShowFloatingActionBar(image, false, "normal", false), false);
  assert.equal(shouldShowFloatingActionBar(image, false, "normal", true), true);
  assert.equal(shouldShowFloatingActionBar(image, true, "normal", true), false);
  assert.equal(shouldShowFloatingActionBar(image, false, "inpaint", false), true);
  assert.equal(
    shouldShowFloatingActionBar(makeMultiImage(["a", "b"]), false, "normal", true),
    false,
  );
});

test("quick edit exposes three prompt chips and a non-empty default removal prompt", () => {
  assert.equal(QUICK_EDIT_CHIP_KEYS.length, 3);
  assert.equal(new Set(QUICK_EDIT_CHIP_KEYS).size, 3);
  assert.match(DEFAULT_INPAINT_REMOVAL_PROMPT, /remove the masked object/i);
});

test("getToolbarSafeViewport subtracts docked agent panel and drawers on the right sides", () => {
  const canvas = { x: 0, y: 0, w: 1600, h: 900 };
  const base = {
    agentOpen: true,
    agentWidth: 400,
    agentSide: "left" as const,
    leftDrawerWidth: 320,
    rightDrawerWidth: 280,
  };
  assert.deepEqual(getToolbarSafeViewport(canvas, base), { x: 720, y: 0, w: 600, h: 900 });
  assert.deepEqual(getToolbarSafeViewport(canvas, { ...base, agentSide: "right" }), {
    x: 320,
    y: 0,
    w: 600,
    h: 900,
  });
  assert.deepEqual(
    getToolbarSafeViewport(canvas, { ...base, agentOpen: false, leftDrawerWidth: 0 }),
    { x: 0, y: 0, w: 1320, h: 900 },
  );
});

test("computeSideCardPosition prefers the right, flips left, then sits inside the image", () => {
  const viewport = { x: 0, y: 0, w: 1000, h: 800 };
  const card = { width: 300, height: 200 };
  assert.deepEqual(
    computeSideCardPosition({ left: 100, top: 100, right: 300, bottom: 400 }, card, viewport),
    { left: 316, top: 100 },
  );
  assert.deepEqual(
    computeSideCardPosition({ left: 600, top: 100, right: 900, bottom: 400 }, card, viewport),
    { left: 284, top: 100 },
  );
  // Neither side fits: card sits inside the image's right edge and stays on screen.
  const tight = computeSideCardPosition(
    { left: 20, top: 700, right: 990, bottom: 790 },
    card,
    viewport,
  );
  assert.equal(tight.left, 674);
  assert.equal(tight.top, 592);
});

// gpt-image-2 tests live in floating-action-bar-utils.gpt2.test.ts (file-line limit split).
