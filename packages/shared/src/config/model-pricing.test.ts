import { describe, expect, it } from "vitest";
import { quoteImageMicroUsd, quoteVideoEditMicroUsd, quoteVideoMicroUsd } from "../lib/quote";
import { getImageModelConfig } from "./models";
import { PRICING_PROFILES } from "./pricing-profiles";

describe("Nano Banana 2.1 fixed product quotes", () => {
  it("includes each reference input in the quote at every supported resolution", () => {
    for (const [imageSize, base] of [
      ["1K", 60_000],
      ["2K", 80_000],
      ["4K", 160_000],
    ] as const) {
      for (const referenceImageCount of [0, 1, 2, 14]) {
        expect(
          quoteImageMicroUsd({
            modelId: "nano-banana-2.1",
            imageSize,
            referenceImageCount,
          }).supplierMicroUsd,
        ).toBe(base + referenceImageCount * 2_000);
      }
    }
    expect(getImageModelConfig("nano-banana-2.1")).toMatchObject({
      provider: "fal",
      maxImages: 1,
      supportsN: false,
      maxReferenceImages: 14,
      supportedSizes: ["1K", "2K", "4K"],
    });
  });

  it("rejects malformed reference counts and keeps other models reference-free", () => {
    for (const referenceImageCount of [-1, 0.5, 15, Number.NaN]) {
      expect(() =>
        quoteImageMicroUsd({ modelId: "nano-banana-2.1", referenceImageCount }),
      ).toThrow();
    }
    expect(
      quoteImageMicroUsd({ modelId: "nano-banana-2", referenceImageCount: 14 }).supplierMicroUsd,
    ).toBe(15_000);
    expect(
      quoteImageMicroUsd({ modelId: "nano-banana-2", referenceImageCount: 15 }).supplierMicroUsd,
    ).toBe(15_000);
    expect(
      quoteImageMicroUsd({ modelId: "nano-banana-pro", referenceImageCount: 14 }).supplierMicroUsd,
    ).toBe(25_000);
  });
});

