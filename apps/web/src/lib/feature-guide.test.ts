import assert from "node:assert/strict";
import test from "node:test";
import { FEATURE_GUIDE_SOURCES, FEATURE_GUIDE_URL, getFeatureGuideUrl } from "./feature-guide";

test("feature guide points to the Chinese canonical marketing page", () => {
  assert.equal(FEATURE_GUIDE_URL, "https://berryon.art/zh-CN/guides/canvas");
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
    "https://berryon.art/zh-CN/guides/canvas?guide_source=empty_canvas",
  );
});
