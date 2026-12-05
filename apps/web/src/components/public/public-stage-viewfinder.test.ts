import assert from "node:assert/strict";
import test from "node:test";
import { resolveStageViewfinderSpec } from "./public-stage-viewfinder";

test("maps landscape, square, portrait, and auto aspect ratios to bounded viewfinder specs", () => {
  const wide = resolveStageViewfinderSpec("16:9");
  assert.equal(wide.displayRatio, "16:9");
  assert.equal(wide.orientation, "landscape");
  assert.equal(wide.style.aspectRatio, "16 / 9");
  assert.ok(wide.style.width);

  const portrait = resolveStageViewfinderSpec("9 / 16");
  assert.equal(portrait.displayRatio, "9:16");
  assert.equal(portrait.orientation, "portrait");
  assert.equal(portrait.style.aspectRatio, "9 / 16");
  assert.ok(portrait.style.height);

  const square = resolveStageViewfinderSpec("1:1");
  assert.equal(square.displayRatio, "1:1");
  assert.equal(square.orientation, "square");
  assert.equal(square.style.aspectRatio, "1 / 1");

  const auto = resolveStageViewfinderSpec("auto");
  assert.equal(auto.displayRatio, "Auto");
  assert.equal(auto.orientation, "landscape");
});
