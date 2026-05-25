import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./explore-masonry-grid.tsx"), "utf8");

test("explore masonry grid uses virtualized absolute layout", () => {
  assert.match(source, /buildExploreMasonryLayout/);
  assert.match(source, /getVisibleExploreMasonryItems/);
  assert.match(source, /className="absolute"/);
  assert.match(source, /findScrollRoot/);
});

test("explore masonry grid measures after async works mount the container", () => {
  assert.match(source, /const hasWorks = works\.length > 0/);
  assert.match(source, /useContainerWidth\(containerRef, hasWorks\)/);
  assert.match(source, /if \(!hasWorks\) return/);
  assert.match(source, /\}, \[hasWorks\]\)/);
});

test("explore masonry grid does not render author attribution", () => {
  assert.doesNotMatch(source, /work\.author/);
  assert.doesNotMatch(source, /byAuthor/);
});
