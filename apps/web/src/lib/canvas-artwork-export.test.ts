import assert from "node:assert/strict";
import test from "node:test";
import { getRotatedExportDimensions, normalizeExportRotation } from "./canvas-artwork-export";

test("normalizeExportRotation collapses full-turn zero rotations and preserves quarter turns", () => {
  assert.equal(normalizeExportRotation(undefined), 0);
  assert.equal(normalizeExportRotation(0), 0);
  assert.equal(normalizeExportRotation(Math.PI * 2), 0);
  assert.equal(normalizeExportRotation(-Math.PI * 2), 0);

  const quarterTurn = normalizeExportRotation(Math.PI / 2);
  assert.ok(Math.abs(quarterTurn - Math.PI / 2) < 1e-6);

  const negativeQuarter = normalizeExportRotation(-Math.PI / 2);
  assert.ok(Math.abs(negativeQuarter - Math.PI * 1.5) < 1e-6);
});

test("getRotatedExportDimensions swaps width and height for 90 degree turns and scales bounding box", () => {
  assert.deepEqual(getRotatedExportDimensions(1200, 800, 0), { width: 1200, height: 800 });
  assert.deepEqual(getRotatedExportDimensions(1200, 800, Math.PI / 2), {
    width: 800,
    height: 1200,
  });
  assert.deepEqual(getRotatedExportDimensions(1200, 800, Math.PI), {
    width: 1200,
    height: 800,
  });
  const diagonal = getRotatedExportDimensions(100, 100, Math.PI / 4);
  assert.deepEqual(diagonal, { width: 141, height: 141 });
});
