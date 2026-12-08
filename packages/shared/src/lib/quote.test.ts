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
    expect(quoteFixedOperationMicroUsd("background-remove").microUsd).toBe(18_000);
    expect(quoteFixedOperationMicroUsd("image-bria-delayer").microUsd).toBe(300_000);
    expect(quoteFixedOperationMicroUsd("image-edit").microUsd).toBe(80_000);
  });

  it("charges Layerize per layer with no cap", () => {
    expect(quoteLayerizeMicroUsd({ layerCount: 1 }).microUsd).toBe(33_750);
    expect(quoteLayerizeMicroUsd({}).microUsd).toBe(573_750);
    expect(quoteLayerizeMicroUsd({ mode: "quality" }).microUsd).toBe(1_147_500);
    expect(quoteLayerizeMicroUsd({ layerCount: 99 }).microUsd).toBe(573_750);
  });

  it("charges Expand per output megapixel", () => {
    expect(quoteExpandMicroUsd({ targetWidth: 1024, targetHeight: 1024 }).microUsd).toBe(30_000);
    expect(quoteExpandMicroUsd({ targetWidth: 2048, targetHeight: 2048 }).microUsd).toBe(75_000);
  });

  it("charges Upscale per output megapixel without a floor", () => {
    expect(
      quoteUpscaleMicroUsd({ inputWidth: 1000, inputHeight: 1000, factor: "x2" }).microUsd,
    ).toBe(4_000);
    expect(
      quoteUpscaleMicroUsd({ inputWidth: 1000, inputHeight: 1000, factor: "x4" }).microUsd,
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
      microUsd: 52_500,
      profileId: "image-basic",
      breakdown: { baseMicroUsd: 17_500, multiplier: 1, quantity: 3 },
    });
    expect(Number.isSafeInteger(quote.microUsd)).toBe(true);
  });
});