describe("supplier list prices in micro-USD", () => {
  it("charges Nano Banana 2, Nano Banana Pro, and GPT Image 1.5 their exact list price", () => {
    expect(
      quoteImageMicroUsd({ modelId: "nano-banana-2", imageSize: "0.5K" }).supplierMicroUsd,
    ).toBe(15_000);
    expect(quoteImageMicroUsd({ modelId: "nano-banana-2", imageSize: "1K" }).supplierMicroUsd).toBe(
      15_000,
    );
    expect(quoteImageMicroUsd({ modelId: "nano-banana-2", imageSize: "2K" }).supplierMicroUsd).toBe(
      17_500,
    );
    expect(quoteImageMicroUsd({ modelId: "nano-banana-2", imageSize: "4K" }).supplierMicroUsd).toBe(
      22_500,
    );
    expect(
      quoteImageMicroUsd({ modelId: "nano-banana-pro", imageSize: "1K" }).supplierMicroUsd,
    ).toBe(25_000);
    expect(
      quoteImageMicroUsd({ modelId: "nano-banana-pro", imageSize: "4K" }).supplierMicroUsd,
    ).toBe(37_500);
    expect(
      quoteImageMicroUsd({ modelId: "gpt-image-1.5", quality: "low", aspectRatio: "1:1" })
        .supplierMicroUsd,
    ).toBe(19_900);
    expect(
      quoteImageMicroUsd({ modelId: "gpt-image-1.5", quality: "high", aspectRatio: "2:3" })
        .supplierMicroUsd,
    ).toBe(200_000);
    // A ratio missing from the matrix falls back to the 1:1 price, never $0.
    expect(
      quoteImageMicroUsd({ modelId: "gpt-image-1.5", quality: "medium", aspectRatio: "16:9" })
        .supplierMicroUsd,
    ).toBe(34_900);
  });

  it("multiplies by output count and GIF frame blocks", () => {
    expect(
      quoteImageMicroUsd({ modelId: "midjourney-v8.2", imageSize: "1K", numberOfImages: 4 })
        .supplierMicroUsd,
    ).toBe(68_800);
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2.6-flare",
        quality: "medium",
        width: 1024,
        height: 1024,
        outputFormat: "gif",
        frameCount: 16,
      }).supplierMicroUsd,
    ).toBe(69_800);
  });

  it("charges video models per second at the list rate", () => {
    expect(
      quoteVideoMicroUsd({ modelId: "seedance-2.0", resolution: "480p", duration: 5 })
        .supplierMicroUsd,
    ).toBe(330_000);
    expect(
      quoteVideoMicroUsd({ modelId: "seedance-2.0", resolution: "720p", duration: 5 })
        .supplierMicroUsd,
    ).toBe(710_000);
    expect(
      quoteVideoMicroUsd({ modelId: "seedance-2.0", resolution: "1080p", duration: 5 })
        .supplierMicroUsd,
    ).toBe(1_772_000);
    // Out-of-matrix duration uses the per-second fallback rate.
    expect(
      quoteVideoMicroUsd({ modelId: "seedance-2.0", resolution: "720p", duration: 3 })
        .supplierMicroUsd,
    ).toBe(426_000);
    expect(
      quoteVideoMicroUsd({ modelId: "seedance-2.5", resolution: "1080p", duration: 30 })
        .supplierMicroUsd,
    ).toBe(20_047_500);
    expect(quoteVideoMicroUsd({ modelId: "kling-v3-pro", duration: 5 }).supplierMicroUsd).toBe(
      560_000,
    );
    expect(
      quoteVideoMicroUsd({ modelId: "veo-3.1-fast-generate-preview", duration: 4 })
        .supplierMicroUsd,
    ).toBe(400_000);
    expect(
      quoteVideoMicroUsd({ modelId: "minimax-h3", resolution: "768p", duration: 5 })
        .supplierMicroUsd,
    ).toBe(400_000);
    expect(quoteVideoEditMicroUsd({ resolution: "1080p", duration: 5 }).supplierMicroUsd).toBe(
      2_800_000,
    );
  });
});

describe("Ideogram 4.5 and FLUX.3 Image product contracts", () => {
  it("charges Ideogram by quality and output count, independent of size", () => {
    for (const imageSize of ["1K", "2K"] as const) {
      for (const [quality, microUsd] of [
        ["low", 30_000],
        ["medium", 60_000],
        ["high", 100_000],
      ] as const) {
        expect(
          quoteImageMicroUsd({
            modelId: "ideogram-4.5",
            imageSize,
            aspectRatio: "auto",
            quality,
            numberOfImages: 2,
          }).supplierMicroUsd,
        ).toBe(microUsd * 2);
      }
    }
    expect(getImageModelConfig("ideogram-4.5")).toMatchObject({
      provider: "fal",
      maxImages: 4,
      maxReferenceImages: 5,
      supportsQuality: true,
      preservesReferenceDimensions: true,
    });
  });

  it("charges FLUX.3 at the regular 1K price and caps its inputs", () => {
    expect(quoteImageMicroUsd({ modelId: "flux-3-image", imageSize: "1K" }).supplierMicroUsd).toBe(
      48_000,
    );
    expect(getImageModelConfig("flux-3-image")).toMatchObject({
      provider: "fal",
      maxImages: 1,
      supportsN: false,
      maxReferenceImages: 10,
      supportedSizes: ["1K"],
    });
  });

  it("charges FLUX.3 Klein by APIMart resolution without a reference surcharge", () => {
    expect(
      quoteImageMicroUsd({ modelId: "flux-3-image-klein", imageSize: "1K" }).supplierMicroUsd,
    ).toBe(11_250);
    expect(
      quoteImageMicroUsd({ modelId: "flux-3-image-klein", imageSize: "2K" }).supplierMicroUsd,
    ).toBe(17_500);
    expect(
      quoteImageMicroUsd({
        modelId: "flux-3-image-klein",
        imageSize: "4K",
        referenceImageCount: 10,
      }).supplierMicroUsd,
    ).toBe(45_000);
    expect(getImageModelConfig("flux-3-image-klein")).toMatchObject({
      provider: "apimart",
      maxImages: 1,
      supportsN: false,
      maxReferenceImages: 10,
      supportedSizes: ["1K", "2K", "4K"],
    });
  });
});

