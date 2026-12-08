import assert from "node:assert/strict";
import { test } from "node:test";
import { deriveCanvasDotColor, hexToHsv, hsvToHex, normalizeHexColor } from "./canvas-color-utils";

test("normalizes only valid three and six digit hex strings", () => {
  assert.equal(normalizeHexColor(" #aBc "), "#AABBCC");
  for (const value of ["abc", "#abcd", "#ggg", "red", ""])
    assert.equal(normalizeHexColor(value), null);
  assert.equal(hexToHsv("invalid"), null);
});
test("HSV round-trips primary colors, neutral tones and arbitrary RGB values", () => {
  for (const hex of [
    "#000000",
    "#FFFFFF",
    "#FF0000",
    "#00FF00",
    "#0000FF",
    "#FF0022",
    "#7C5491",
    "#ACACAC",
  ]) {
    const hsv = hexToHsv(hex);
    assert.ok(hsv);
    assert.equal(hsvToHex(hsv.h, hsv.s, hsv.v), hex);
  }
  assert.equal(hsvToHex(-120, 105, 100), "#0000FF");
  assert.deepEqual(hexToHsv("#0f0"), { h: 120, s: 100, v: 100 });
});
test("chooses light or dark dots using perceived background brightness", () => {
  assert.equal(deriveCanvasDotColor("#00f"), deriveCanvasDotColor("#000"));
  assert.equal(deriveCanvasDotColor("#0f0"), deriveCanvasDotColor("#fff"));
  assert.notEqual(deriveCanvasDotColor("#000"), deriveCanvasDotColor("#fff"));
});
