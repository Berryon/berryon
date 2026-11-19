import assert from "node:assert/strict";
import test from "node:test";
import { calculateSlices, normalizeCutYs } from "./image-tools";

test("manual cuts preserve existing positions, sort and deduplicate interior pixels", () => {
  const cuts = normalizeCutYs([200, 80.2, 80, 270.7, 0.4, 299.6, NaN, Infinity], 300);
  assert.deepEqual(cuts, [80, 200, 271]);

  const slices = calculateSlices({
    sourceWidth: 120,
    sourceHeight: 300,
    cutYs: cuts.filter((cutY) => cutY !== 200),
  });
  assert.deepEqual(
    slices.map(({ sourceY, sourceHeight }) => [sourceY, sourceHeight]),
    [
      [0, 80],
      [80, 191],
      [271, 29],
    ],
  );
});
