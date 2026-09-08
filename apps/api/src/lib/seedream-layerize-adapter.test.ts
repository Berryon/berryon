import { vi } from "vitest";

vi.mock("./r2", () => ({
  uploadToR2: vi.fn(async ({ key, data }) => ({
    key,
    url: `https://img.berryon.art/${key}`,
    size: data.length,
  })),
}));

import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  buildSeedreamLayerizeBody,
  normalizeSeedreamLayerizeOutput,
  prepareLayerizeImageUrl,
} from "./seedream-layerize-adapter";

describe("normalizeSeedreamLayerizeOutput", () => {
  it.each([
    ["fast", "1K"],
    ["quality", "2K"],
  ] as const)("builds the documented APIMart %s request", (mode, size) => {
    expect(
      buildSeedreamLayerizeBody({
        imageUrl: "https://img.berryon.art/source.png",
        mode,
      }),
    ).toEqual({
      model: "seedream-5-0-pro",
      image_urls: ["https://img.berryon.art/source.png"],
      layer_decomposition: true,
      size,
      output_format: "png",
      nsfw_check: true,
    });
  });

  it("keeps PNG/JPEG URLs direct and converts unsupported source formats to PNG", async () => {
    const direct = "https://img.berryon.art/source.png?signature=private";
    expect(await prepareLayerizeImageUrl(direct, Date.now() + 10_000)).toBe(direct);

    const webp = await sharp({
      create: {
        width: 16,
        height: 16,
        channels: 4,
        background: { r: 255, g: 0, b: 0, alpha: 1 },
      },
    })
      .webp()
      .toBuffer();
    const converted = await prepareLayerizeImageUrl(
      "https://img.berryon.art/source.webp",
      Date.now() + 10_000,
      async () => new Response(new Uint8Array(webp), { status: 200 }),
    );

    expect(converted).toMatch(/^https:\/\/img\.berryon\.art\/generation-prepared\//);
    const { uploadToR2 } = await import("./r2");
    expect(vi.mocked(uploadToR2).mock.calls[0]![0].data.subarray(1, 4).toString()).toBe("PNG");
  });

  it("sorts layers by z-index and preserves semantic placement metadata", () => {
    const layers = normalizeSeedreamLayerizeOutput({
      images: [
        {
          url: [
            "https://upload.apimart.ai/product.png",
            "https://upload.apimart.ai/background.jpeg",
          ],
          output_formats: ["png", "jpeg"],
          layers: [
            {
              z_index: 2,
              bounding_box: {
                absolute: [100, 120, 500, 620],
                normalized: [100, 120, 500, 620],
              },
              name: "Product",
              description: "The foreground product",
            },
            {
              z_index: 0,
              bounding_box: null,
            },
          ],
        },
      ],
    });

    expect(layers).toEqual([
      {
        url: "https://upload.apimart.ai/background.jpeg",
        contentType: "image/jpeg",
        zIndex: 0,
      },
      {
        url: "https://upload.apimart.ai/product.png",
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
        images: [
          {
            url: ["", "https://upload.apimart.ai/layer.png"],
            layers: [
              {
                z_index: 0,
              },
              {
                z_index: Number.NaN,
              },
            ],
          },
        ],
      }),
    ).toEqual([]);
  });
});
