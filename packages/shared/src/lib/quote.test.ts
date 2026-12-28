import { describe, expect, it } from "vitest";
import {
  quoteExpandMicroUsd,
  quoteFixedOperationMicroUsd,
  quoteImageMicroUsd,
  quoteLayerizeMicroUsd,
  quoteNanoBanana3DecomposeMicroUsd,
  quoteNanoBanana3InpaintMicroUsd,
  quoteNanoBanana3UpscaleMicroUsd,
  quoteUpscaleMicroUsd,
} from "./quote";

describe("tool quotes", () => {
  it("charges fixed tools their list price", () => {
    expect(quoteFixedOperationMicroUsd("image-angle")).toMatchObject({
      supplierMicroUsd: 35_000,
      microUsd: 42_000,
    });
    expect(quoteFixedOperationMicroUsd("background-remove").supplierMicroUsd).toBe(18_000);
    expect(quoteFixedOperationMicroUsd("image-vectorize").supplierMicroUsd).toBe(10_000);
    expect(quoteFixedOperationMicroUsd("image-bria-delayer").supplierMicroUsd).toBe(300_000);
    expect(quoteFixedOperationMicroUsd("image-edit").supplierMicroUsd).toBe(80_000);
  });

  it("charges Layerize per layer with no cap", () => {
    expect(quoteLayerizeMicroUsd({ layerCount: 1 }).supplierMicroUsd).toBe(33_750);
    expect(quoteLayerizeMicroUsd({}).supplierMicroUsd).toBe(573_750);
    expect(quoteLayerizeMicroUsd({ mode: "quality" }).supplierMicroUsd).toBe(1_147_500);
    expect(quoteLayerizeMicroUsd({ layerCount: 99 }).supplierMicroUsd).toBe(573_750);
  });

  it("charges Expand per output megapixel", () => {
    expect(quoteExpandMicroUsd({ targetWidth: 1024, targetHeight: 1024 }).supplierMicroUsd).toBe(
      30_000,
    );
    expect(quoteExpandMicroUsd({ targetWidth: 2048, targetHeight: 2048 }).supplierMicroUsd).toBe(
      75_000,
    );
  });

  it("charges Upscale per output megapixel without a floor", () => {
    expect(
      quoteUpscaleMicroUsd({ inputWidth: 1000, inputHeight: 1000, factor: "x2" }).supplierMicroUsd,
    ).toBe(4_000);
    expect(
      quoteUpscaleMicroUsd({ inputWidth: 1000, inputHeight: 1000, factor: "x4" }).supplierMicroUsd,
    ).toBe(16_000);
  });

  it("charges Nano Banana 3 inpaint, decompose, and upscale via NB3 list pricing", () => {
    // 1024x1024 -> 1K ($0.0336) + 2 refs ($0.0034) = $0.037
    expect(
      quoteNanoBanana3InpaintMicroUsd({ inputWidth: 1024, inputHeight: 1024 }).supplierMicroUsd,
    ).toBe(37_000);
    // 1500x1500 -> 2K ($0.0504) + 4 refs (base + mask + 2 extra = $0.0068) = $0.0572
    expect(
      quoteNanoBanana3InpaintMicroUsd({
        inputWidth: 1500,
        inputHeight: 1500,
        extraReferenceCount: 2,
      }).supplierMicroUsd,
    ).toBe(57_200);
    // 13 extra refs -> 15 total input images
    expect(
      quoteNanoBanana3InpaintMicroUsd({
        inputWidth: 1024,
        inputHeight: 1024,
        extraReferenceCount: 13,
      }).supplierMicroUsd,
    ).toBe(59_100);

    // Standard NB3 generation keeps maxReferenceImages = 14
    expect(() =>
      quoteImageMicroUsd({
        modelId: "nano-banana-3",
        imageSize: "1K",
        referenceImageCount: 15,
      }),
    ).toThrow("referenceImageCount must be an integer between 0 and 14");

    // Decompose: default/quality is 2K ($0.0504 + $0.0036 reasoning/input = $0.054/layer), clamped 1..7
    expect(quoteNanoBanana3DecomposeMicroUsd({}).supplierMicroUsd).toBe(7 * 54_000);
    expect(quoteNanoBanana3DecomposeMicroUsd({ mode: "fast" }).supplierMicroUsd).toBe(7 * 37_200);
    expect(
      quoteNanoBanana3DecomposeMicroUsd({ layerCount: 3, mode: "quality" }).supplierMicroUsd,
    ).toBe(3 * 54_000);
    expect(
      quoteNanoBanana3DecomposeMicroUsd({ layerCount: 20, mode: "fast" }).supplierMicroUsd,
    ).toBe(7 * 37_200);

    // Upscale: 1 output at tier + 1 input ref
    expect(quoteNanoBanana3UpscaleMicroUsd({ targetResolution: "2K" }).supplierMicroUsd).toBe(
      52_100,
    );
    expect(quoteNanoBanana3UpscaleMicroUsd({ targetResolution: "4K" }).supplierMicroUsd).toBe(
      115_100,
    );
    expect(quoteNanoBanana3UpscaleMicroUsd({ targetResolution: "8K" }).supplierMicroUsd).toBe(
      341_900,
    );
  });
});

describe("quote shape", () => {
  it("returns integer micro-USD with the profile and breakdown", () => {
    const quote = quoteImageMicroUsd({
      modelId: "nano-banana-2",
      imageSize: "2K",
      numberOfImages: 3,
    });
    expect(quote).toEqual({
      microUsd: 63_000,
      supplierMicroUsd: 52_500,
      profileId: "image-basic",
      breakdown: { baseMicroUsd: 17_500, multiplier: 1, quantity: 3 },
    });
    expect(Number.isSafeInteger(quote.microUsd)).toBe(true);
  });

  it("charges the supplier list price plus the 20% usage margin", () => {
    expect(quoteFixedOperationMicroUsd("background-remove").microUsd).toBe(21_600);
    expect(quoteFixedOperationMicroUsd("image-vectorize").microUsd).toBe(12_000);
    expect(quoteExpandMicroUsd({ targetWidth: 1024, targetHeight: 1024 }).microUsd).toBe(36_000);
    expect(quoteImageMicroUsd({ modelId: "nano-banana-2", imageSize: "1K" }).microUsd).toBe(18_000);
  });

  it("applies the 3x all-in multiplier only for Nano Banana 3 editableSvg", () => {
    const nb3Editable = quoteImageMicroUsd({
      modelId: "nano-banana-3",
      imageSize: "1K",
      editableSvg: true,
    });
    expect(nb3Editable).toEqual({
      microUsd: 120_960,
      supplierMicroUsd: 100_800,
      profileId: "image-nano3",
      breakdown: { baseMicroUsd: 33_600, multiplier: 3, quantity: 1 },
    });

    const nb2Ignored = quoteImageMicroUsd({
      modelId: "nano-banana-2",
      imageSize: "1K",
      editableSvg: true,
    });
    expect(nb2Ignored.supplierMicroUsd).toBe(15_000);
  });
});
