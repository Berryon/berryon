import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./explore-feed-section.tsx"), "utf8");

test("home explore section renders the showcase feed", () => {
  assert.match(source, /getShowcaseExploreListParams\(20\)/);
  assert.match(source, /ExploreMasonryGrid/);
});
