import assert from "node:assert/strict";
import test from "node:test";
import {
  applyCropHandleDrag,
  type CropHandle,
  DEFAULT_CROP_RECT,
  MIN_CROP_SIZE,
  type NormalizedCropRect,
} from "./image-crop-utils";
import {
  applyCropHandleDragWithRatio,
  constrainCropToRatio,
  cropPixelAspect,
  cropRatioLabel,
  initialCropRect,
  NODE_FLOW_CROP_RATIOS,
  normalizedRatioForId,
  sameCropRect,
  sanitizeCropRect,
  sanitizeImageAspect,
} from "./node-flow-crop-ratio";

const HANDLES: CropHandle[] = [
  "top-left",
  "top",
  "top-right",
  "right",
  "bottom-right",
  "bottom",
  "bottom-left",
  "left",
];

function close(actual: number, expected: number, epsilon = 1e-3) {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `expected ${actual} to be within ${epsilon} of ${expected}`,
  );
}

function assertValidRect(rect: NormalizedCropRect) {
  assert.ok(rect.x >= 0 && rect.y >= 0, `origin in bounds: ${JSON.stringify(rect)}`);
  assert.ok(rect.w >= MIN_CROP_SIZE - 1e-6 && rect.h >= MIN_CROP_SIZE - 1e-6, "min size");
  assert.ok(rect.w <= 1 + 1e-6 && rect.h <= 1 + 1e-6, "max size");
  assert.ok(rect.x + rect.w <= 1 + 1e-6 && rect.y + rect.h <= 1 + 1e-6, "within bounds");
}

test("image aspect sanitization falls back for malformed sizes", () => {
  assert.equal(sanitizeImageAspect(2000, 1000), 2);
  assert.equal(sanitizeImageAspect(0, 1000), 1);
  assert.equal(sanitizeImageAspect(-4, 1000), 1);
  assert.equal(sanitizeImageAspect(Number.NaN, 1000), 1);
  assert.equal(sanitizeImageAspect(Number.POSITIVE_INFINITY, 1000), 1);
  assert.equal(sanitizeImageAspect(0, 0, 1.5), 1.5);
});

test("ratio ids map to normalized rect ratios and 'original' is the full image aspect", () => {
  assert.equal(normalizedRatioForId("free", 2), null);
  assert.equal(normalizedRatioForId("original", 2), 1);
  assert.equal(normalizedRatioForId("original", 0.25), 1);
  close(normalizedRatioForId("1:1", 1.5)!, 2 / 3, 1e-9);
  close(normalizedRatioForId("16:9", 2)!, 8 / 9, 1e-9);
  close(normalizedRatioForId("9:16", 2)!, 9 / 32, 1e-9);
  assert.equal(NODE_FLOW_CROP_RATIOS.length, 7);
  assert.deepEqual(
    NODE_FLOW_CROP_RATIOS.map((option) => option.id),
    ["free", "original", "1:1", "4:3", "3:4", "16:9", "9:16"],
  );
  assert.equal(cropRatioLabel(NODE_FLOW_CROP_RATIOS[0]), "free");
  assert.equal(cropRatioLabel(NODE_FLOW_CROP_RATIOS[2]), "1:1");
});

test("the initial crop is the whole image and repairs invalid rects", () => {
  assert.deepEqual(initialCropRect(), DEFAULT_CROP_RECT);
  close(cropPixelAspect(initialCropRect(), 2), 2);
  close(cropPixelAspect(initialCropRect(), 0.5), 0.5);
  const repaired = initialCropRect({ x: -5, y: 5, w: 0, h: Number.NaN });
  assertValidRect(repaired);
  assertValidRect(sanitizeCropRect({ x: Number.NaN, y: 2, w: Number.POSITIVE_INFINITY, h: -1 }));
  assert.deepEqual(initialCropRect({ x: 0.1, y: 0.1, w: 0.5, h: 0.2 }), {
    x: 0.1,
    y: 0.1,
    w: 0.5,
    h: 0.2,
  });
});

test("choosing a ratio re-centers the crop at the requested pixel ratio", () => {
  const square = constrainCropToRatio(DEFAULT_CROP_RECT, normalizedRatioForId("1:1", 2)!);
  close(square.w, 0.5);
  close(square.h, 1);
  close(square.x, 0.25);
  close(cropPixelAspect(square, 2), 1);

  const wide = constrainCropToRatio(DEFAULT_CROP_RECT, normalizedRatioForId("16:9", 1)!);
  close(wide.w, 1);
  close(wide.h, 9 / 16);
  close(wide.y, (1 - 9 / 16) / 2);
  close(cropPixelAspect(wide, 1), 16 / 9);
  assertValidRect(wide);

  const tall = constrainCropToRatio(DEFAULT_CROP_RECT, normalizedRatioForId("9:16", 4)!);
  close(tall.h, 1);
  close(tall.w, 9 / 16 / 4);
  close(cropPixelAspect(tall, 4), 9 / 16);
  assertValidRect(tall);
});

