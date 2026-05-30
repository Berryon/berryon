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

test("explore masonry grid uses non-cropping image previews", () => {
  assert.match(source, /imagePreset="preview"/);
  assert.match(source, /object-contain/);
  assert.doesNotMatch(source, /imagePreset="projectCard"/);
  assert.doesNotMatch(source, /object-cover/);
});

test("explore masonry grid overlays info without changing media ratio", () => {
  assert.match(source, /className="absolute inset-0 overflow-hidden/);
  assert.match(source, /className="absolute inset-x-0 bottom-0/);
});

test("explore masonry grid does not render asset counts on cards", () => {
  assert.doesNotMatch(source, /mediaCount/);
});

test("explore masonry grid does not render author attribution", () => {
  assert.doesNotMatch(source, /work\.author/);
  assert.doesNotMatch(source, /byAuthor/);
});

test("explore masonry grid uses public category label mappings", () => {
  assert.match(source, /categoryLabels/);
  assert.match(source, /work\.publicCategorySlug/);
  assert.doesNotMatch(source, /getVisibleExploreCategory/);
});

test("explore masonry grid uses a scroll-root aware sentinel for pagination", () => {
  assert.match(source, /loadMoreRef/);
  assert.match(source, /IntersectionObserver/);
  assert.match(source, /root: observerRoot/);
  assert.match(source, /rootMargin: `\$\{LOAD_MORE_DISTANCE\}px 0px`/);
  assert.match(source, /ref=\{loadMoreRef\}/);
});
