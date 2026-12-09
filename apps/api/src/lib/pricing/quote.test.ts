import {
  quoteExpandMicroUsd,
  quoteFixedOperationMicroUsd,
  quoteImageMicroUsd,
  quoteVideoEditMicroUsd,
  quoteVideoMicroUsd,
} from "@repo/shared";
import { describe, expect, it } from "vitest";

// All expected numbers below come from the shared usage-rate anchor:
// credits = ceil2(supplier USD cost × COST_USD_TO_CREDITS_RATE).
// See packages/shared/src/config/pricing-profiles.ts for source data.

describe("supplier list-price quotes", () => {
  it("prices MAGI-2 at $0.08 per second", () => {
    expect(
      quoteVideoMicroUsd({ modelId: "magi-2", duration: 5, resolution: "1080p" }).supplierMicroUsd,
    ).toBe(400_000);
    expect(quoteVideoMicroUsd({ modelId: "magi-2", duration: 30 }).supplierMicroUsd).toBe(
      2_400_000,
    );
    expect(quoteVideoMicroUsd({ modelId: "magi-2" }).supplierMicroUsd).toBe(400_000);
  });

  it("nano-banana-2 @ 1K is charged its list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "nano-banana-2",
        imageSize: "1K",
        numberOfImages: 1,
      }).supplierMicroUsd,
    ).toBe(15_000);
  });

  it("nano-banana-2 @ 2K × 2 is charged its list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "nano-banana-2",
        imageSize: "2K",
        numberOfImages: 2,
      }).supplierMicroUsd,
    ).toBe(35_000);
  });

  it("nano-banana-2 @ 4K is charged its list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "nano-banana-2",
        imageSize: "4K",
        numberOfImages: 1,
      }).supplierMicroUsd,
    ).toBe(22_500);
  });

  it("nano-banana-pro @ 1K is charged its list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "nano-banana-pro",
        imageSize: "1K",
        numberOfImages: 1,
      }).supplierMicroUsd,
    ).toBe(25_000);
  });

  it("nano-banana-pro @ 4K × 2 is charged its list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "nano-banana-pro",
        imageSize: "4K",
        numberOfImages: 2,
      }).supplierMicroUsd,
    ).toBe(75_000);
  });

  it("seedream-4.5 (flat) is charged its list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "seedream-4.5",
        imageSize: "1K",
        numberOfImages: 1,
      }).supplierMicroUsd,
    ).toBe(35_000);
    expect(
      quoteImageMicroUsd({
        modelId: "seedream-4.5",
        imageSize: "2K",
        numberOfImages: 4,
      }).supplierMicroUsd,
    ).toBe(140_000); // 6 × 4
  });

  it("seedream-5-lite (flat) is charged its list price", () => {
    expect(
      quoteImageMicroUsd({ modelId: "seedream-5-lite", imageSize: "2K" }).supplierMicroUsd,
    ).toBe(35_000);
  });

  it("flux-2-pro (flat) is charged its list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "flux-2-pro",
        imageSize: "1K",
        numberOfImages: 1,
      }).supplierMicroUsd,
    ).toBe(35_000);
    expect(
      quoteImageMicroUsd({
        modelId: "flux-2-pro",
        imageSize: "2K",
        numberOfImages: 1,
      }).supplierMicroUsd,
    ).toBe(35_000);
  });

  it("veo-3.1-fast is charged per second at the list rate", () => {
    expect(
      quoteVideoMicroUsd({
        modelId: "veo-3.1-fast-generate-preview",
        duration: 5,
      }).supplierMicroUsd,
    ).toBe(500_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "veo-3.1-fast-generate-preview",
        duration: 8,
      }).supplierMicroUsd,
    ).toBe(800_000);
  });

  it("veo-3.1 full is charged per second at the list rate", () => {
    expect(
      quoteVideoMicroUsd({
        modelId: "veo-3.1-generate-preview",
        duration: 5,
      }).supplierMicroUsd,
    ).toBe(1_000_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "veo-3.1-generate-preview",
        duration: 8,
      }).supplierMicroUsd,
    ).toBe(1_600_000);
  });

  it("kling-v3-pro is charged per second at the list rate", () => {
    expect(
      quoteVideoMicroUsd({
        modelId: "kling-v3-pro",
        duration: 5,
      }).supplierMicroUsd,
    ).toBe(560_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "kling-v3-pro",
        duration: 10,
      }).supplierMicroUsd,
    ).toBe(1_120_000);
  });

  it("kling-v3-pro ignores resolution", () => {
    expect(
      quoteVideoMicroUsd({
        modelId: "kling-v3-pro",
        duration: 5,
        resolution: "720p",
      }).supplierMicroUsd,
    ).toBe(560_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "kling-v3-pro",
        duration: 5,
        resolution: "1080p",
      }).supplierMicroUsd,
    ).toBe(560_000);
  });

  it("happy-horse video generation prices by duration and resolution", () => {
    expect(
      quoteVideoMicroUsd({
        modelId: "happy-horse",
        duration: 5,
        resolution: "720p",
      }).supplierMicroUsd,
    ).toBe(700_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "happy-horse",
        duration: 5,
        resolution: "1080p",
      }).supplierMicroUsd,
    ).toBe(1_400_000);
    expect(quoteVideoMicroUsd({ modelId: "happy-horse", duration: 5 }).supplierMicroUsd).toBe(
      700_000,
    );
  });

  it("happy-horse video generation prices duration boundaries by resolution", () => {
    expect(
      quoteVideoMicroUsd({
        modelId: "happy-horse",
        duration: 3,
        resolution: "720p",
      }).supplierMicroUsd,
    ).toBe(420_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "happy-horse",
        duration: 15,
        resolution: "720p",
      }).supplierMicroUsd,
    ).toBe(2_100_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "happy-horse",
        duration: 3,
        resolution: "1080p",
      }).supplierMicroUsd,
    ).toBe(840_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "happy-horse",
        duration: 15,
        resolution: "1080p",
      }).supplierMicroUsd,
    ).toBe(4_200_000);
  });

  it("prices MiniMax H3 and Grok Imagine Video 1.5 from APIMart Gold second costs", () => {
    expect(
      quoteVideoMicroUsd({ modelId: "minimax-h3", duration: 4, resolution: "768p" })
        .supplierMicroUsd,
    ).toBe(228_480);
    expect(
      quoteVideoMicroUsd({ modelId: "minimax-h3", duration: 5, resolution: "768p" })
        .supplierMicroUsd,
    ).toBe(285_600);
    expect(
      quoteVideoMicroUsd({ modelId: "minimax-h3", duration: 8, resolution: "768p" })
        .supplierMicroUsd,
    ).toBe(456_960);
    expect(
      quoteVideoMicroUsd({ modelId: "minimax-h3", duration: 15, resolution: "768p" })
        .supplierMicroUsd,
    ).toBe(856_800);
    expect(
      quoteVideoMicroUsd({ modelId: "minimax-h3", duration: 4, resolution: "2k" }).supplierMicroUsd,
    ).toBe(365_760);
    expect(quoteVideoMicroUsd({ modelId: "minimax-h3", duration: 4 }).supplierMicroUsd).toBe(
      365_760,
    );
    expect(
      quoteVideoMicroUsd({ modelId: "minimax-h3", duration: 5, resolution: "2k" }).supplierMicroUsd,
    ).toBe(457_200);
    expect(
      quoteVideoMicroUsd({ modelId: "minimax-h3", duration: 15, resolution: "2k" })
        .supplierMicroUsd,
    ).toBe(1_371_600);

    expect(
      quoteVideoMicroUsd({
        modelId: "grok-imagine-video-1.5",
        duration: 1,
        resolution: "480p",
      }).supplierMicroUsd,
    ).toBe(64_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "grok-imagine-video-1.5",
        duration: 8,
        resolution: "480p",
      }).supplierMicroUsd,
    ).toBe(512_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "grok-imagine-video-1.5",
        duration: 5,
        resolution: "720p",
      }).supplierMicroUsd,
    ).toBe(560_000);
    expect(
      quoteVideoMicroUsd({ modelId: "grok-imagine-video-1.5", duration: 5 }).supplierMicroUsd,
    ).toBe(560_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "grok-imagine-video-1.5",
        duration: 8,
        resolution: "720p",
      }).supplierMicroUsd,
    ).toBe(896_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "grok-imagine-video-1.5",
        duration: 15,
        resolution: "1080p",
      }).supplierMicroUsd,
    ).toBe(3_000_000);
  });

  it("happy-horse video edit prices by duration and resolution", () => {
    expect(quoteVideoEditMicroUsd({ duration: 5, resolution: "720p" }).supplierMicroUsd).toBe(
      1_400_000,
    );
    expect(quoteVideoEditMicroUsd({ duration: 5, resolution: "1080p" }).supplierMicroUsd).toBe(
      2_800_000,
    );
  });

  it("happy-horse video edit defaults to 720p pricing", () => {
    expect(quoteVideoEditMicroUsd({ duration: 3 }).supplierMicroUsd).toBe(840_000);
  });
  it("happy-horse video edit falls back to per-second pricing beyond matrix durations", () => {
    expect(quoteVideoEditMicroUsd({ duration: 60, resolution: "720p" }).supplierMicroUsd).toBe(
      16_800_000,
    );
    expect(quoteVideoEditMicroUsd({ duration: 60, resolution: "1080p" }).supplierMicroUsd).toBe(
      33_600_000,
    );
  });

  it("fixed operations: image-edit $0.08, image-expand 1MP $0.03, image-upscale $0.001/MP, background-remove $0.018", () => {
    expect(quoteFixedOperationMicroUsd("image-edit").supplierMicroUsd).toBe(80_000);
    expect(quoteFixedOperationMicroUsd("image-expand").supplierMicroUsd).toBe(30_000);
    expect(quoteFixedOperationMicroUsd("image-upscale").supplierMicroUsd).toBe(1_000);
    expect(quoteFixedOperationMicroUsd("background-remove").supplierMicroUsd).toBe(18_000);
  });

  it("image expand follows Flux 2 Pro Outpaint output megapixel pricing", () => {
    expect(quoteExpandMicroUsd({ targetWidth: 512, targetHeight: 512 }).supplierMicroUsd).toBe(
      30_000,
    );
    expect(quoteExpandMicroUsd({ targetWidth: 1024, targetHeight: 1024 }).supplierMicroUsd).toBe(
      30_000,
    );
    expect(quoteExpandMicroUsd({ targetWidth: 1365, targetHeight: 768 }).supplierMicroUsd).toBe(
      30_000,
    );
    expect(quoteExpandMicroUsd({ targetWidth: 1920, targetHeight: 1080 }).supplierMicroUsd).toBe(
      45_000,
    );
    expect(quoteExpandMicroUsd({ targetWidth: 2048, targetHeight: 2048 }).supplierMicroUsd).toBe(
      75_000,
    );
  });
});

