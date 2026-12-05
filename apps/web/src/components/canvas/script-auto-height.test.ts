import assert from "node:assert/strict";
import test from "node:test";
import { getExpandedScriptHeight, getFittedScriptHeight } from "./script-auto-height";

test("script cards grow only by their rendered overflow", () => {
  assert.equal(getExpandedScriptHeight(560, 520, 760), 800);
  assert.equal(getExpandedScriptHeight(560, 520, 519), 560);
  assert.equal(getExpandedScriptHeight(560, 520, 520.25), 561);
});

test("script cards can fit rendered content without preserving obsolete empty height", () => {
  assert.equal(getFittedScriptHeight(33, 126, 32, 2), 193);
  assert.equal(getFittedScriptHeight(20, 40, 20, 2), 160);
});
