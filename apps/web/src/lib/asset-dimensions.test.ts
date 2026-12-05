import assert from "node:assert/strict";
import test from "node:test";
import { getAssetDimensionBackfill } from "./asset-dimensions.ts";

test("backfills both dimensions when the asset has none", () => {
  assert.deepEqual(getAssetDimensionBackfill({}, 640, 480), { width: 640, height: 480 });
  assert.deepEqual(getAssetDimensionBackfill({ width: null, height: null }, 1024, 768), {
    width: 1024,
    height: 768,
  });
});

test("backfills both fields when only one side is missing", () => {
  assert.deepEqual(getAssetDimensionBackfill({ width: 640, height: null }, 1280, 720), {
    width: 1280,
    height: 720,
  });
  assert.deepEqual(getAssetDimensionBackfill({ width: undefined, height: 480 }, 1600, 900), {
    width: 1600,
    height: 900,
  });
});

test("keeps known dimensions untouched when both sides exist", () => {
  assert.equal(getAssetDimensionBackfill({ width: 640, height: 480 }, 1920, 1080), null);
  // A known (even zero-ish) value counts as present: only null/undefined trigger a backfill.
  assert.deepEqual(getAssetDimensionBackfill({ width: 0, height: null }, 320, 240), {
    width: 320,
    height: 240,
  });
});

test("rejects unusable natural dimensions", () => {
  for (const [width, height] of [
    [0, 480],
    [640, 0],
    [-1, 480],
    [640, -1],
    [Number.NaN, 480],
    [640, Number.POSITIVE_INFINITY],
    [640.5, 480],
    [100_001, 480],
    [640, 100_001],
  ] as const) {
    assert.equal(getAssetDimensionBackfill({}, width, height), null, `${width}x${height}`);
  }
  assert.deepEqual(getAssetDimensionBackfill({}, 1, 1), { width: 1, height: 1 });
  assert.deepEqual(getAssetDimensionBackfill({}, 100_000, 100_000), {
    width: 100_000,
    height: 100_000,
  });
});

test("does not mutate the input asset", () => {
  const asset = Object.freeze({ width: null, height: undefined });
  const snapshot = { ...asset };
  getAssetDimensionBackfill(asset, 800, 600);
  assert.deepEqual(asset, snapshot);
  assert.equal("width" in asset, true);
});
