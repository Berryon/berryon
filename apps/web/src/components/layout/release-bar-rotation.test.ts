import assert from "node:assert/strict";
import test from "node:test";
import {
  advanceRotation,
  RELEASE_BAR_ROTATION_MS,
  shouldAutoRotate,
} from "./release-bar-rotation";

test("a single item never auto-rotates", () => {
  assert.equal(shouldAutoRotate(1, false), false);
  assert.equal(shouldAutoRotate(0, false), false);
});

test("reduced motion disables auto rotation", () => {
  assert.equal(shouldAutoRotate(3, true), false);
});

test("rotation stops on the last item after one full cycle", () => {
  assert.deepEqual(advanceRotation(0, 3), { index: 1, stopped: false });
  assert.deepEqual(advanceRotation(1, 3), { index: 2, stopped: true });
  assert.deepEqual(advanceRotation(2, 3), { index: 2, stopped: true });
});

test("a one-item list stays on index 0", () => {
  assert.deepEqual(advanceRotation(0, 1), { index: 0, stopped: true });
});

test("the rotation pace is six seconds", () => {
  assert.equal(RELEASE_BAR_ROTATION_MS, 6000);
});
