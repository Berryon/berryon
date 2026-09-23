import assert from "node:assert/strict";
import test from "node:test";
import { getCenteredSquareCrop, normalizeTileSize } from "./seamless-texture";

test("centres a square crop inside landscape and portrait images", () => {
  assert.deepEqual(getCenteredSquareCrop(1600, 900), { size: 900, x: 350, y: 0 });
  assert.deepEqual(getCenteredSquareCrop(900, 1600), { size: 900, x: 0, y: 350 });
});

test("keeps local texture exports within practical square bounds", () => {
  assert.equal(normalizeTileSize(Number.NaN), 1024);
  assert.equal(normalizeTileSize(80), 256);
  assert.equal(normalizeTileSize(9000), 4096);
  assert.equal(normalizeTileSize(1024.4), 1024);
});
