import { describe, expect, it } from "vitest";
import { quoteImageCredits } from "../lib/quote-credits";
import { getImageModelConfig } from "./models";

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
    ).toBe(12);
    expect(
      quoteImageCredits({ modelId: "nano-banana-2", referenceImageCount: 15 }).finalCredits,
    ).toBe(12);
    expect(
      quoteImageCredits({ modelId: "nano-banana-pro", referenceImageCount: 14 }).finalCredits,
    ).toBe(20);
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
