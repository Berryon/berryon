import { quoteFixedOperationCredits, quoteImageCredits, quoteVideoCredits } from "@repo/shared";
import { describe, expect, it } from "vitest";

describe("quote credits", () => {
  it("nano-banana-2 @ 1K = 8 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "nano-banana-2",
        imageSize: "1K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(8);
  });

  it("nano-banana-2 @ 2K × 2 = 20 credits (10 × 2)", () => {
    expect(
      quoteImageCredits({
        modelId: "nano-banana-2",
        imageSize: "2K",
        numberOfImages: 2,
      }).finalCredits,
    ).toBe(20);
  });

  it("nano-banana-2 @ 4K = 14 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "nano-banana-2",
        imageSize: "4K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(14);
  });

  it("nano-banana-pro @ 1K = 12 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "nano-banana-pro",
        imageSize: "1K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(12);
  });

  it("nano-banana-pro @ 4K × 2 = 48 credits (24 × 2)", () => {
    expect(
      quoteImageCredits({
        modelId: "nano-banana-pro",
        imageSize: "4K",
        numberOfImages: 2,
      }).finalCredits,
    ).toBe(48);
  });

  it("seedream-4.5 (flat) = 4 credits regardless of size/count", () => {
    expect(
      quoteImageCredits({
        modelId: "seedream-4.5",
        imageSize: "1K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(4);
    expect(
      quoteImageCredits({
        modelId: "seedream-4.5",
        imageSize: "2K",
        numberOfImages: 4,
      }).finalCredits,
    ).toBe(16); // 4 × 4
  });

  it("seedream-5-lite (flat) = 4 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "seedream-5-lite",
        imageSize: "2K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(4);
  });

  it("flux-2-pro (flat) = 4 credits regardless of size", () => {
    expect(
      quoteImageCredits({
        modelId: "flux-2-pro",
        imageSize: "1K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(4);
    expect(
      quoteImageCredits({
        modelId: "flux-2-pro",
        imageSize: "2K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(4);
  });

  it("veo-3.1-fast: 5s=40, 8s=62", () => {
    expect(
      quoteVideoCredits({
        modelId: "veo-3.1-fast-generate-preview",
        duration: 5,
      }).finalCredits,
    ).toBe(40);
    expect(
      quoteVideoCredits({
        modelId: "veo-3.1-fast-generate-preview",
        duration: 8,
      }).finalCredits,
    ).toBe(62);
  });

  it("veo-3.1 full: 5s=78, 8s=124", () => {
    expect(
      quoteVideoCredits({
        modelId: "veo-3.1-generate-preview",
        duration: 5,
      }).finalCredits,
    ).toBe(78);
    expect(
      quoteVideoCredits({
        modelId: "veo-3.1-generate-preview",
        duration: 8,
      }).finalCredits,
    ).toBe(124);
  });

  it("kling-v3-pro: 5s=44, 10s=88", () => {
    expect(
      quoteVideoCredits({
        modelId: "kling-v3-pro",
        duration: 5,
      }).finalCredits,
    ).toBe(44);
    expect(
      quoteVideoCredits({
        modelId: "kling-v3-pro",
        duration: 10,
      }).finalCredits,
    ).toBe(88);
  });

  it("seedance: 5s=22", () => {
    expect(
      quoteVideoCredits({
        modelId: "seedance-v1.5-pro",
        duration: 5,
      }).finalCredits,
    ).toBe(22);
  });

  it("fixed operations: image-edit=8, image-upscale=5, background-remove=2", () => {
    expect(quoteFixedOperationCredits("image-edit").finalCredits).toBe(8);
    expect(quoteFixedOperationCredits("image-upscale").finalCredits).toBe(5);
    expect(quoteFixedOperationCredits("background-remove").finalCredits).toBe(2);
  });
});

describe("quoteImageCredits — gpt-image-1.5 matrix", () => {
  it("low @ 1:1 = 2 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "low",
        aspectRatio: "1:1",
      }).finalCredits,
    ).toBe(2);
  });

  it("medium @ 1:1 = 4 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "medium",
        aspectRatio: "1:1",
      }).finalCredits,
    ).toBe(4);
  });

  it("medium @ 3:2 = 4 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "medium",
        aspectRatio: "3:2",
      }).finalCredits,
    ).toBe(4);
  });

  it("high @ 1:1 = 12 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "high",
        aspectRatio: "1:1",
      }).finalCredits,
    ).toBe(12);
  });

  it("high @ 3:2 = 16 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "high",
        aspectRatio: "3:2",
      }).finalCredits,
    ).toBe(16);
  });

  it("high @ 3:2 × 3 = 48 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "high",
        aspectRatio: "3:2",
        numberOfImages: 3,
      }).finalCredits,
    ).toBe(48);
  });

  it("missing quality defaults to medium", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        aspectRatio: "1:1",
      }).finalCredits,
    ).toBe(4);
  });

  it("missing aspectRatio defaults to 1:1", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "high",
      }).finalCredits,
    ).toBe(12);
  });

  it("undefined matrix cell falls back to roundingUnit (2)", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "high",
        aspectRatio: "21:9",
      }).finalCredits,
    ).toBe(2);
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

describe("quoteImageCredits — gpt-image-2 (size × quality matrix)", () => {
  it("1024×768 low = 2", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "low",
        width: 1024,
        height: 768,
      }).finalCredits,
    ).toBe(2);
  });

  it("1024×768 high = 12", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1024,
        height: 768,
      }).finalCredits,
    ).toBe(12);
  });

  it("1024×1024 medium = 6", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "medium",
        width: 1024,
        height: 1024,
      }).finalCredits,
    ).toBe(6);
  });

  it("1024×1024 high = 18", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1024,
        height: 1024,
      }).finalCredits,
    ).toBe(18);
  });

  it("1536×1024 high (rounds up to 1024×1536 bucket, 1.57M px) = 14", () => {
    // 1536×1024 = 1,572,864 px, falls in 1,572,864 bucket
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1536,
        height: 1024,
      }).finalCredits,
    ).toBe(14);
  });

  it("1920×1080 high = 14", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1920,
        height: 1080,
      }).finalCredits,
    ).toBe(14);
  });

  it("2560×1440 high = 18", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 2560,
        height: 1440,
      }).finalCredits,
    ).toBe(18);
  });

  it("3840×2160 high = 32", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 3840,
        height: 2160,
      }).finalCredits,
    ).toBe(32);
  });

  it("numberOfImages multiplies: 1024×1024 high × 2 = 36", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1024,
        height: 1024,
        numberOfImages: 2,
      }).finalCredits,
    ).toBe(36);
  });

  it("custom dims round UP to nearest fal bucket: 1200×900 (1.08M) → 1024×1024 bucket", () => {
    // 1200×900 = 1,080,000 px > 1,048,576 (1024²) → next bucket: 1,572,864 (1024×1536)
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1200,
        height: 900,
      }).finalCredits,
    ).toBe(14);
  });

  it("custom dims exceeding largest bucket use largest bucket", () => {
    // Over 8.29M would fail route validation, but quote should not throw.
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 4096,
        height: 4096,
      }).finalCredits,
    ).toBe(32);
  });

  it("missing width/height defaults to 1024×1024", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
      }).finalCredits,
    ).toBe(18);
  });

  it("missing quality defaults to medium", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        width: 1024,
        height: 1024,
      }).finalCredits,
    ).toBe(6);
  });
});
