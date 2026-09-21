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
      output_format: "jpeg",
      nsfw_check: true,
    });
  });

  it.each(["jpeg", "png"] as const)(
    "keeps actual %s bytes at extensionless URLs without reencoding",
    async (format) => {
      vi.clearAllMocks();
      const source = await sharp({
        create: { width: 16, height: 16, channels: 3, background: "red" },
      })
        .toFormat(format)
        .toBuffer();
      const direct = "https://img.berryon.art/generation-results/task/0";
      expect(
        await prepareLayerizeImageUrl(
          direct,
          Date.now() + 10_000,
          async () => new Response(new Uint8Array(source)),
        ),
      ).toBe(direct);
      const { uploadToR2 } = await import("./r2");
      expect(uploadToR2).not.toHaveBeenCalled();
    },
  );

  it.each([
    [1, "jpeg"],
    [0.5, "png"],
  ] as const)(
    "converts WebP alpha=%s to %s using bytes, not the URL suffix",
    async (alpha, format) => {
      vi.clearAllMocks();
      const webp = await sharp({
        create: {
          width: 16,
          height: 16,
          channels: 4,
          background: { r: 255, g: 0, b: 0, alpha },
        },
      })
        .webp()
        .toBuffer();
      const converted = await prepareLayerizeImageUrl(
        "https://img.berryon.art/misleading.jpg",
        Date.now() + 10_000,
        async () => new Response(new Uint8Array(webp), { status: 200 }),
      );

      expect(converted).toMatch(/^https:\/\/img\.berryon\.art\/generation-prepared\//);
      const { uploadToR2 } = await import("./r2");
      const upload = vi.mocked(uploadToR2).mock.calls[0]![0];
      expect(upload.contentType).toBe(`image/${format}`);
      expect((await sharp(upload.data).metadata()).format).toBe(format);
    },
  );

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
