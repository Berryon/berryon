import { describe, expect, it } from "vitest";
import {
  quoteExpandMicroUsd,
  quoteFixedOperationMicroUsd,
  quoteImageMicroUsd,
  quoteLayerizeMicroUsd,
  quoteUpscaleMicroUsd,
} from "./quote";

describe("tool quotes", () => {
  it("charges fixed tools their list price", () => {
    expect(quoteFixedOperationMicroUsd("background-remove").supplierMicroUsd).toBe(18_000);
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
    expect(quoteExpandMicroUsd({ targetWidth: 1024, targetHeight: 1024 }).microUsd).toBe(36_000);
    expect(quoteImageMicroUsd({ modelId: "nano-banana-2", imageSize: "1K" }).microUsd).toBe(18_000);
  });
});
