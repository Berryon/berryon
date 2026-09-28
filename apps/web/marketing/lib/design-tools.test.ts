import assert from "node:assert/strict";
import test from "node:test";
import { ditherLuminance, wrapCanvasText } from "./design-tools";

test("both dithering methods preserve dark and light endpoints", () => {
  const pixels = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]);
  for (const method of ["ordered", "floyd-steinberg"] as const) {
    assert.deepEqual([...ditherLuminance(pixels, 2, 1, method)], [0, 255]);
  }
});

test("text layout wraps CJK without dropping characters", () => {
  const lines = wrapCanvasText("海报设计测试", 2, (text) => Array.from(text).length);
  assert.deepEqual(lines, ["海报", "设计", "测试"]);
  assert.equal(lines.join(""), "海报设计测试");
});
