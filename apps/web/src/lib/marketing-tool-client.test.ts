import assert from "node:assert/strict";
import test from "node:test";
import {
  buildMarketingLayerizeRequest,
  estimateMarketingToolImageCredits,
  getMarketingLayerResults,
  isMarketingToolImageContentType,
} from "./marketing-tool-client";

test("previews Nano Banana 2.1 reference-inclusive credits", () => {
  assert.equal(estimateMarketingToolImageCredits("nano-banana-2.1", "1:1", "1K"), 8);
  assert.equal(estimateMarketingToolImageCredits("nano-banana-2.1", "1:1", "2K", "medium", 2), 16);
  assert.equal(
    estimateMarketingToolImageCredits("nano-banana-2.1", "auto", "4K", "medium", 14),
    50,
  );
});

test("builds model-specific layerize requests", () => {
  assert.deepEqual(buildMarketingLayerizeRequest("image.png"), {
    imageUrl: "image.png",
    model: "seedream-5-pro",
    mode: "fast",
    toolSlug: "image-layer-separator",
  });
  assert.deepEqual(
    buildMarketingLayerizeRequest("image.png", {
      model: "bria-ad-delayer",
      textMode: "svg",
    }),
    {
      imageUrl: "image.png",
      model: "bria-ad-delayer",
      textMode: "svg",
      toolSlug: "bria-ad-delayer",
    },
  );
});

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

test("preserves editable layer metadata and sorts by provider z-order", () => {
  const results = getMarketingLayerResults({
    results: [
      {
        mediaId: "00000000-0000-4000-8000-000000000001",
        url: "https://cdn.example.com/title.png",
        mediaType: "image",
        layerMetadata: {
          layerIndex: 0,
          layerType: "subject",
          bbox: { x: 0.1, y: 0.1, w: 0.8, h: 0.2 },
          editable: {
            kind: "text",
            text: "Editable title",
            fontFamily: "Inter",
            fontSize: 48,
            fontWeight: 700,
            color: "#112233",
            lineHeight: 1.2,
            letterSpacing: 0,
            textAlign: "left",
            alignX: "flex-start",
            alignY: "flex-start",
            noWrap: false,
            uppercase: false,
            underline: false,
            italic: false,
          },
          canvasSize: { width: 800, height: 600 },
          textMode: "font",
          hidden: true,
          imageStyle: {
            kind: "vector",
            color: "#f5eee4",
            borderRadius: 24,
            borderWidth: 1,
            borderColor: "#221100",
          },
          zOrder: 4,
        },
      },
    ],
  });

  assert.equal(results[0].editable?.kind, "text");
  assert.equal(results[0].hidden, true);
  assert.equal(results[0].zOrder, 4);
  assert.equal(results[0].imageStyle?.borderRadius, 24);
  assert.deepEqual(results[0].canvasSize, { width: 800, height: 600 });
});
