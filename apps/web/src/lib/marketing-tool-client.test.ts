import assert from "node:assert/strict";
import test from "node:test";
import {
  estimateMarketingToolImageCredits,
  getMarketingLayerResults,
  isMarketingToolImageContentType,
} from "./marketing-tool-client";

test("accepts only marketing tool image upload types", () => {
  for (const contentType of ["image/png", "image/jpeg", "image/webp"]) {
    assert.equal(isMarketingToolImageContentType(contentType), true);
  }
  assert.equal(isMarketingToolImageContentType("image/svg+xml"), false);
});

test("quotes the registered model and aspect ratio", () => {
  assert.equal(estimateMarketingToolImageCredits("nano-banana-2", "16:9"), 12);
});

test("keeps only image layer results and sorts them by layer index", () => {
  const results = getMarketingLayerResults({
    results: [
      {
        mediaId: "00000000-0000-4000-8000-000000000002",
        url: "https://cdn.example.com/subject.png",
        mediaType: "image",
        layerMetadata: {
          layerIndex: 2,
          layerType: "subject",
          bbox: { x: 0.2, y: 0.3, w: 0.4, h: 0.5 },
        },
      },
      {
        mediaId: "00000000-0000-4000-8000-000000000003",
        url: "https://cdn.example.com/video.mp4",
        mediaType: "video",
      },
      {
        mediaId: "00000000-0000-4000-8000-000000000001",
        url: "https://cdn.example.com/background.png",
        mediaType: "image",
        layerMetadata: {
          layerIndex: 0,
          layerType: "background",
          bbox: { x: 0, y: 0, w: 1, h: 1 },
        },
      },
    ],
  });

  assert.deepEqual(results[1].bbox, { x: 0.2, y: 0.3, w: 0.4, h: 0.5 });
  assert.deepEqual(
    results.map(({ index, type }) => ({ index, type })),
    [
      { index: 0, type: "background" },
      { index: 2, type: "subject" },
    ],
  );
});