describe("quoteImageMicroUsd — gpt-image-1.5 matrix", () => {
  it("low @ 1:1 is charged its list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-1.5",
        quality: "low",
        aspectRatio: "1:1",
      }).supplierMicroUsd,
    ).toBe(19_900);
  });

  it("medium @ 1:1 is charged its list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-1.5",
        quality: "medium",
        aspectRatio: "1:1",
      }).supplierMicroUsd,
    ).toBe(34_900);
  });

  it("medium @ 3:2 is charged its list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-1.5",
        quality: "medium",
        aspectRatio: "3:2",
      }).supplierMicroUsd,
    ).toBe(50_000);
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-1.5",
        quality: "medium",
        aspectRatio: "2:3",
      }).supplierMicroUsd,
    ).toBe(50_000);
  });

  it("high @ 1:1 is charged its list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-1.5",
        quality: "high",
        aspectRatio: "1:1",
      }).supplierMicroUsd,
    ).toBe(119_900);
  });

  it("high @ 3:2 is charged its list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-1.5",
        quality: "high",
        aspectRatio: "3:2",
      }).supplierMicroUsd,
    ).toBe(199_000);
  });

  it("high @ 3:2 × 3 is charged its list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-1.5",
        quality: "high",
        aspectRatio: "3:2",
        numberOfImages: 3,
      }).supplierMicroUsd,
    ).toBe(597_000);
  });

  it("missing quality defaults to medium", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-1.5",
        aspectRatio: "1:1",
      }).supplierMicroUsd,
    ).toBe(34_900);
  });

  it("missing aspectRatio defaults to 1:1", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-1.5",
        quality: "high",
      }).supplierMicroUsd,
    ).toBe(119_900);
  });

  it("an undefined matrix cell falls back to the 1:1 price for that quality", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-1.5",
        quality: "high",
        aspectRatio: "21:9",
      }).supplierMicroUsd,
    ).toBe(119_900);
  });

  it("non-matrix model ignores quality and aspectRatio args", () => {
    const a = quoteImageMicroUsd({
      modelId: "nano-banana-2",
      imageSize: "1K",
      numberOfImages: 1,
      quality: "high",
      aspectRatio: "16:9",
    }).supplierMicroUsd;
    const b = quoteImageMicroUsd({
      modelId: "nano-banana-2",
      imageSize: "1K",
      numberOfImages: 1,
    }).supplierMicroUsd;
    expect(a).toBe(b);
  });
});

