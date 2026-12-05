import assert from "node:assert/strict";
import test from "node:test";
import {
  FEATURE_GUIDE_SOURCES,
  FEATURE_GUIDE_URL,
  getFeatureGuideBaseUrl,
  getFeatureGuideUrl,
} from "./feature-guide";

test("feature guide points to the same-origin Chinese guide", () => {
  assert.equal(FEATURE_GUIDE_URL, "/zh-CN/guides/canvas");
});

test("feature guide source tags are allowlisted and encoded", () => {
  assert.deepEqual(FEATURE_GUIDE_SOURCES, [
    "sidebar",
    "empty_canvas",
    "release_dialog",
    "legacy_route",
  ]);
  assert.equal(
    getFeatureGuideUrl("empty_canvas"),
    "/zh-CN/guides/canvas?guide_source=empty_canvas",
  );
});

test("feature guide no longer depends on the separate Marketing origin", () => {
  assert.equal(getFeatureGuideBaseUrl(), "/zh-CN/guides/canvas");
  assert.equal(
    getFeatureGuideUrl("release_dialog"),
    "/zh-CN/guides/canvas?guide_source=release_dialog",
  );
});
