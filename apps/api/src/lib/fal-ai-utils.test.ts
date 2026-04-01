import { describe, expect, it } from "vitest";
import {
  FAL_MODEL_CONFIGS,
  buildFalInput,
  calculateDimensions,
  getFalEditEndpoint,
  getFalEndpoint,
} from "./fal-ai-utils";

describe("buildFalInput", () => {
  it("nano-banana-2: uses resolution-string mode with defaults", () => {
    const result = buildFalInput("nano-banana-2", "test prompt", "16:9", "1K", 2);
    expect(result).toEqual({
      prompt: "test prompt",
      resolution: "1K",
      aspect_ratio: "16:9",
      num_images: 2,
      output_format: "png",
    });
  });

  it("seedream-4.5: uses custom-dimensions with precise pixels", () => {
    const result = buildFalInput("seedream-4.5", "test prompt", "16:9", "2K", 3);
    expect(result).toEqual({
      prompt: "test prompt",
      image_size: { width: 2048, height: 1152 },
      num_images: 3,
    });
  });

  it("seedream-5-lite: uses custom-dimensions for 1:1", () => {
    const result = buildFalInput("seedream-5-lite", "test prompt", "1:1", "1K", 2);
    expect(result).toEqual({
      prompt: "test prompt",
      image_size: { width: 1024, height: 1024 },
      num_images: 2,
    });
  });

  it("flux-2-pro: uses custom-dimensions, no num_images", () => {
    const result = buildFalInput("flux-2-pro", "test prompt", "3:2", "2K", 1);
    expect(result).toEqual({
      prompt: "test prompt",
      image_size: { width: 2048, height: 1365 },
      output_format: "png",
    });
    expect(result).not.toHaveProperty("num_images");
  });

  it("4:5 and 3:4 produce different pixel values", () => {
    const result45 = buildFalInput("seedream-5-lite", "test prompt", "4:5", "2K", 1);
    const result34 = buildFalInput("seedream-5-lite", "test prompt", "3:4", "2K", 1);

    // Both should have precise dimensions, not the same enum string
    expect(result45.image_size).toEqual({ width: 1638, height: 2048 });
    expect(result34.image_size).toEqual({ width: 1536, height: 2048 });
    expect(result45.image_size).not.toEqual(result34.image_size);
  });

  it("includes image_urls when provided", () => {
    const urls = ["https://example.com/img1.png", "https://example.com/img2.png"];
    const result = buildFalInput("nano-banana-2", "test prompt", "1:1", "1K", 1, urls);
    expect(result.image_urls).toEqual(urls);
  });

  it("omits image_urls when empty array is provided", () => {
    const result = buildFalInput("nano-banana-2", "test prompt", "1:1", "1K", 1, []);
    expect(result).not.toHaveProperty("image_urls");
  });

  it("throws for unknown modelId", () => {
    expect(() => buildFalInput("unknown-model", "test prompt", "1:1", "1K", 1)).toThrow(
      "Unknown fal model: unknown-model",
    );
  });
});

describe("getFalEndpoint", () => {
  it("returns correct endpoint for each model", () => {
    expect(getFalEndpoint("nano-banana-2")).toBe("fal-ai/nano-banana-2");
    expect(getFalEndpoint("seedream-4.5")).toBe("fal-ai/bytedance/seedream/v4.5/text-to-image");
    expect(getFalEndpoint("seedream-5-lite")).toBe(
      "fal-ai/bytedance/seedream/v5/lite/text-to-image",
    );
    expect(getFalEndpoint("flux-2-pro")).toBe("fal-ai/flux-2-pro");
  });

  it("throws for unknown modelId", () => {
    expect(() => getFalEndpoint("unknown")).toThrow("Unknown fal model: unknown");
  });
});

describe("getFalEditEndpoint", () => {
  it("returns correct edit endpoint for each model", () => {
    expect(getFalEditEndpoint("nano-banana-2")).toBe("fal-ai/nano-banana-2/edit");
    expect(getFalEditEndpoint("seedream-4.5")).toBe("fal-ai/bytedance/seedream/v4.5/edit");
    expect(getFalEditEndpoint("seedream-5-lite")).toBe("fal-ai/bytedance/seedream/v5/lite/edit");
    expect(getFalEditEndpoint("flux-2-pro")).toBe("fal-ai/flux-2-pro/edit");
  });

  it("throws for unknown modelId", () => {
    expect(() => getFalEditEndpoint("unknown")).toThrow("Unknown fal model: unknown");
  });
});

describe("calculateDimensions", () => {
  it("returns correct dimensions for landscape 16:9 at 2K", () => {
    expect(calculateDimensions("16:9", "2K")).toEqual({ width: 2048, height: 1152 });
  });

  it("returns correct dimensions for portrait 9:16 at 1K", () => {
    expect(calculateDimensions("9:16", "1K")).toEqual({ width: 576, height: 1024 });
  });

  it("returns square dimensions for 1:1", () => {
    expect(calculateDimensions("1:1", "1K")).toEqual({ width: 1024, height: 1024 });
  });

  it("returns correct dimensions for 3:2 at 2K", () => {
    expect(calculateDimensions("3:2", "2K")).toEqual({ width: 2048, height: 1365 });
  });

  it("returns correct dimensions for 4:5 at 2K", () => {
    expect(calculateDimensions("4:5", "2K")).toEqual({ width: 1638, height: 2048 });
  });

  it("defaults to 1024 base size for unknown imageSize", () => {
    expect(calculateDimensions("1:1", "unknown")).toEqual({ width: 1024, height: 1024 });
  });

  it("returns square fallback for invalid aspect ratio", () => {
    expect(calculateDimensions("invalid", "1K")).toEqual({ width: 1024, height: 1024 });
  });

  it("supports 0.5K base size", () => {
    expect(calculateDimensions("1:1", "0.5K")).toEqual({ width: 512, height: 512 });
  });
});

describe("FAL_MODEL_CONFIGS", () => {
  it("contains all expected models", () => {
    expect(Object.keys(FAL_MODEL_CONFIGS)).toEqual(
      expect.arrayContaining(["nano-banana-2", "seedream-4.5", "seedream-5-lite", "flux-2-pro"]),
    );
  });

  it("every model has a valid sizeMode", () => {
    for (const [, config] of Object.entries(FAL_MODEL_CONFIGS)) {
      expect(["resolution-string", "custom-dimensions"]).toContain(config.sizeMode);
    }
  });
});
