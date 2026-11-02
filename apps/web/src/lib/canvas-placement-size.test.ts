import assert from "node:assert/strict";
import test from "node:test";
import { fitPlacedSize } from "./canvas-placement-size";
import { DEFAULT_MAX_IMAGE_SIZE } from "./image-assets-helpers";

test("new image files fit the shared 640-unit canvas size without changing aspect ratio", () => {
  assert.deepEqual(fitPlacedSize({ width: 2048, height: 1536 }, DEFAULT_MAX_IMAGE_SIZE), {
    width: 640,
    height: 480,
  });
  assert.deepEqual(fitPlacedSize({ width: 600, height: 1200 }, DEFAULT_MAX_IMAGE_SIZE), {
    width: 320,
    height: 640,
  });
});

test("new image files keep their size when already at or below the limit", () => {
  assert.deepEqual(fitPlacedSize({ width: 160, height: 80 }, DEFAULT_MAX_IMAGE_SIZE), {
    width: 160,
    height: 80,
  });
  assert.deepEqual(fitPlacedSize({ width: 320, height: 240 }, DEFAULT_MAX_IMAGE_SIZE), {
    width: 320,
    height: 240,
  });
});

test("extreme image aspect ratios keep valid nonzero shape dimensions", () => {
  assert.deepEqual(fitPlacedSize({ width: 10000, height: 1 }, DEFAULT_MAX_IMAGE_SIZE), {
    width: 640,
    height: 1,
  });
});

test("video files keep the existing 1024px placement limit", () => {
  assert.deepEqual(fitPlacedSize({ width: 2048, height: 1536 }), {
    width: 1024,
    height: 768,
  });
});
