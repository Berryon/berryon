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

test("deriveInitialParams: gpt-image-2 without requestedWidth/Height meta defaults to 1024x1024", () => {
  const meta: ImageMeta = {
    source: "ai-generated",
    modelId: "gpt-image-2",
  };
  const params = deriveInitialParams(makeSingleImage("shape-1", meta));
  assert.equal(params.width, 1024);
  assert.equal(params.height, 1024);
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
