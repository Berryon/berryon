import assert from "node:assert/strict";
import test from "node:test";
import { getImageModelConfig } from "@repo/shared";
import type { SelectionState } from "@/hooks/use-selection-state";
import type { ImageMeta } from "@/lib/image-assets";
import { DEFAULT_MODEL } from "@/stores/ai-store-constants";
import { clampImageParamsForModel, deriveInitialParams } from "./floating-action-bar-utils";

// Minimal helper — single-image selection with optional meta.
const makeSingleImage = (shapeId: string, meta?: ImageMeta): SelectionState => ({
  type: "single-image",
  shapeId,
  image: {
    id: `${shapeId}-asset`,
    src: "https://example.com/a.png",
    meta,
  },
});

// ---------------------------------------------------------------------------
// gpt-image-2 — custom dimensions support
// ---------------------------------------------------------------------------

test("deriveInitialParams: gpt-image-2 with requestedWidth/Height meta preserves them", () => {
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "gpt-image-2",
    quality: "high",
    requestedWidth: 1536,
    requestedHeight: 1024,
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.currentModel.id, "gpt-image-2");
  assert.equal(params.width, 1536);
  assert.equal(params.height, 1024);
  assert.equal(params.quality, "high");
});

test("deriveInitialParams: gpt-image-2 without requestedWidth/Height meta uses original dimensions", () => {
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "gpt-image-2",
    aspectRatio: "3:4",
    originalWidth: 960,
    originalHeight: 1280,
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.width, 960);
  assert.equal(params.height, 1280);
});

test("deriveInitialParams: gpt-image-2 without dimension meta falls back to aspect preset", () => {
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "gpt-image-2",
    aspectRatio: "3:4",
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.width, 960);
  assert.equal(params.height, 1280);
});

test("deriveInitialParams: gpt-image-2 requested dimensions win over original dimensions", () => {
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "gpt-image-2",
    requestedWidth: 1536,
    requestedHeight: 864,
    originalWidth: 960,
    originalHeight: 1280,
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.width, 1536);
  assert.equal(params.height, 864);
});

test("deriveInitialParams: uploaded image without modelId derives nearest aspect ratio for default model", () => {
  const meta: ImageMeta = {
    source: "uploaded",
    mediaType: "image",
    originalWidth: 1024,
    originalHeight: 1536,
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.currentModel.id, DEFAULT_MODEL.id);
  assert.equal(params.aspectRatio, "2:3");
  assert.equal(params.width, undefined);
  assert.equal(params.height, undefined);
});

test("deriveInitialParams: nano-banana-2 without aspectRatio derives nearest ratio", () => {
  const meta: ImageMeta = {
    source: "ai-generated",
    mediaType: "image",
    modelId: "nano-banana-2",
    originalWidth: 213,
    originalHeight: 320,
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.currentModel.id, "nano-banana-2");
  assert.equal(params.aspectRatio, "2:3");
  assert.equal(params.width, undefined);
  assert.equal(params.height, undefined);
});

test("deriveInitialParams: uploaded derived ratio survives switching to nano-banana-2", () => {
  const meta: ImageMeta = {
    source: "uploaded",
    mediaType: "image",
    originalWidth: 1024,
    originalHeight: 1536,
  };
  const initial = deriveInitialParams(makeSingleImage("shape-1", meta));
  const nano = getImageModelConfig("nano-banana-2");
  const switched = clampImageParamsForModel(nano, {
    aspectRatio: initial.aspectRatio,
    imageSize: initial.imageSize,
    numberOfImages: initial.numberOfImages,
    quality: initial.quality,
    width: initial.width,
    height: initial.height,
  });
  assert.equal(switched.aspectRatio, "2:3");
});

test("clampImageParamsForModel: gpt-image-2 derives W/H from aspect ratio when dimensions are missing", () => {
  const gpt2 = getImageModelConfig("gpt-image-2");
  const clamped = clampImageParamsForModel(gpt2, {
    aspectRatio: "2:3",
    width: undefined,
    height: undefined,
  });
  assert.equal(clamped.aspectRatio, "2:3");
  assert.equal(clamped.width, 1024);
  assert.equal(clamped.height, 1536);
});

test("clampImageParamsForModel: gpt-image-2 preserves auto without width/height", () => {
  const gpt2 = getImageModelConfig("gpt-image-2");
  const clamped = clampImageParamsForModel(gpt2, {
    aspectRatio: "auto",
    width: undefined,
    height: undefined,
  });
  assert.equal(clamped.aspectRatio, "auto");
  assert.equal(clamped.width, undefined);
  assert.equal(clamped.height, undefined);
});

test("clampImageParamsForModel: gpt-image-2 derives W/H for non-square supported ratios", () => {
  const gpt2 = getImageModelConfig("gpt-image-2");

  const portrait = clampImageParamsForModel(gpt2, {
    aspectRatio: "4:5",
    width: undefined,
    height: undefined,
  });
  assert.equal(portrait.width, 1024);
  assert.equal(portrait.height, 1280);

  const landscape = clampImageParamsForModel(gpt2, {
    aspectRatio: "5:4",
    width: undefined,
    height: undefined,
  });
  assert.equal(landscape.width, 1280);
  assert.equal(landscape.height, 1024);
});

