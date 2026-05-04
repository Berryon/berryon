import assert from "node:assert/strict";
import test from "node:test";
import { buildExploreDetailParams, getExploreRequestParamRows } from "./explore-detail-helpers";

test("buildExploreDetailParams treats UUID path segments as work IDs", () => {
  assert.deepEqual(
    buildExploreDetailParams(
      "550e8400-e29b-41d4-a716-446655440000",
      "7a4e8f50-8191-4d05-a1ee-05396b37fd21",
    ),
    {
      workId: "550e8400-e29b-41d4-a716-446655440000",
      assetId: "7a4e8f50-8191-4d05-a1ee-05396b37fd21",
    },
  );
});

test("buildExploreDetailParams treats non-UUID path segments as slugs", () => {
  assert.deepEqual(buildExploreDetailParams("cinematic-product-shot", undefined), {
    slug: "cinematic-product-shot",
  });
});

test("getExploreRequestParamRows extracts readable rows without dumping raw JSON", () => {
  assert.deepEqual(
    getExploreRequestParamRows({
      prompt: "ignored in params",
      model: "fal/test-model",
      aspectRatio: "16:9",
      imageSize: "landscape_16_9",
      numberOfImages: 4,
      duration: 5,
      referenceImages: ["a", "b"],
      nested: { raw: true },
    }),
    [
      { labelKey: "aspectRatio", value: "16:9" },
      { labelKey: "size", value: "landscape_16_9" },
      { labelKey: "duration", value: "5s" },
      { labelKey: "outputs", value: 4 },
      { labelKey: "references", value: 2 },
    ],
  );
});