it("quotes Kling 4.5 by output second and defaults to the provider 1080p tier", () => {
  const modelId = "kling-v4.5-preview";
  for (let duration = 3; duration <= 45; duration++) {
    expect(quoteVideoMicroUsd({ modelId, duration, resolution: "480p" }).supplierMicroUsd).toBe(
      58824 * duration,
    );
    expect(quoteVideoMicroUsd({ modelId, duration }).supplierMicroUsd).toBe(220588 * duration);
  }
});

describe("supplier and Cloud price matrix", () => {
  function charges(supplierMicroUsd: number) {
    return { supplierMicroUsd, microUsd: Math.round(supplierMicroUsd * 1.2) };
  }

  it("applies each size and paid reference per output, up to the model limit", () => {
    for (const [modelId, sizes, rate, free] of [
      [
        "muse-image-2",
        [
          ["1K", 10000],
          ["2K", 10000],
        ],
        0,
        0,
      ],
      [
        "flux-3.1-image",
        [
          ["1K", 37500],
          ["2K", 75000],
          ["4K", 350000],
        ],
        0,
        0,
      ],
      [
        "flux-3.1-image-fast",
        [
          ["1K", 18750],
          ["2K", 50000],
          ["4K", 137500],
        ],
        0,
        0,
      ],
      [
        "flux-2-pro",
        [
          ["1K", 37_500],
          ["2K", 93_750],
        ],
        75_000,
        0,
      ],
      [
        "flux-3-image-klein",
        [
          ["1K", 11_250],
          ["2K", 17_500],
          ["4K", 45_000],
        ],
        0,
        0,
      ],
      [
        "kling-v4-image",
        [
          ["2K", 57_144],
          ["4K", 85_715],
        ],
        2_857,
        0,
      ],
      [
        "seedream-5.5",
        [
          ["1K", 20_000],
          ["2K", 35_000],
          ["4K", 35_000],
        ],
        6_400,
        0,
      ],
      [
        "seedream-5-pro",
        [
          ["1K", 45_000],
          ["2K", 90_000],
          ["4K", 90_000],
        ],
        3_000,
        1,
      ],
    ] as const) {
      const limit = getImageModelConfig(modelId).maxReferenceImages ?? 16;
      for (const [imageSize, base] of sizes) {
        for (let refs = 0; refs <= limit; refs++) {
          for (const numberOfImages of [1, 3]) {
            expect(
              quoteImageMicroUsd({ modelId, imageSize, referenceImageCount: refs, numberOfImages }),
            ).toMatchObject(charges((base + Math.max(0, refs - free) * rate) * numberOfImages));
          }
        }
      }
      if (rate) {
        for (const referenceImageCount of [-1, 0.5, Number.NaN, limit + 1]) {
          expect(() => quoteImageMicroUsd({ modelId, referenceImageCount })).toThrow(
            /referenceImageCount/,
          );
        }
      }
    }
  });

  it("retains the paid references when only a flat rate is configured", () => {
    const original = PRICING_PROFILES["image-flat"];
    try {
      PRICING_PROFILES["image-flat"] = { ...original, sizeMicroUsdMatrix: undefined };
      expect(quoteImageMicroUsd({ modelId: "flux-2-pro", referenceImageCount: 2 })).toMatchObject(
        charges(187_500),
      );
    } finally {
      PRICING_PROFILES["image-flat"] = original;
    }
  });

  it("covers every GPT quality and pixel bucket at both boundaries", () => {
    for (const [models, buckets] of [
      [
        ["gpt-image-2"],
        [
          [786_432, 10_000, 45_000, 170_000],
          [1_048_576, 10_000, 60_000, 220_000],
          [1_572_864, 10_000, 90_000, 350_000],
          [2_073_600, 10_000, 90_000, 350_000],
          [3_686_400, 10_000, 90_000, 350_000],
          [8_294_400, 20_000, 150_000, 570_000],
        ],
      ],
      [
        [
          "gpt-image-2.5-flare",
          "gpt-image-2.5-sunburst",
          "gpt-image-2.6-flare",
          "gpt-image-2.6-sunburst",
        ],
        [
          [1_048_576, 19_900, 34_900, 119_900],
          [4_194_304, 45_000, 75_000, 130_000],
          [8_294_400, 70_000, 120_000, 200_000],
        ],
      ],
    ] as const) {
      let min = 1;
      for (const [max, low, medium, high] of buckets) {
        for (const modelId of models) {
          for (const quality of ["low", "medium", "high"] as const) {
            for (const width of [min, max]) {
              expect(
                quoteImageMicroUsd({
                  modelId,
                  quality,
                  width,
                  height: 1,
                  referenceImageCount: getImageModelConfig(modelId).maxReferenceImages,
                }),
              ).toMatchObject(charges({ low, medium, high }[quality]));
            }
          }
        }
        min = max + 1;
      }
    }
  });

  it("uses the same per-second price inside and outside duration tables", () => {
    for (const [modelId, resolution, perSecond] of [
      ["grok-imagine-video-1.5", "480p", 95_000],
      ["grok-imagine-video-1.5", "720p", 166_250],
      ["grok-imagine-video-1.5", "1080p", 296_875],
      ["minimax-h3", "768p", 80_000],
      ["minimax-h3", "2k", 130_000],
      ["seedance-2.5", "480p", 120_100],
      ["seedance-2.5", "720p", 270_000],
      ["seedance-2.5", "1080p", 668_250],
      ["seedance-2.6", "720p", 252_720],
      ["seedance-2.6", "1080p", 622_080],
      ["seedance-2.6", "4k", 1_010_880],
      ["pixverse-v7", "480p", 36000],
      ["pixverse-v7", "720p", 71000],
      ["pixverse-v7", "1080p", 142000],
      ["pixverse-v7", "2k", 267000],
      ["seedance-2.6-flash", "480p", 49_920],
      ["seedance-2.6-flash", "720p", 101_520],
      ["seedance-2.6-flash", "1080p", 204_080],
      ["muse-video-2", "720p", 15_000],
      ["muse-video-2-fast", "720p", 80_000],
    ] as const) {
      for (let duration = 1; duration <= 31; duration++) {
        expect(quoteVideoMicroUsd({ modelId, resolution, duration })).toMatchObject(
          charges(duration * perSecond),
        );
      }
    }
  });

  it("charges video reference images per paid tier for Grok 1.5 and MiniMax H3", () => {
    for (let refs = 0; refs <= 9; refs++) {
      expect(
        quoteVideoMicroUsd({
          modelId: "grok-imagine-video-1.5",
          resolution: "480p",
          duration: 1,
          referenceImageCount: refs,
        }),
      ).toMatchObject(charges(95_000 + refs * 11_875));
      expect(
        quoteVideoMicroUsd({
          modelId: "minimax-h3",
          resolution: "768p",
          duration: 4,
          referenceImageCount: refs,
        }),
      ).toMatchObject(charges(320_000 + Math.max(0, refs - 5) * 40_000));
    }
  });
});

it("prices 45 seconds of PixVerse and uses the correct fallback tiers", () => {
  for (const [resolution, rate] of [
    ["480p", 36000],
    ["720p", 71000],
    ["1080p", 142000],
    ["2k", 267000],
    [undefined, 71000],
    ["768p", 71000],
    ["4k", 267000],
  ] as const) {
    expect(quoteVideoMicroUsd({ modelId: "pixverse-v7", duration: 45, resolution })).toMatchObject({
      supplierMicroUsd: 45 * rate,
      microUsd: 54 * rate,
    });
  }
});
