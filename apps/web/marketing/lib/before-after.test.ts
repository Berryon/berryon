import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type ComparisonSettings, getComparisonLayout, getFittedImageRect } from "./before-after";

describe("before/after image geometry", () => {
  it("keeps both frames and labels inside a 2400 px export for every layout", () => {
    for (const layout of ["horizontal", "vertical"] as const) {
      for (const ratio of ["square", "landscape", "portrait"] as const) {
        for (const showLabels of [true, false]) {
          const settings: ComparisonSettings = {
            layout,
            ratio,
            showLabels,
            fit: "contain",
            labels: ["Before", "After"],
          };
          const result = getComparisonLayout(settings);
          assert.equal(Math.max(result.width, result.height), 2400);
          for (const frame of result.frames) {
            assert.ok(frame.x + frame.width <= result.width + 0.5);
            assert.ok(frame.y + frame.height + result.labelHeight <= result.height + 0.5);
          }
          const [first, second] = result.frames;
          assert.ok(
            layout === "horizontal"
              ? second.x > first.x + first.width
              : second.y > first.y + first.height + result.labelHeight,
          );
        }
      }
    }
  });

  it("contains or center-crops without stretching, including opposite aspect ratios", () => {
    const frame = { x: 100, y: 200, width: 600, height: 600 };
    assert.deepEqual(getFittedImageRect(1200, 600, frame, "contain"), {
      x: 100,
      y: 350,
      width: 600,
      height: 300,
    });
    assert.deepEqual(getFittedImageRect(600, 1200, frame, "cover"), {
      x: 100,
      y: -100,
      width: 600,
      height: 1200,
    });
    assert.throws(() => getFittedImageRect(0, 600, frame, "contain"), /INVALID_IMAGE_DIMENSIONS/);
    assert.throws(
      () => getFittedImageRect(Number.NaN, 600, frame, "cover"),
      /INVALID_IMAGE_DIMENSIONS/,
    );
  });
});
