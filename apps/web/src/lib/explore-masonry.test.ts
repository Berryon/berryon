import assert from "node:assert/strict";
import test from "node:test";
import {
  buildExploreMasonryLayout,
  getExploreMasonryColumnCount,
  getExploreMasonryImageHeight,
  getVisibleExploreMasonryItems,
} from "./explore-masonry";

const works = [
  { id: "a", coverWidth: 1200, coverHeight: 1600 },
  { id: "b", coverWidth: 1600, coverHeight: 900 },
  { id: "c", coverWidth: 1024, coverHeight: 1024 },
  { id: "d", coverWidth: null, coverHeight: null },
];

test("explore masonry derives responsive column counts", () => {
  assert.equal(getExploreMasonryColumnCount({ containerWidth: 240 }), 1);
  assert.equal(getExploreMasonryColumnCount({ containerWidth: 580 }), 2);
  assert.equal(getExploreMasonryColumnCount({ containerWidth: 1220 }), 4);
  assert.equal(getExploreMasonryColumnCount({ containerWidth: 1800, maxColumns: 5 }), 5);
});

test("explore masonry sizes images from cover dimensions", () => {
  assert.equal(getExploreMasonryImageHeight(works[0], 240), 320);
  assert.equal(getExploreMasonryImageHeight(works[1], 240), 156);
  assert.equal(getExploreMasonryImageHeight(works[3], 240), 180);
});

test("explore masonry places items into the shortest column", () => {
  const layout = buildExploreMasonryLayout(works, {
    containerWidth: 800,
    maxColumns: 3,
  });

  assert.equal(layout.columnCount, 3);
  assert.equal(layout.items[0].column, 0);
  assert.equal(layout.items[1].column, 1);
  assert.equal(layout.items[2].column, 2);
  assert.equal(layout.items[3].column, 1);
  assert.ok(layout.totalHeight > layout.items[0].height);
});

test("explore masonry uses the media aspect ratio for the full card by default", () => {
  const layout = buildExploreMasonryLayout([works[0]], {
    containerWidth: 240,
  });

  assert.equal(layout.items[0].height, layout.items[0].imageHeight);
});

test("explore masonry returns only visible items with overscan", () => {
  const layout = buildExploreMasonryLayout(works, {
    containerWidth: 800,
    maxColumns: 2,
  });
  const visible = getVisibleExploreMasonryItems(layout.items, 0, 220, 0);

  assert.deepEqual(
    visible.map((item) => item.work.id),
    ["a", "b"],
  );
});
