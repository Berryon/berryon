import assert from "node:assert/strict";
import test from "node:test";
import type { SelectionState } from "@/hooks/use-selection-state";
import type { ImageMeta } from "@/lib/image-assets";
import { getImageModelConfig } from "@repo/shared";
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
// back to defaults, the default model (currently gpt-image-2) requires quality
// AND width/height. Previously HARDCODED_DEFAULTS was a static literal with
// quality/width/height hardcoded to undefined, which made the backend reject
// these submits with "Model GPT Image 2 requires quality". All fallback paths
// must carry quality="medium" and valid W/H because DEFAULT_MODEL supports
// both supportsQuality and supportsCustomDimensions.
// ---------------------------------------------------------------------------

test("deriveInitialParams: placeholder without meta carries quality + W/H for gpt-image-2 default", () => {
  const selection: SelectionState = {
    type: "single-placeholder",
    shapeId: "shape-1",
    mediaType: "image",
  };
  const params = deriveInitialParams(selection);
  assert.equal(params.currentModel.id, "gpt-image-2");
  assert.equal(params.quality, "medium");
  assert.equal(params.width, 1024);
  assert.equal(params.height, 1024);
});

test("deriveInitialParams: single-image without meta carries quality + W/H for gpt-image-2 default", () => {
  const params = deriveInitialParams(makeSingleImage("shape-1"));
  assert.equal(params.currentModel.id, "gpt-image-2");
  assert.equal(params.quality, "medium");
  assert.equal(params.width, 1024);
  assert.equal(params.height, 1024);
});

test("deriveInitialParams: none selection carries quality + W/H for gpt-image-2 default", () => {
  const params = deriveInitialParams({ type: "none" });
  assert.equal(params.currentModel.id, "gpt-image-2");
  assert.equal(params.quality, "medium");
  assert.equal(params.width, 1024);
  assert.equal(params.height, 1024);
});