test("deriveInitialParams: uploaded ratio survives nano-banana-2 back to gpt-image-2", () => {
  const meta: ImageMeta = {
    source: "uploaded",
    mediaType: "image",
    originalWidth: 1024,
    originalHeight: 1536,
  };
  const initial = deriveInitialParams(makeSingleImage("shape-1", meta));
  const nano = getImageModelConfig("nano-banana-2");
  const gpt2 = getImageModelConfig("gpt-image-2");
  const nanoParams = clampImageParamsForModel(nano, {
    aspectRatio: initial.aspectRatio,
    imageSize: initial.imageSize,
    numberOfImages: initial.numberOfImages,
    quality: initial.quality,
    width: initial.width,
    height: initial.height,
  });
  const gpt2Params = clampImageParamsForModel(gpt2, {
    ...nanoParams,
  });
  assert.equal(nanoParams.aspectRatio, "2:3");
  assert.equal(nanoParams.width, undefined);
  assert.equal(nanoParams.height, undefined);
  assert.equal(gpt2Params.aspectRatio, "2:3");
  assert.equal(gpt2Params.width, 1024);
  assert.equal(gpt2Params.height, 1536);
});

test("deriveInitialParams: ultrawide uploaded ratio survives nano-banana-2 back to gpt-image-2", () => {
  const meta: ImageMeta = {
    source: "uploaded",
    mediaType: "image",
    originalWidth: 2100,
    originalHeight: 900,
  };
  const initial = deriveInitialParams(makeSingleImage("shape-1", meta));
  const nano = getImageModelConfig("nano-banana-2");
  const gpt2 = getImageModelConfig("gpt-image-2");
  const nanoParams = clampImageParamsForModel(nano, {
    aspectRatio: initial.aspectRatio,
    imageSize: initial.imageSize,
    numberOfImages: initial.numberOfImages,
    quality: initial.quality,
    width: initial.width,
    height: initial.height,
  });
  const gpt2Params = clampImageParamsForModel(gpt2, {
    ...nanoParams,
  });
  assert.equal(initial.aspectRatio, "21:9");
  assert.equal(nanoParams.aspectRatio, "21:9");
  assert.equal(gpt2Params.aspectRatio, "21:9");
  assert.equal(gpt2Params.width, 1344);
  assert.equal(gpt2Params.height, 576);
});

test("clampImageParamsForModel: gpt-image-2 passes through valid width/height", () => {
  const gpt2 = getImageModelConfig("gpt-image-2");
  const clamped = clampImageParamsForModel(gpt2, {
    quality: "high",
    width: 1536,
    height: 1024,
  });
  assert.equal(clamped.width, 1536);
  assert.equal(clamped.height, 1024);
});

test("clampImageParamsForModel: gpt-image-2 invalid width/height resets to 1024x1024", () => {
  const gpt2 = getImageModelConfig("gpt-image-2");
  const clamped = clampImageParamsForModel(gpt2, {
    quality: "high",
    width: 1000, // not mult-of-16 → invalid
    height: 1024,
  });
  assert.equal(clamped.width, 1024);
  assert.equal(clamped.height, 1024);
});

test("clampImageParamsForModel: non-gpt-image-2 model returns undefined width/height", () => {
  const nano = getImageModelConfig("nano-banana-2");
  const clamped = clampImageParamsForModel(nano, { width: 1024, height: 1024 });
  assert.equal(clamped.width, undefined);
  assert.equal(clamped.height, undefined);
});

// ---------------------------------------------------------------------------
// HARDCODED_DEFAULTS regression — when a selection has no meta and we fall
// back to defaults, the default model (currently gpt-image-2.6-flare) requires quality
// AND width/height. Previously HARDCODED_DEFAULTS was a static literal with
// quality/width/height hardcoded to undefined, which made the backend reject
// these submits with "Model GPT Image 2 requires quality". All fallback paths
// must carry quality="medium" and valid W/H because DEFAULT_MODEL supports
// both supportsQuality and supportsCustomDimensions.
// ---------------------------------------------------------------------------

test("deriveInitialParams: placeholder without meta carries valid defaults for the default model", () => {
  const selection: SelectionState = {
    type: "single-placeholder",
    shapeId: "shape-1",
    mediaType: "image",
  };
  const params = deriveInitialParams(selection);
  assert.equal(params.currentModel.id, DEFAULT_MODEL.id);
  assert.equal(params.aspectRatio, "1:1");
  assert.equal(params.imageSize, "1K");
  assert.equal(params.background, "auto");
});

test("deriveInitialParams: single-image without meta carries valid defaults for the default model", () => {
  const params = deriveInitialParams(makeSingleImage("shape-1"));
  assert.equal(params.currentModel.id, DEFAULT_MODEL.id);
  assert.equal(params.aspectRatio, "1:1");
  assert.equal(params.imageSize, "1K");
  assert.equal(params.background, "auto");
});

test("deriveInitialParams: none selection carries valid defaults for the default model", () => {
  const params = deriveInitialParams({ type: "none" });
  assert.equal(params.currentModel.id, DEFAULT_MODEL.id);
  assert.equal(params.aspectRatio, "1:1");
  assert.equal(params.imageSize, "1K");
  assert.equal(params.background, "auto");
});
