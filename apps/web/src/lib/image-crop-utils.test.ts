import assert from "node:assert/strict";
import test from "node:test";
import type { TLImageShape } from "tldraw";
import {
  applyCropHandleDrag,
  clampCropRect,
  DEFAULT_CROP_RECT,
  getCropOutputSize,
  getCroppedShapeBounds,
  getCropSourceRect,
  getImageEditRegion,
  mapDisplayPointToAsset,
} from "./image-crop-utils";

test("only native image renderers apply tldraw resize flips inside the menu flips", () => {
  const sourcePoint = (meta: Record<string, unknown>) => {
    const shape = { props: { flipX: true, flipY: true }, meta } as unknown as TLImageShape;
    return mapDisplayPointToAsset({ x: 0.25, y: 0.125 }, getImageEditRegion(shape));
  };
  assert.deepEqual(sourcePoint({ name: "Upload" }), { x: 0.25, y: 0.125 });
  assert.deepEqual(sourcePoint({ name: "Upload", flipX: true }), { x: 0.75, y: 0.125 });
  assert.deepEqual(sourcePoint({ flipX: true }), { x: 0.25, y: 0.875 });
  assert.deepEqual(sourcePoint({ name: "Layer", source: "decomposed-layer" }), {
    x: 0.75,
    y: 0.875,
  });
});

test("clampCropRect keeps crop inside normalized bounds", () => {
  assert.deepEqual(clampCropRect({ x: -0.25, y: 0.1, w: 1.4, h: 0.75 }), {
    x: 0,
    y: 0.1,
    w: 1,
    h: 0.75,
  });
});

test("clampCropRect enforces a minimum crop size", () => {
  assert.deepEqual(clampCropRect({ x: 0.96, y: 0.97, w: 0.01, h: 0.01 }, 0.08), {
    x: 0.92,
    y: 0.92,
    w: 0.08,
    h: 0.08,
  });
});

test("applyCropHandleDrag adjusts the left edge and preserves the right edge", () => {
  const next = applyCropHandleDrag(DEFAULT_CROP_RECT, "left", { dx: 0.2, dy: 0 });
  assert.deepEqual(next, { x: 0.2, y: 0, w: 0.8, h: 1 });
});

test("applyCropHandleDrag clamps corner drags to the minimum size", () => {
  const next = applyCropHandleDrag(DEFAULT_CROP_RECT, "bottom-right", { dx: -0.98, dy: -0.98 });
  assert.deepEqual(next, { x: 0, y: 0, w: 0.05, h: 0.05 });
});

test("getCropSourceRect maps normalized crop to source pixels", () => {
  assert.deepEqual(
    getCropSourceRect({ x: 0.25, y: 0.1, w: 0.5, h: 0.6 }, { width: 2000, height: 1000 }),
    { sx: 500, sy: 100, sw: 1000, sh: 600 },
  );
});

test("getCropOutputSize preserves canvas scale from shape size to source pixels", () => {
  assert.deepEqual(
    getCropOutputSize({
      crop: { x: 0.25, y: 0, w: 0.5, h: 1 },
      source: { width: 2000, height: 1000 },
      shape: { width: 1000, height: 500 },
    }),
    { width: 1000, height: 1000 },
  );
});

test("getCroppedShapeBounds maps crop rect back to page shape bounds", () => {
  assert.deepEqual(
    getCroppedShapeBounds({
      crop: { x: 0.25, y: 0.1, w: 0.5, h: 0.6 },
      shape: { x: 100, y: 200, width: 800, height: 600 },
    }),
    { x: 300, y: 260, width: 400, height: 360 },
  );
});

test("nested crop mirrors within the visible region without inflating small source rectangles", () => {
  assert.deepEqual(
    getCropSourceRect(
      { x: 0.1, y: 0.2, w: 0.05, h: 0.1 },
      { width: 2000, height: 1000 },
      { topLeft: { x: 0.1, y: 0.3 }, bottomRight: { x: 0.5, y: 0.8 }, flipX: true, flipY: true },
    ),
    { sx: 880, sy: 650, sw: 40, sh: 50 },
  );
});
