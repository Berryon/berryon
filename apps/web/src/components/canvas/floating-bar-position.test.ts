import assert from "node:assert/strict";
import test from "node:test";
import { getFloatingBarPlacement } from "./floating-bar-position.ts";

test("without a docked panel the bar is placed against the whole window", () => {
  assert.deepEqual(getFloatingBarPlacement(100, 1440, { left: 0, right: 0 }), {
    left: 334,
    minWidth: "min(480px, calc(100vw - 48px))",
    width: "min(620px, calc(100vw - 48px))",
  });
});

test("the bar stays beside a docked panel on either side", () => {
  const left = getFloatingBarPlacement(100, 1024, { left: 400, right: 0 });
  assert.equal(left.width, "min(620px, 576px)");
  assert.equal(left.left - 576 / 2, 424);
  const right = getFloatingBarPlacement(900, 1024, { left: 0, right: 400 });
  assert.equal(right.left + 576 / 2, 600);
});
