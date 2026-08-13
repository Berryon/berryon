import { describe, expect, it } from "vitest";
import { normalizeSeedreamLayerizeOutput } from "./seedream-layerize-adapter";

describe("normalizeSeedreamLayerizeOutput", () => {
  it("sorts layers by z-index and preserves semantic placement metadata", () => {
    const layers = normalizeSeedreamLayerizeOutput({
      layers: [
        {
          image: { url: "https://fal.example/product.png", content_type: "image/png" },
          z_index: 2,
          bounding_box: {
            absolute: [100, 120, 500, 620],
            normalized: [100, 120, 500, 620],
          },
          name: "Product",
          description: "The foreground product",
        },
        {
          image: { url: "https://fal.example/background.png" },
          z_index: 0,
          bounding_box: null,
        },
      ],
    });

    expect(layers).toEqual([
      {
        url: "https://fal.example/background.png",
        contentType: "image/png",
        zIndex: 0,
      },
      {
        url: "https://fal.example/product.png",
        contentType: "image/png",
        zIndex: 2,
        boundingBox: {
          absolute: [100, 120, 500, 620],
          normalized: [100, 120, 500, 620],
        },
        name: "Product",
        description: "The foreground product",
      },
    ]);
  });

  it("drops malformed entries instead of creating unusable canvas layers", () => {
    expect(
      normalizeSeedreamLayerizeOutput({
        layers: [
          {
            image: { url: "" },
            z_index: 0,
          },
          {
            image: { url: "https://fal.example/layer.png" },
            z_index: Number.NaN,
          },
        ],
      }),
    ).toEqual([]);
  });
});
