import { strict as assert } from "node:assert";
import { test } from "node:test";
import { normalizeAspectRatio } from "./aspect-ratio";

test("normalizeAspectRatio reduces numeric ratios to simplest terms", () => {
  assert.equal(normalizeAspectRatio("1280:960"), "4:3");
  assert.equal(normalizeAspectRatio("1536:1024"), "3:2");
  assert.equal(normalizeAspectRatio("1024:1536"), "2:3");
});

test("normalizeAspectRatio preserves non-numeric aspect ratio labels", () => {
  assert.equal(normalizeAspectRatio("auto"), "auto");
});

test("normalizeAspectRatio preserves invalid numeric strings", () => {
  assert.equal(normalizeAspectRatio("1280:0"), "1280:0");
  assert.equal(normalizeAspectRatio("1280:960:1"), "1280:960:1");
});
