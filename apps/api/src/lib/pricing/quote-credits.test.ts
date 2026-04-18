import { quoteFixedOperationCredits, quoteImageCredits, quoteVideoCredits } from "@repo/shared";
import { describe, expect, it } from "vitest";

describe("quote credits", () => {
  it("quotes default image-basic pricing from the shared profile", () => {
    // nano-banana-2 → image-basic baseCredits=10, sizeMultipliers[1K]=1
    expect(
      quoteImageCredits({
        modelId: "nano-banana-2",
        imageSize: "1K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(10);
  });

  it("applies size multiplier and image count for image pricing", () => {
    // 10 × 1.5 (2K) × 2 = 30
    expect(
      quoteImageCredits({
        modelId: "nano-banana-2",
        imageSize: "2K",
        numberOfImages: 2,
      }).finalCredits,
    ).toBe(30);
  });

  it("uses model overrides when present", () => {
    // seedream-4.5 override=5 × 1 (1K) × 1 = 5
    expect(
      quoteImageCredits({
        modelId: "seedream-4.5",
        imageSize: "1K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(5);
  });

  it("applies overrides as the model base price, not as a full final-price shortcut", () => {
    // seedream-4.5 override=5 × 1.5 (2K) × 4 = 30
    expect(
      quoteImageCredits({
        modelId: "seedream-4.5",
        imageSize: "2K",
        numberOfImages: 4,
      }).finalCredits,
    ).toBe(30);
  });

  it("quotes video credits with overrides and profile defaults", () => {
    // veo-3.1-fast → video-basic baseCredits=15, duration multiplier = duration
    expect(
      quoteVideoCredits({
        modelId: "veo-3.1-fast-generate-preview",
        duration: 6,
      }).finalCredits,
    ).toBe(90); // 15 × 6

    expect(
      quoteVideoCredits({
        modelId: "veo-3.1-fast-generate-preview",
        duration: 8,
      }).finalCredits,
    ).toBe(120); // 15 × 8

    // veo-3.1 override=25/s (per-second) × 8s = 200
    expect(
      quoteVideoCredits({
        modelId: "veo-3.1-generate-preview",
        duration: 8,
      }).finalCredits,
    ).toBe(200);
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
    // image-edit profile baseCredits=10, image-upscale baseCredits=5
    expect(quoteFixedOperationCredits("image-edit").finalCredits).toBe(10);
    expect(quoteFixedOperationCredits("image-upscale").finalCredits).toBe(5);
  });

  it("quotes background-remove as 2 credits", () => {
    const quote = quoteFixedOperationCredits("background-remove");
    expect(quote.finalCredits).toBe(2);
    expect(quote.breakdown.baseCredits).toBe(2);
    expect(quote.breakdown.roundingUnit).toBe(1);
  });
});

describe("quoteImageCredits — gpt-image-1.5 matrix", () => {
  it("low @ 1:1 → 5 credits per image", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "low",
        aspectRatio: "1:1",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(5);
  });

  it("low @ 3:2 → 5 credits per image", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "low",
        aspectRatio: "3:2",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(5);
  });

  it("medium @ 1:1 → 5 credits per image", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "medium",
        aspectRatio: "1:1",
      }).finalCredits,
    ).toBe(5);
  });

  it("medium @ 3:2 → 10 credits per image", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "medium",
        aspectRatio: "3:2",
      }).finalCredits,
    ).toBe(10);
  });

  it("medium @ 2:3 → 10 credits per image", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "medium",
        aspectRatio: "2:3",
      }).finalCredits,
    ).toBe(10);
  });

  it("high @ 1:1 → 20 credits per image", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "high",
        aspectRatio: "1:1",
      }).finalCredits,
    ).toBe(20);
  });

  it("high @ 3:2 → 25 credits per image", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "high",
        aspectRatio: "3:2",
      }).finalCredits,
    ).toBe(25);
  });

  it("multiplies by numberOfImages", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "high",
        aspectRatio: "3:2",
        numberOfImages: 3,
      }).finalCredits,
    ).toBe(75); // 25 × 3
  });

  it("missing quality defaults to medium", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        aspectRatio: "1:1",
      }).finalCredits,
    ).toBe(5);
  });

  it("missing aspectRatio defaults to 1:1", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "high",
      }).finalCredits,
    ).toBe(20);
  });

  it("falls back to 5 credits for an undefined matrix cell", () => {
    // Belt-and-suspenders: if somehow a non-supported aspect ratio reached
    // here (e.g., via retry of a stored task with out-of-date payload), the
    // matrix lookup must not bill 0. 5 is the minimum charge (roundingUnit).
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "high",
        aspectRatio: "21:9",
      }).finalCredits,
    ).toBe(5);
  });

  it("non-matrix model ignores quality and aspectRatio args", () => {
    const a = quoteImageCredits({
      modelId: "nano-banana-2",
      imageSize: "1K",
      numberOfImages: 1,
      quality: "high",
      aspectRatio: "16:9",
    }).finalCredits;
    const b = quoteImageCredits({
      modelId: "nano-banana-2",
      imageSize: "1K",
      numberOfImages: 1,
    }).finalCredits;
    expect(a).toBe(b);
  });
});