test("ratio constraining respects the minimum size and keeps centers in bounds", () => {
  const tiny = constrainCropToRatio(
    { x: 0.5, y: 0.5, w: 0.05, h: 0.05 },
    normalizedRatioForId("1:1", 2)!,
  );
  assertValidRect(tiny);
  close(cropPixelAspect(tiny, 2), 1);

  const targetRatios: Record<string, number> = {
    "1:1": 1,
    "4:3": 4 / 3,
    "3:4": 3 / 4,
    "16:9": 16 / 9,
    "9:16": 9 / 16,
  };
  for (const [id, target] of Object.entries(targetRatios)) {
    for (const aspect of [0.25, 1, 1.5, 4]) {
      const rect = constrainCropToRatio(
        DEFAULT_CROP_RECT,
        normalizedRatioForId(id as keyof typeof targetRatios as never, aspect)!,
      );
      assertValidRect(rect);
      close(cropPixelAspect(rect, aspect), target, 2e-3);
    }
  }

  // Invalid ratios fall back to a plain clamp instead of NaN geometry.
  assert.deepEqual(constrainCropToRatio(DEFAULT_CROP_RECT, 0), DEFAULT_CROP_RECT);
  assert.deepEqual(constrainCropToRatio(DEFAULT_CROP_RECT, Number.NaN), DEFAULT_CROP_RECT);
});

test("handle drags keep the locked ratio and stay inside the image", () => {
  const start: NormalizedCropRect = { x: 0.2, y: 0.2, w: 0.4, h: 0.4 };
  const ratio = normalizedRatioForId("16:9", 1.5)!;
  for (const handle of HANDLES) {
    const next = applyCropHandleDragWithRatio(start, handle, { dx: 0.08, dy: 0.05 }, ratio);
    assertValidRect(next);
    close(cropPixelAspect(next, 1.5), 16 / 9, 5e-3);
  }
});

test("corner and edge handles keep their opposite anchor when the ratio is locked", () => {
  const start: NormalizedCropRect = { x: 0.25, y: 0.3, w: 0.2, h: 0.2 };
  const ratio = 0.5;
  const bottomRight = applyCropHandleDragWithRatio(
    start,
    "bottom-right",
    { dx: 0.05, dy: 0.01 },
    ratio,
  );
  close(bottomRight.x, 0.25);
  close(bottomRight.y, 0.3);
  close(bottomRight.w / bottomRight.h, ratio);

  const left = applyCropHandleDragWithRatio(start, "left", { dx: -0.05, dy: 0 }, ratio);
  close(left.x + left.w, 0.45);
  close(left.w / left.h, ratio);
  assertValidRect(left);

  const top = applyCropHandleDragWithRatio(start, "top", { dx: 0, dy: -0.05 }, ratio);
  close(top.y + top.h, 0.5);
  close(top.w / top.h, ratio);
  assertValidRect(top);

  // Large drags clamp at the image bounds instead of leaving the image.
  const clamped = applyCropHandleDragWithRatio(start, "bottom-right", { dx: 5, dy: 5 }, ratio);
  assertValidRect(clamped);
  close(clamped.w / clamped.h, ratio);
});

test("free ratios keep the plain crop-handle behavior", () => {
  const start: NormalizedCropRect = { x: 0.2, y: 0.25, w: 0.4, h: 0.3 };
  const delta = { dx: 0.1, dy: -0.05 };
  const expected = applyCropHandleDrag(start, "bottom-right", delta);
  assert.deepEqual(applyCropHandleDragWithRatio(start, "bottom-right", delta, 0), expected);
  assert.deepEqual(
    applyCropHandleDragWithRatio(start, "bottom-right", delta, Number.NaN),
    expected,
  );
});

test("sameCropRect compares rects with pixel tolerance", () => {
  assert.equal(sameCropRect(DEFAULT_CROP_RECT, { ...DEFAULT_CROP_RECT }), true);
  assert.equal(sameCropRect(DEFAULT_CROP_RECT, { ...DEFAULT_CROP_RECT, x: 0.01 }), false);
});
