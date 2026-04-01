import { quoteFixedOperationCredits, quoteImageCredits, quoteVideoCredits } from "@repo/shared";
import { describe, expect, it } from "vitest";

describe("quote credits", () => {
  it("quotes default image-basic pricing from the shared profile", () => {
    expect(
      quoteImageCredits({
        modelId: "nano-banana-2",
        imageSize: "1K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(50);
  });

  it("applies size multiplier and image count for image pricing", () => {
    expect(
      quoteImageCredits({
        modelId: "nano-banana-2",
        imageSize: "2K",
        numberOfImages: 2,
      }).finalCredits,
    ).toBe(150);
  });

  it("uses model overrides when present", () => {
    expect(
      quoteImageCredits({
        modelId: "seedream-4.5",
        imageSize: "1K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(80);
  });

  it("applies overrides as the model base price, not as a full final-price shortcut", () => {
    expect(
      quoteImageCredits({
        modelId: "seedream-4.5",
        imageSize: "2K",
        numberOfImages: 4,
      }).finalCredits,
    ).toBe(320);
  });

  it("quotes video credits with overrides and profile defaults", () => {
    expect(
      quoteVideoCredits({
        modelId: "veo-3.1-fast-generate-preview",
        duration: 6,
      }).finalCredits,
    ).toBe(300);

    expect(
      quoteVideoCredits({
        modelId: "veo-3.1-fast-generate-preview",
        duration: 8,
      }).finalCredits,
    ).toBe(400);

    expect(
      quoteVideoCredits({
        modelId: "veo-3.1-generate-preview",
        duration: 8,
      }).finalCredits,
    ).toBe(400);
  });

  it("flat-rate model (seedream-5-lite) ignores resolution multiplier", () => {
    // 1K: 5 credits (no multiplier)
    expect(
      quoteImageCredits({
        modelId: "seedream-5-lite",
        imageSize: "1K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(5);

    // 2K: still 5 credits — flat pricing, no size multiplier
    expect(
      quoteImageCredits({
        modelId: "seedream-5-lite",
        imageSize: "2K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(5);

    // 4 images at 1K: 5 × 4 = 20 credits
    expect(
      quoteImageCredits({
        modelId: "seedream-5-lite",
        imageSize: "1K",
        numberOfImages: 4,
      }).finalCredits,
    ).toBe(20);
  });

  it("flux-2-pro retains resolution multiplier from image-premium", () => {
    // 1K: 5 credits (override) × 1.0 multiplier = 5
    expect(
      quoteImageCredits({
        modelId: "flux-2-pro",
        imageSize: "1K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(5);

    // 2K: 5 credits × 1.5 multiplier = 7.5 → rounds to 10
    expect(
      quoteImageCredits({
        modelId: "flux-2-pro",
        imageSize: "2K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(10);
  });

  it("quotes fixed operation pricing centrally", () => {
    expect(quoteFixedOperationCredits("image-edit").finalCredits).toBe(60);
    expect(quoteFixedOperationCredits("image-upscale").finalCredits).toBe(30);
  });
});
