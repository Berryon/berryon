import assert from "node:assert/strict";
import test from "node:test";
import {
  GIF_MAX_FRAME_COUNT,
  GIF_MIN_FRAME_COUNT,
  validateGifAnimationBudget,
  validateGifFrameDimensions,
} from "@repo/shared";
import fc from "fast-check";
import { fitGifDimensions } from "./generation-params";

test("every fitted GIF size passes the shared request validation", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 16, max: 4096 }),
      fc.double({ min: 1 / 3, max: 3, noNaN: true }),
      fc.integer({ min: GIF_MIN_FRAME_COUNT, max: GIF_MAX_FRAME_COUNT }),
      (height, ratio, frameCount) => {
        const size = fitGifDimensions({ width: Math.round(height * ratio), height, frameCount });
        assert.equal(validateGifFrameDimensions(size.width, size.height), null);
        assert.equal(validateGifAnimationBudget({ ...size, frameCount }), null);
      },
    ),
    { numRuns: 2000 },
  );
});
