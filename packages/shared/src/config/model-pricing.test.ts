import { describe, expect, it } from "vitest";
import { quoteImageCredits, quoteVideoCredits } from "../lib/quote-credits";
import { getImageModelConfig } from "./models";
import { creditsFromPublicListUsd } from "./pricing-profiles";

describe("Nano Banana 2.1 fixed product quotes", () => {
  it("includes each reference input in the quote at every supported resolution", () => {
    for (const [imageSize, base] of [
      ["1K", 8],
      ["2K", 12],
      ["4K", 22],
    ] as const) {
      for (const referenceImageCount of [0, 1, 2, 14]) {
        expect(
          quoteImageCredits({
            modelId: "nano-banana-2.1",
            imageSize,
            referenceImageCount,
          }).finalCredits,
        ).toBe(base + referenceImageCount * 2);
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

  it("rejects malformed reference counts and preserves previous model prices", () => {
    for (const referenceImageCount of [-1, 0.5, 15, Number.NaN]) {
      expect(() =>
        quoteImageCredits({ modelId: "nano-banana-2.1", referenceImageCount }),
      ).toThrow();
    }
    expect(
      quoteImageCredits({ modelId: "nano-banana-2", referenceImageCount: 14 }).finalCredits,
    ).toBe(2);
    expect(
      quoteImageCredits({ modelId: "nano-banana-2", referenceImageCount: 15 }).finalCredits,
    ).toBe(2);
    expect(
      quoteImageCredits({ modelId: "nano-banana-pro", referenceImageCount: 14 }).finalCredits,
    ).toBe(3);
  });
});

describe("Supplier public-list repriced profiles (1 credit = $0.01 USD)", () => {
  it("converts public list USD to exact 1-cent integer credits", () => {
    expect(creditsFromPublicListUsd(0.015)).toBe(2);
    expect(creditsFromPublicListUsd(0.02)).toBe(2);
    expect(creditsFromPublicListUsd(0.025)).toBe(3);
    expect(creditsFromPublicListUsd(0.09)).toBe(9);
    expect(creditsFromPublicListUsd(0.001)).toBe(1);
  });

  it("prices Nano Banana 2, Nano Banana Pro, and GPT Image 1.5 at 1-cent list parity", () => {
    expect(quoteImageCredits({ modelId: "nano-banana-2", imageSize: "0.5K" }).finalCredits).toBe(2);
    expect(quoteImageCredits({ modelId: "nano-banana-2", imageSize: "1K" }).finalCredits).toBe(2);
    expect(quoteImageCredits({ modelId: "nano-banana-2", imageSize: "2K" }).finalCredits).toBe(2);
    expect(quoteImageCredits({ modelId: "nano-banana-2", imageSize: "3K" }).finalCredits).toBe(3);
    expect(quoteImageCredits({ modelId: "nano-banana-2", imageSize: "4K" }).finalCredits).toBe(3);

    expect(quoteImageCredits({ modelId: "nano-banana-pro", imageSize: "1K" }).finalCredits).toBe(3);
    expect(quoteImageCredits({ modelId: "nano-banana-pro", imageSize: "2K" }).finalCredits).toBe(3);
    expect(quoteImageCredits({ modelId: "nano-banana-pro", imageSize: "3K" }).finalCredits).toBe(4);
    expect(quoteImageCredits({ modelId: "nano-banana-pro", imageSize: "4K" }).finalCredits).toBe(4);

    expect(
      quoteImageCredits({ modelId: "gpt-image-1.5", quality: "low", aspectRatio: "1:1" })
        .finalCredits,
    ).toBe(2);
    expect(
      quoteImageCredits({ modelId: "gpt-image-1.5", quality: "medium", aspectRatio: "1:1" })
        .finalCredits,
    ).toBe(4);
    expect(
      quoteImageCredits({ modelId: "gpt-image-1.5", quality: "high", aspectRatio: "1:1" })
        .finalCredits,
    ).toBe(12);
  });

  it("prices repriced video models at exact APIMart public list rates", () => {
    expect(
      quoteVideoCredits({ modelId: "seedance-2.0", resolution: "480p", duration: 5 }).finalCredits,
    ).toBe(33);
    expect(
      quoteVideoCredits({ modelId: "seedance-2.0", resolution: "720p", duration: 5 }).finalCredits,
    ).toBe(71);
    expect(
      quoteVideoCredits({ modelId: "seedance-2.0", resolution: "1080p", duration: 5 }).finalCredits,
    ).toBe(160);
    // Out-of-matrix duration hits getResolutionDurationFallbackRate
    expect(
      quoteVideoCredits({ modelId: "seedance-2.0", resolution: "720p", duration: 3 }).finalCredits,
    ).toBe(45);

    expect(
      quoteVideoCredits({ modelId: "seedance-2.5", resolution: "480p", duration: 5 }).finalCredits,
    ).toBe(49);
    expect(
      quoteVideoCredits({ modelId: "seedance-2.5", resolution: "720p", duration: 5 }).finalCredits,
    ).toBe(108);
    expect(
      quoteVideoCredits({ modelId: "seedance-2.5", resolution: "1080p", duration: 5 }).finalCredits,
    ).toBe(268);
    expect(
      quoteVideoCredits({ modelId: "seedance-2.5", resolution: "1080p", duration: 30 })
        .finalCredits,
    ).toBe(1604);

    expect(quoteVideoCredits({ modelId: "kling-v3-pro", duration: 5 }).finalCredits).toBe(56);
    expect(
      quoteVideoCredits({ modelId: "veo-3.1-fast-generate-preview", duration: 4 }).finalCredits,
    ).toBe(40);
    expect(
      quoteVideoCredits({ modelId: "veo-3.1-generate-preview", duration: 4 }).finalCredits,
    ).toBe(80);
  });
});

describe("Ideogram 4.5 and FLUX.3 Image product contracts", () => {
  it("charges Ideogram by quality and output count, independent of size", () => {
    for (const imageSize of ["1K", "2K"] as const) {
      for (const [quality, credits] of [
        ["low", 4],
        ["medium", 8],
        ["high", 30],
      ] as const) {
        expect(
          quoteImageCredits({
            modelId: "ideogram-4.5",
            imageSize,
            aspectRatio: "auto",
            quality,
            numberOfImages: 2,
          }).finalCredits,
        ).toBe(credits * 2);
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
    expect(quoteImageCredits({ modelId: "flux-3-image", imageSize: "1K" }).finalCredits).toBe(8);
    expect(getImageModelConfig("flux-3-image")).toMatchObject({
      provider: "fal",
      maxImages: 1,
      supportsN: false,
      maxReferenceImages: 10,
      supportedSizes: ["1K"],
    });
  });

  it("charges FLUX.3 Klein by APIMart resolution without a reference surcharge", () => {
    expect(quoteImageCredits({ modelId: "flux-3-image-klein", imageSize: "1K" }).finalCredits).toBe(
      2,
    );
    expect(quoteImageCredits({ modelId: "flux-3-image-klein", imageSize: "2K" }).finalCredits).toBe(
      2,
    );
    expect(quoteImageCredits({ modelId: "flux-3-image-klein", imageSize: "4K" }).finalCredits).toBe(
      4,
    );
    expect(
      quoteImageCredits({
        modelId: "flux-3-image-klein",
        imageSize: "4K",
        referenceImageCount: 10,
      }).finalCredits,
    ).toBe(4);
    expect(getImageModelConfig("flux-3-image-klein")).toMatchObject({
      provider: "apimart",
      maxImages: 1,
      supportsN: false,
      maxReferenceImages: 10,
      supportedSizes: ["1K", "2K", "4K"],
    });
  });
});
