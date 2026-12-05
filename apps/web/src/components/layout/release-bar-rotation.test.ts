import assert from "node:assert/strict";
import test from "node:test";
import {
  advanceRotation,
  RELEASE_BAR_ROTATION_MS,
  RELEASE_BAR_SLIDE_MS,
  shouldAutoRotate,
} from "./release-bar-rotation";

test("a single item never auto-rotates", () => {
  assert.equal(shouldAutoRotate(1, false), false);
  assert.equal(shouldAutoRotate(0, false), false);
});

test("reduced motion disables auto rotation", () => {
  assert.equal(shouldAutoRotate(3, true), false);
});

test("rotation wraps back to the newest item instead of stopping", () => {
  assert.deepEqual(advanceRotation(0, 3), { index: 1 });
  assert.deepEqual(advanceRotation(1, 3), { index: 2 });
  assert.deepEqual(advanceRotation(2, 3), { index: 0 });
});

test("a one-item list stays on index 0", () => {
  assert.deepEqual(advanceRotation(0, 1), { index: 0 });
});

test("the rotation pace is six seconds", () => {
  assert.equal(RELEASE_BAR_ROTATION_MS, 6000);
});

test("the outgoing slide is retired after the vertical transition", () => {
  assert.equal(RELEASE_BAR_SLIDE_MS, 500);
  assert.ok(RELEASE_BAR_SLIDE_MS < RELEASE_BAR_ROTATION_MS);
});
