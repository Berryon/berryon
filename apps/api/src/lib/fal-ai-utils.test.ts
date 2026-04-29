import { describe, expect, it } from "vitest";
import {
  FAL_MODEL_CONFIGS,
  FAL_VIDEO_EDIT_MAP,
  FAL_VIDEO_I2V_MAP,
  FAL_VIDEO_R2V_MAP,
  FAL_VIDEO_T2V_MAP,
  buildFalInput,
  buildFalVideoEditRequest,
  buildFalVideoRequest,
  calculateDimensions,
  getFalEditEndpoint,
  getFalEndpoint,
  resolveVideoToUrl,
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

  it("seedream-4.5: uses pixel-targeted dimensions (16:9 at 2K)", () => {
    const result = buildFalInput("seedream-4.5", "test prompt", "16:9", "2K", 3);
    const size = result.image_size as { width: number; height: number };
    const totalPixels = size.width * size.height;
    // fal.ai seedream-4.5 constraint: total pixels in [3,686,400, 16,777,216]
    expect(totalPixels).toBeGreaterThanOrEqual(3_686_400);
    expect(totalPixels).toBeLessThanOrEqual(16_777_216);
    // aspect ratio should be preserved (allow small rounding)
    expect(size.width / size.height).toBeCloseTo(16 / 9, 2);
    expect(result.num_images).toBe(3);
  });

  it("seedream-5-lite: uses pixel-targeted dimensions for 1:1 at 2K", () => {
    const result = buildFalInput("seedream-5-lite", "test prompt", "1:1", "2K", 2);
    const size = result.image_size as { width: number; height: number };
    const totalPixels = size.width * size.height;
    // fal.ai seedream-5-lite constraint: total pixels in [3,686,400, 9,437,184]
    expect(totalPixels).toBeGreaterThanOrEqual(3_686_400);
    expect(totalPixels).toBeLessThanOrEqual(9_437_184);
    expect(size.width).toBe(size.height);
    expect(result.num_images).toBe(2);
  });

  it("seedream-5-lite: 3K produces larger dimensions than 2K", () => {
    const r2k = buildFalInput("seedream-5-lite", "test prompt", "1:1", "2K", 1);
    const r3k = buildFalInput("seedream-5-lite", "test prompt", "1:1", "3K", 1);
    const s2k = r2k.image_size as { width: number; height: number };
    const s3k = r3k.image_size as { width: number; height: number };
    expect(s3k.width * s3k.height).toBeGreaterThan(s2k.width * s2k.height);
    // 3K should still be within upper bound
    expect(s3k.width * s3k.height).toBeLessThanOrEqual(9_437_184);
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

  it("seedream-5-lite: different ratios produce different dimensions within bounds", () => {
    const ratios = ["1:1", "3:2", "2:3", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"];
    for (const ratio of ratios) {
      const result = buildFalInput("seedream-5-lite", "test prompt", ratio, "2K", 1);
      const size = result.image_size as { width: number; height: number };
      const total = size.width * size.height;
      // Every supported ratio at 2K must satisfy fal.ai's total-pixel constraint
      expect(total, `${ratio} total pixels`).toBeGreaterThanOrEqual(3_686_400);
      expect(total, `${ratio} total pixels`).toBeLessThanOrEqual(9_437_184);
    }
  });

  it("seedream-4.5: all supported ratios at 2K satisfy fal constraint", () => {
    const ratios = ["1:1", "3:2", "2:3", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"];
    for (const ratio of ratios) {
      const result = buildFalInput("seedream-4.5", "test prompt", ratio, "2K", 1);
      const size = result.image_size as { width: number; height: number };
      const total = size.width * size.height;
      // fal.ai seedream-4.5 constraint: total pixels in [3,686,400, 16,777,216]
      expect(total, `${ratio} total pixels`).toBeGreaterThanOrEqual(3_686_400);
      expect(total, `${ratio} total pixels`).toBeLessThanOrEqual(16_777_216);
    }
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

describe("buildFalVideoRequest", () => {
  it("contains Happy Horse video endpoints for all supported modes", () => {
    expect(FAL_VIDEO_T2V_MAP["happy-horse"]).toBe("alibaba/happy-horse/text-to-video");
    expect(FAL_VIDEO_I2V_MAP["happy-horse"]).toBe("alibaba/happy-horse/image-to-video");
    expect(FAL_VIDEO_R2V_MAP["happy-horse"]).toBe("alibaba/happy-horse/reference-to-video");
    expect(FAL_VIDEO_EDIT_MAP["happy-horse"]).toBe("alibaba/happy-horse/video-edit");
  });

  it("uses referenceImages[0] for existing fal image-to-video models", () => {
    const result = buildFalVideoRequest({
      prompt: "make it move",
      model: "kling-v3-pro",
      aspectRatio: "16:9",
      duration: 5,
      referenceImageUrl: "https://example.com/start.png",
    });

    expect(result).toEqual({
      endpoint: "fal-ai/kling-video/v3/pro/image-to-video",
      mode: "image-to-video",
      input: {
        prompt: "make it move",
        duration: "5",
        aspect_ratio: "16:9",
        start_image_url: "https://example.com/start.png",
      },
    });
  });

  it("includes default Happy Horse resolution for text-to-video requests", () => {
    const result = buildFalVideoRequest({
      prompt: "cinematic motion",
      model: "happy-horse",
      aspectRatio: "16:9",
      duration: 5,
    });

    expect(result).toEqual({
      endpoint: "alibaba/happy-horse/text-to-video",
      mode: "text-to-video",
      input: {
        prompt: "cinematic motion",
        duration: 5,
        aspect_ratio: "16:9",
        resolution: "720p",
      },
    });
  });

  it("coerces Happy Horse string duration to a number at the provider boundary", () => {
    const result = buildFalVideoRequest({
      prompt: "cinematic motion",
      model: "happy-horse",
      aspectRatio: "9:16",
      duration: "3" as unknown as number,
      resolution: "720p",
    });

    expect(result.input.duration).toBe(3);
  });

  it("uses Happy Horse image-to-video with image_url for one reference", () => {
    const result = buildFalVideoRequest({
      prompt: "animate the still",
      model: "happy-horse",
      referenceImageUrls: ["https://example.com/ref-1.png"],
      resolution: "720p",
    });

    expect(result).toEqual({
      endpoint: "alibaba/happy-horse/image-to-video",
      mode: "image-to-video",
      input: {
        prompt: "animate the still",
        duration: 5,
        aspect_ratio: "16:9",
        resolution: "720p",
        image_url: "https://example.com/ref-1.png",
      },
    });
  });

  it("uses Happy Horse reference-to-video with image_urls for two references", () => {
    const result = buildFalVideoRequest({
      prompt: "combine references",
      model: "happy-horse",
      referenceImageUrls: ["https://example.com/ref-1.png", "https://example.com/ref-2.png"],
    });

    expect(result).toEqual({
      endpoint: "alibaba/happy-horse/reference-to-video",
      mode: "reference-to-video",
      input: {
        prompt: "combine references",
        duration: 5,
        aspect_ratio: "16:9",
        resolution: "720p",
        image_urls: ["https://example.com/ref-1.png", "https://example.com/ref-2.png"],
      },
    });
  });

  it("throws cleanly when Kling receives two references without an R2V endpoint", () => {
    expect(() =>
      buildFalVideoRequest({
        prompt: "combine references",
        model: "kling-v3-pro",
        referenceImageUrls: ["https://example.com/ref-1.png", "https://example.com/ref-2.png"],
      }),
    ).toThrow("Video model kling-v3-pro does not support reference-to-video on fal.ai");
  });
});

describe("buildFalVideoEditRequest", () => {
  it("builds Happy Horse edit input with default resolution", () => {
    expect(
      buildFalVideoEditRequest({
        prompt: "change the background",
        model: "happy-horse",
        videoUrl: "https://example.com/input.mp4",
        referenceImageUrls: ["https://example.com/ref.png"],
      }),
    ).toEqual({
      endpoint: "alibaba/happy-horse/video-edit",
      input: {
        prompt: "change the background",
        video_url: "https://example.com/input.mp4",
        resolution: "720p",
        reference_image_urls: ["https://example.com/ref.png"],
      },
    });
  });
});

describe("resolveVideoToUrl", () => {
  it("returns HTTP video URLs unchanged", async () => {
    await expect(resolveVideoToUrl("https://example.com/a.mp4")).resolves.toBe(
      "https://example.com/a.mp4",
    );
  });

  it("rejects data URLs without a comma separator", async () => {
    await expect(resolveVideoToUrl("data:video/mp4;base64AAAA")).rejects.toThrow(
      "Invalid video data URL",
    );
  });

  it("rejects data URLs with empty payloads", async () => {
    await expect(resolveVideoToUrl("data:video/mp4;base64,")).rejects.toThrow(
      "Invalid video data URL",
    );
  });

  it("rejects non-video data URL MIME types", async () => {
    await expect(resolveVideoToUrl("data:image/png;base64,AAAA")).rejects.toThrow(
      "Unsupported video MIME type",
    );
  });

  it("rejects invalid raw base64", async () => {
    await expect(resolveVideoToUrl("not base64!!!")).rejects.toThrow("Invalid video base64 data");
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
      expect(["resolution-string", "custom-dimensions", "gpt-image-enum", "custom-wh"]).toContain(
        config.sizeMode,
      );
    }
  });
});

describe("buildFalInput — gpt-image-1.5", () => {
  it("maps 1:1 → 1024x1024 and includes quality", () => {
    const input = buildFalInput("gpt-image-1.5", "a cat", "1:1", "1K", 2, undefined, "high");
    expect(input.image_size).toBe("1024x1024");
    expect(input.quality).toBe("high");
    expect(input.num_images).toBe(2);
    expect(input.output_format).toBe("png");
    expect(input.prompt).toBe("a cat");
    expect(input.image_urls).toBeUndefined();
  });

  it("maps 3:2 → 1536x1024", () => {
    const input = buildFalInput("gpt-image-1.5", "x", "3:2", "1K", 1, undefined, "medium");
    expect(input.image_size).toBe("1536x1024");
    expect(input.quality).toBe("medium");
  });

  it("maps 2:3 → 1024x1536", () => {
    const input = buildFalInput("gpt-image-1.5", "x", "2:3", "1K", 1, undefined, "low");
    expect(input.image_size).toBe("1024x1536");
  });

  it("falls back to 1024x1024 for unknown aspect ratios", () => {
    const input = buildFalInput("gpt-image-1.5", "x", "16:9", "1K", 1, undefined, "high");
    expect(input.image_size).toBe("1024x1024");
  });

  it("omits quality when not provided", () => {
    const input = buildFalInput("gpt-image-1.5", "x", "1:1", "1K", 1);
    expect(input.quality).toBeUndefined();
  });

  it("includes image_urls for edit mode", () => {
    const input = buildFalInput(
      "gpt-image-1.5",
      "x",
      "1:1",
      "1K",
      1,
      ["https://r2/image.png"],
      "high",
    );
    expect(input.image_urls).toEqual(["https://r2/image.png"]);
    expect(input.image_size).toBe("1024x1024");
  });

  it("does not leak quality to non-gpt-image models", () => {
    // Passing quality to a non-gpt model is a no-op — the adapter must not
    // forward it, because other fal models don't accept it.
    const input = buildFalInput("nano-banana-2", "x", "1:1", "1K", 1, undefined, "high");
    expect(input.quality).toBeUndefined();
  });
});

describe("buildFalInput — gpt-image-2", () => {
  it("emits image_size as {width,height} object and quality", () => {
    const input = buildFalInput(
      "gpt-image-2",
      "a cat",
      "1:1",
      "1K",
      2,
      undefined,
      "high",
      1536,
      1024,
    );
    expect(input.image_size).toEqual({ width: 1536, height: 1024 });
    expect(input.quality).toBe("high");
    expect(input.num_images).toBe(2);
    expect(input.prompt).toBe("a cat");
    expect(input.output_format).toBe("png");
  });

  it("falls back to 1024x1024 when width/height omitted (defensive)", () => {
    const input = buildFalInput("gpt-image-2", "a cat", "1:1", "1K", 1, undefined, "medium");
    expect(input.image_size).toEqual({ width: 1024, height: 1024 });
  });

  it("does not emit quality when omitted", () => {
    const input = buildFalInput(
      "gpt-image-2",
      "a cat",
      "1:1",
      "1K",
      1,
      undefined,
      undefined,
      1024,
      1024,
    );
    expect(input.quality).toBeUndefined();
  });

  it("image_urls appended when provided", () => {
    const input = buildFalInput(
      "gpt-image-2",
      "edit me",
      "1:1",
      "1K",
      1,
      ["https://example.com/a.png"],
      "medium",
      1024,
      1024,
    );
    expect(input.image_urls).toEqual(["https://example.com/a.png"]);
    expect(input.image_size).toEqual({ width: 1024, height: 1024 });
  });
});

describe("getFalEndpoint / getFalEditEndpoint — gpt-image-2", () => {
  it("text-to-image endpoint is openai/gpt-image-2", () => {
    expect(getFalEndpoint("gpt-image-2")).toBe("openai/gpt-image-2");
  });

  it("edit endpoint is openai/gpt-image-2/edit", () => {
    expect(getFalEditEndpoint("gpt-image-2")).toBe("openai/gpt-image-2/edit");
  });
});
