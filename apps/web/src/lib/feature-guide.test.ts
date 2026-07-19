import assert from "node:assert/strict";
import test from "node:test";
import {
  FEATURE_GUIDE_SOURCES,
  FEATURE_GUIDE_URL,
  getFeatureGuideBaseUrl,
  getFeatureGuideUrl,
} from "./feature-guide";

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

test("feature guide uses the main Portless marketing service during local development", () => {
  const runtimeLocation = {
    hostname: "berryon.localhost",
    protocol: "https:",
  };

  assert.equal(
    getFeatureGuideBaseUrl(runtimeLocation),
    "https://marketing.berryon.localhost/zh-CN/guides/canvas",
  );
  assert.equal(
    getFeatureGuideUrl("sidebar", runtimeLocation),
    "https://marketing.berryon.localhost/zh-CN/guides/canvas?guide_source=sidebar",
  );
});

test("feature guide preserves the Portless worktree prefix", () => {
  const runtimeLocation = {
    hostname: "fix-ui.berryon.localhost",
    protocol: "https:",
  };

  assert.equal(
    getFeatureGuideUrl("release_dialog", runtimeLocation),
    "https://fix-ui.marketing.berryon.localhost/zh-CN/guides/canvas?guide_source=release_dialog",
  );
});

test("feature guide falls back to Astro's fixed local port without Portless", () => {
  assert.equal(
    getFeatureGuideUrl("legacy_route", {
      hostname: "127.0.0.1",
      protocol: "http:",
    }),
    "http://localhost:4321/zh-CN/guides/canvas?guide_source=legacy_route",
  );
});

test("feature guide keeps production and preview hosts on the canonical marketing domain", () => {
  for (const hostname of ["app.berryon.art", "berryon.art", "preview.example.com"]) {
    assert.equal(
      getFeatureGuideUrl("empty_canvas", { hostname, protocol: "https:" }),
      "https://berryon.art/zh-CN/guides/canvas?guide_source=empty_canvas",
    );
  }
});
