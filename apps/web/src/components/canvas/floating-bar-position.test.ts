import assert from "node:assert/strict";
import test from "node:test";
import { getViewportBoundedFloatingBarCenterX } from "./floating-bar-position";

test("floating bars center themselves on narrow viewports", () => {
  assert.equal(getViewportBoundedFloatingBarCenterX(40, 390), 195);
  assert.equal(getViewportBoundedFloatingBarCenterX(350, 390), 195);
});

test("floating bars preserve or clamp their preferred desktop anchor", () => {
  assert.equal(getViewportBoundedFloatingBarCenterX(500, 1000), 500);
  assert.equal(getViewportBoundedFloatingBarCenterX(40, 1000), 334);
  assert.equal(getViewportBoundedFloatingBarCenterX(960, 1000), 666);
});

test("floating bars preserve their preferred anchor without a browser viewport", () => {
  assert.equal(getViewportBoundedFloatingBarCenterX(40), 40);
  assert.equal(getViewportBoundedFloatingBarCenterX(40, -100), 40);
});
