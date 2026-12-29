import assert from "node:assert/strict";
import test from "node:test";
import { isFilmCompact } from "./use-film-compact";

test("the inspector overlays on narrow windows and beside a very wide Agent panel", () => {
  assert.equal(isFilmCompact(1440, 400), false);
  assert.equal(isFilmCompact(1100, 400), false);
  assert.equal(isFilmCompact(1099, 0), true);
  assert.equal(isFilmCompact(1280, 720), true);
  assert.equal(isFilmCompact(390, 0), true);
});
