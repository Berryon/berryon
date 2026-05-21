import assert from "node:assert/strict";
import test from "node:test";
import {
  SHOWCASE_CATEGORY,
  getShowcaseExploreListParams,
  getVisibleExploreCategory,
  isShowcaseCategory,
} from "./showcase";

test("showcase feed uses the existing Explore category filter", () => {
  assert.deepEqual(getShowcaseExploreListParams(20), {
    category: SHOWCASE_CATEGORY,
    cursor: null,
    size: 20,
  });
});

test("showcase category is an internal feed selector, not visible card copy", () => {
  assert.equal(isShowcaseCategory("showcase"), true);
  assert.equal(isShowcaseCategory("Showcase"), true);
  assert.equal(isShowcaseCategory(" ecommerce "), false);
  assert.equal(getVisibleExploreCategory("showcase"), null);
  assert.equal(getVisibleExploreCategory("ecommerce"), "ecommerce");
  assert.equal(getVisibleExploreCategory(null), null);
});
