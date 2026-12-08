import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildImageAdjustmentFilterCss,
  buildImageTransformCss,
  DEFAULT_IMAGE_ADJUSTMENTS,
  isDefaultImageAdjustments,
  parseImageAdjustments,
  readImageFlipState,
} from "./image-adjustments";

test("normalizes persisted adjustments and clamps slider extremes", () => {
  for (const input of [
    null,
    [],
    undefined,
    { brightness: NaN, blur: Infinity, temperature: "30" },
  ]) {
    assert.deepEqual(parseImageAdjustments(input), DEFAULT_IMAGE_ADJUSTMENTS);
  }
  assert.deepEqual(
    parseImageAdjustments({
      brightness: 0,
      contrast: 200,
      saturation: -5,
      temperature: 75,
      blur: 25,
    }),
    { brightness: 50, contrast: 150, saturation: 50, temperature: 50, blur: 20 },
  );
});

test("emits only active CSS filters and treats neutral settings as default", () => {
  assert.equal(buildImageAdjustmentFilterCss(DEFAULT_IMAGE_ADJUSTMENTS), "none");
  const adjusted = parseImageAdjustments({
    brightness: 123,
    saturation: 65,
    contrast: 80,
    blur: 3,
    temperature: -50,
  });
  assert.equal(isDefaultImageAdjustments(adjusted), false);
  assert.equal(
    buildImageAdjustmentFilterCss(adjusted),
    "brightness(123%) contrast(80%) saturate(65%) sepia(50%) hue-rotate(170deg) blur(3px)",
  );
});
test("mirrors only explicit flip flags", () => {
  assert.equal(buildImageTransformCss(readImageFlipState(undefined)), undefined);
  assert.equal(
    buildImageTransformCss(readImageFlipState({ flipX: "true", flipY: true })),
    "scale(1, -1)",
  );
  assert.equal(
    buildImageTransformCss(readImageFlipState({ flipX: true, flipY: true })),
    "scale(-1, -1)",
  );
});