describe("quoteImageMicroUsd — gpt-image-2 (size × quality matrix)", () => {
  it("1024×768 low is charged the fal list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        quality: "low",
        width: 1024,
        height: 768,
      }).supplierMicroUsd,
    ).toBe(10_000);
  });

  it("1024×768 high is charged the fal list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1024,
        height: 768,
      }).supplierMicroUsd,
    ).toBe(150_000);
  });

  it("1024×1024 medium is charged the fal list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        quality: "medium",
        width: 1024,
        height: 1024,
      }).supplierMicroUsd,
    ).toBe(60_000);
  });

  it("1024×1024 high is charged the fal list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1024,
        height: 1024,
      }).supplierMicroUsd,
    ).toBe(220_000);
  });

  it("1536×1024 high (rounds up to 1024×1536 bucket, 1.57M px)", () => {
    // 1536×1024 = 1,572,864 px, falls in 1,572,864 bucket
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1536,
        height: 1024,
      }).supplierMicroUsd,
    ).toBe(170_000);
  });

  it("1920×1080 high is charged the fal list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1920,
        height: 1080,
      }).supplierMicroUsd,
    ).toBe(160_000);
  });

  it("2560×1440 high is charged the fal list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        quality: "high",
        width: 2560,
        height: 1440,
      }).supplierMicroUsd,
    ).toBe(230_000);
  });

  it("3840×2160 high is charged the fal list price", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        quality: "high",
        width: 3840,
        height: 2160,
      }).supplierMicroUsd,
    ).toBe(410_000);
  });

  it("numberOfImages multiplies: 1024×1024 high × 2", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1024,
        height: 1024,
        numberOfImages: 2,
      }).supplierMicroUsd,
    ).toBe(440_000);
  });

  it("custom dims round UP to nearest fal bucket: 1200×900 (1.08M) → 1024×1536 bucket", () => {
    // 1200×900 = 1,080,000 px > 1,048,576 (1024²) → next bucket: 1,572,864 (1024×1536)
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        quality: "high",
        width: 1200,
        height: 900,
      }).supplierMicroUsd,
    ).toBe(170_000);
  });

  it("custom dims exceeding largest bucket use largest bucket", () => {
    // Over 8.29M would fail route validation, but quote should not throw.
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        quality: "high",
        width: 4096,
        height: 4096,
      }).supplierMicroUsd,
    ).toBe(410_000);
  });

  it("missing width/height defaults to 1024×1024", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        quality: "high",
      }).supplierMicroUsd,
    ).toBe(220_000);
  });

  it("missing quality defaults to medium", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        width: 1024,
        height: 1024,
      }).supplierMicroUsd,
    ).toBe(60_000);
  });
});
