import assert from "node:assert/strict";
import test from "node:test";
import {
  createExploreMediaSelection,
  getExploreCoverMediaId,
  moveExploreSelectedMedia,
  toggleExploreMediaSelection,
} from "./explore-media-selection";

const media = {
  a: { mediaId: "media-a", title: "A", sortOrder: 2 },
  b: { mediaId: "media-b", title: "B", sortOrder: 0 },
  c: { mediaId: "media-c", title: null, sortOrder: 1 },
};

test("createExploreMediaSelection sorts current assets by post order", () => {
  assert.deepEqual(createExploreMediaSelection([media.a, media.b, media.c]), [
    { mediaId: "media-b", title: "B" },
    { mediaId: "media-c", title: undefined },
    { mediaId: "media-a", title: "A" },
  ]);
});

test("toggleExploreMediaSelection selects, unselects, and respects the maximum", () => {
  const selected = toggleExploreMediaSelection([], { mediaId: "media-a", title: "A" }, 2);
  assert.deepEqual(selected, [{ mediaId: "media-a", title: "A" }]);
  assert.deepEqual(
    toggleExploreMediaSelection(selected, { mediaId: "media-a", title: "A" }, 2),
    [],
  );

  const fullSelection = [
    { mediaId: "media-a", title: "A" },
    { mediaId: "media-b", title: "B" },
  ];
  assert.deepEqual(
    toggleExploreMediaSelection(fullSelection, { mediaId: "media-c", title: "C" }, 2),
    fullSelection,
  );
});

test("moveExploreSelectedMedia reorders selected media without crossing bounds", () => {
  const selected = [
    { mediaId: "media-a", title: "A" },
    { mediaId: "media-b", title: "B" },
    { mediaId: "media-c", title: "C" },
  ];

  assert.deepEqual(moveExploreSelectedMedia(selected, "media-b", -1), [
    { mediaId: "media-b", title: "B" },
    { mediaId: "media-a", title: "A" },
    { mediaId: "media-c", title: "C" },
  ]);
  assert.deepEqual(moveExploreSelectedMedia(selected, "media-a", -1), selected);
  assert.deepEqual(moveExploreSelectedMedia(selected, "media-c", 1), selected);
});

test("getExploreCoverMediaId keeps valid cover and falls back to first selection", () => {
  const selected = [
    { mediaId: "media-a", title: "A" },
    { mediaId: "media-b", title: "B" },
  ];

  assert.equal(getExploreCoverMediaId(selected, "media-b"), "media-b");
  assert.equal(getExploreCoverMediaId(selected, "media-c"), "media-a");
  assert.equal(getExploreCoverMediaId([], "media-b"), undefined);
});
