import { describe, expect, it } from "vitest";
import { quoteImageMicroUsd, quoteVideoEditMicroUsd, quoteVideoMicroUsd } from "../lib/quote";
import { getImageModelConfig } from "./models";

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
        ).toBe(base + referenceImageCount * 20_000);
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
    ).toBe(1_597_500);
    // Out-of-matrix duration uses the per-second fallback rate.
    expect(
      quoteVideoMicroUsd({ modelId: "seedance-2.0", resolution: "720p", duration: 3 })
        .supplierMicroUsd,
    ).toBe(426_000);
    expect(
      quoteVideoMicroUsd({ modelId: "seedance-2.5", resolution: "1080p", duration: 30 })
        .supplierMicroUsd,
    ).toBe(16_038_000);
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
    ).toBe(285_600);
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
        ["high", 220_000],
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
    ).toBe(7_200);
    expect(
      quoteImageMicroUsd({ modelId: "flux-3-image-klein", imageSize: "2K" }).supplierMicroUsd,
    ).toBe(11_200);
    expect(
      quoteImageMicroUsd({
        modelId: "flux-3-image-klein",
        imageSize: "4K",
        referenceImageCount: 10,
      }).supplierMicroUsd,
    ).toBe(28_800);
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
      58820 * duration,
    );
    expect(quoteVideoMicroUsd({ modelId, duration }).supplierMicroUsd).toBe(220590 * duration);
  }
});
