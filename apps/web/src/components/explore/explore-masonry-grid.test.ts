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
  assert.match(source, /imagePreset="previewCard"/);
  assert.match(source, /object-contain/);
  assert.doesNotMatch(source, /imagePreset="projectCard"/);
  assert.doesNotMatch(source, /object-cover/);
});

test("explore masonry grid overlays info without changing media ratio", () => {
  assert.match(source, /className="absolute inset-0 overflow-hidden/);
  assert.match(source, /className="pointer-events-none absolute inset-x-0 bottom-0/);
});

test("explore masonry grid reveals titles only on hover or keyboard focus", () => {
  assert.match(
    source,
    /opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100/,
  );
});

test("explore masonry grid uses compact eight-pixel card gaps", () => {
  assert.match(source, /const EXPLORE_MASONRY_GAP = 8/);
  assert.match(source, /gap: EXPLORE_MASONRY_GAP/);
  assert.match(source, /grid grid-cols-1 gap-2/);
});

test("explore masonry grid does not render asset counts on cards", () => {
  assert.doesNotMatch(source, /mediaCount/);
});

test("explore masonry grid does not render author attribution", () => {
  assert.doesNotMatch(source, /work\.author/);
  assert.doesNotMatch(source, /byAuthor/);
});

test("explore masonry grid does not render category metadata on cards", () => {
  assert.doesNotMatch(source, /categoryLabels/);
  assert.doesNotMatch(source, /work\.publicCategorySlug/);
});

test("explore masonry grid only shows showcase moderation actions to admins", () => {
  assert.match(source, /const \{ data: userData \} = useUserMe\(\)/);
  assert.match(source, /userData\?\.isAdmin === true && item\.work\.category === "showcase"/);
  assert.match(source, /t\("explore\.moderation\.more"\)/);
  assert.match(source, /useHideShowcaseWork/);
  assert.doesNotMatch(source, /admin\.check/);
});

test("explore masonry grid uses a scroll-root aware sentinel for pagination", () => {
  assert.match(source, /loadMoreRef/);
  assert.match(source, /IntersectionObserver/);
  assert.match(source, /root: observerRoot/);
  assert.match(source, /rootMargin: `\$\{LOAD_MORE_DISTANCE\}px 0px`/);
  assert.match(source, /ref=\{loadMoreRef\}/);
});

test("explore masonry grid ignores non-scrollable overflow ancestors", () => {
  assert.match(source, /current\.scrollHeight > current\.clientHeight/);
});

test("explore masonry grid exposes loaded state for browser pagination checks", () => {
  assert.match(source, /data-explore-loaded-count/);
  assert.match(source, /data-explore-can-load-more/);
  assert.match(source, /data-explore-loading-more/);
});

test("explore masonry grid keeps loading when the sentinel is already intersecting after a page settles", () => {
  assert.doesNotMatch(source, /if \(typeof IntersectionObserver !== "undefined"\) return/);
  assert.match(source, /viewport\.bottom >= layout\.totalHeight - LOAD_MORE_DISTANCE/);
  assert.match(
    source,
    /\[canLoadMore, layout\.totalHeight, loadingMore, onLoadMore, viewport\.bottom\]/,
  );
});
