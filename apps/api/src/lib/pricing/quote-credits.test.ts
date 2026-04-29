import {
  quoteFixedOperationCredits,
  quoteImageCredits,
  quoteVideoCredits,
  quoteVideoEditCredits,
} from "@repo/shared";
import { describe, expect, it } from "vitest";

// All expected numbers below come from the cost-side anchor:
// 1 credit ≡ $0.01 fal cost, with credits = ceil2(cost × 100).
// See packages/shared/src/config/pricing-profiles.ts for source data.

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

  it("nano-banana-2 @ 2K × 2 = 24 credits (12 × 2)", () => {
    expect(
      quoteImageCredits({
        modelId: "nano-banana-2",
        imageSize: "2K",
        numberOfImages: 2,
      }).finalCredits,
    ).toBe(24);
  });

  it("nano-banana-2 @ 4K = 16 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "nano-banana-2",
        imageSize: "4K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(16);
  });

  it("nano-banana-pro @ 1K = 16 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "nano-banana-pro",
        imageSize: "1K",
        numberOfImages: 1,
      }).finalCredits,
    ).toBe(16);
  });

  it("nano-banana-pro @ 4K × 2 = 60 credits (30 × 2)", () => {
    expect(
      quoteImageCredits({
        modelId: "nano-banana-pro",
        imageSize: "4K",
        numberOfImages: 2,
      }).finalCredits,
    ).toBe(60);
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

  it("veo-3.1-fast: 5s=50, 8s=80", () => {
    expect(
      quoteVideoCredits({
        modelId: "veo-3.1-fast-generate-preview",
        duration: 5,
      }).finalCredits,
    ).toBe(50);
    expect(
      quoteVideoCredits({
        modelId: "veo-3.1-fast-generate-preview",
        duration: 8,
      }).finalCredits,
    ).toBe(80);
  });

  it("veo-3.1 full: 5s=100, 8s=160", () => {
    expect(
      quoteVideoCredits({
        modelId: "veo-3.1-generate-preview",
        duration: 5,
      }).finalCredits,
    ).toBe(100);
    expect(
      quoteVideoCredits({
        modelId: "veo-3.1-generate-preview",
        duration: 8,
      }).finalCredits,
    ).toBe(160);
  });

  it("kling-v3-pro: 5s=56, 10s=112", () => {
    expect(
      quoteVideoCredits({
        modelId: "kling-v3-pro",
        duration: 5,
      }).finalCredits,
    ).toBe(56);
    expect(
      quoteVideoCredits({
        modelId: "kling-v3-pro",
        duration: 10,
      }).finalCredits,
    ).toBe(112);
  });

  it("kling-v3-pro ignores resolution: 5s remains 56", () => {
    expect(
      quoteVideoCredits({
        modelId: "kling-v3-pro",
        duration: 5,
        resolution: "720p",
      }).finalCredits,
    ).toBe(56);
    expect(
      quoteVideoCredits({
        modelId: "kling-v3-pro",
        duration: 5,
        resolution: "1080p",
      }).finalCredits,
    ).toBe(56);
  });

  it("happy-horse video generation prices by duration and resolution", () => {
    expect(
      quoteVideoCredits({
        modelId: "happy-horse",
        duration: 5,
        resolution: "720p",
      }).finalCredits,
    ).toBe(70);
    expect(
      quoteVideoCredits({
        modelId: "happy-horse",
        duration: 5,
        resolution: "1080p",
      }).finalCredits,
    ).toBe(140);
    expect(quoteVideoCredits({ modelId: "happy-horse", duration: 5 }).finalCredits).toBe(70);
  });

  it("happy-horse video generation prices duration boundaries by resolution", () => {
    expect(
      quoteVideoCredits({
        modelId: "happy-horse",
        duration: 3,
        resolution: "720p",
      }).finalCredits,
    ).toBe(42);
    expect(
      quoteVideoCredits({
        modelId: "happy-horse",
        duration: 15,
        resolution: "720p",
      }).finalCredits,
    ).toBe(210);
    expect(
      quoteVideoCredits({
        modelId: "happy-horse",
        duration: 3,
        resolution: "1080p",
      }).finalCredits,
    ).toBe(84);
    expect(
      quoteVideoCredits({
        modelId: "happy-horse",
        duration: 15,
        resolution: "1080p",
      }).finalCredits,
    ).toBe(420);
  });

  it("happy-horse video edit prices by duration and resolution", () => {
    expect(quoteVideoEditCredits({ duration: 5, resolution: "720p" }).finalCredits).toBe(140);
    expect(quoteVideoEditCredits({ duration: 5, resolution: "1080p" }).finalCredits).toBe(280);
  });

  it("happy-horse video edit defaults to 720p pricing", () => {
    expect(quoteVideoEditCredits({ duration: 3 }).finalCredits).toBe(84);
  });
  it("happy-horse video edit falls back to per-second pricing beyond matrix durations", () => {
    expect(quoteVideoEditCredits({ duration: 60, resolution: "720p" }).finalCredits).toBe(1680);
    expect(quoteVideoEditCredits({ duration: 60, resolution: "1080p" }).finalCredits).toBe(3360);
  });

  it("seedance: 5s=26", () => {
    expect(
      quoteVideoCredits({
        modelId: "seedance-v1.5-pro",
        duration: 5,
      }).finalCredits,
    ).toBe(26);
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

  it("medium @ 3:2 = 6 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "medium",
        aspectRatio: "3:2",
      }).finalCredits,
    ).toBe(6);
  });

  it("high @ 1:1 = 14 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "high",
        aspectRatio: "1:1",
      }).finalCredits,
    ).toBe(14);
  });

  it("high @ 3:2 = 20 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "high",
        aspectRatio: "3:2",
      }).finalCredits,
    ).toBe(20);
  });

  it("high @ 3:2 × 3 = 60 credits", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-1.5",
        quality: "high",
        aspectRatio: "3:2",
        numberOfImages: 3,
      }).finalCredits,
    ).toBe(60);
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
    ).toBe(14);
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

  it("1024×768 high = 16", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1024,
        height: 768,
      }).finalCredits,
    ).toBe(16);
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

  it("1024×1024 high = 22", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1024,
        height: 1024,
      }).finalCredits,
    ).toBe(22);
  });

  it("1536×1024 high (rounds up to 1024×1536 bucket, 1.57M px) = 18", () => {
    // 1536×1024 = 1,572,864 px, falls in 1,572,864 bucket
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1536,
        height: 1024,
      }).finalCredits,
    ).toBe(18);
  });

  it("1920×1080 high = 16", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1920,
        height: 1080,
      }).finalCredits,
    ).toBe(16);
  });

  it("2560×1440 high = 24", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 2560,
        height: 1440,
      }).finalCredits,
    ).toBe(24);
  });

  it("3840×2160 high = 42", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 3840,
        height: 2160,
      }).finalCredits,
    ).toBe(42);
  });

  it("numberOfImages multiplies: 1024×1024 high × 2 = 44", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1024,
        height: 1024,
        numberOfImages: 2,
      }).finalCredits,
    ).toBe(44);
  });

  it("custom dims round UP to nearest fal bucket: 1200×900 (1.08M) → 1024×1536 bucket", () => {
    // 1200×900 = 1,080,000 px > 1,048,576 (1024²) → next bucket: 1,572,864 (1024×1536)
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1200,
        height: 900,
      }).finalCredits,
    ).toBe(18);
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
    ).toBe(42);
  });

  it("missing width/height defaults to 1024×1024", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
      }).finalCredits,
    ).toBe(22);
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
