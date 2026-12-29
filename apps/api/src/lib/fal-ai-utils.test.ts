import { buildFalOrdinaryImageSubmission } from "@repo/generation-core";
import { IMAGE_MODEL_REGISTRY, publicMediaAssets } from "@repo/shared";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { generateFalImages } from "./fal-ai";
import {
  buildFalInput,
  calculateDimensions,
  canFalExecuteImageModel,
  FAL_MODEL_CONFIGS,
  getFalEditEndpoint,
  getFalEndpoint,
} from "./fal-ai-utils";
import * as r2 from "./r2";

describe("buildFalInput", () => {
  it("nano-banana-2: uses resolution-string mode with defaults", () => {
    const result = buildFalInput("nano-banana-2", "test prompt", "16:9", "1K", 2);
    expect(result).toEqual({
      prompt: "test prompt",
      resolution: "1K",
      aspect_ratio: "16:9",
      num_images: 2,
      output_format: "png",
      limit_generations: true,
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
      expect(["resolution-string", "custom-dimensions", "custom-wh"]).toContain(config.sizeMode);
    }
  });
});

describe("FAL image capabilities", () => {
  it("keeps GPT Image 1.5 on APIMart", () => {
    expect(canFalExecuteImageModel("gpt-image-1.5")).toBe(false);
    expect(() => getFalEndpoint("gpt-image-1.5")).toThrow();
    expect(() => getFalEditEndpoint("gpt-image-1.5")).toThrow();
  });

  it.each([
    "seedream-4.5",
    "seedream-5-lite",
    "seedream-5-pro",
    "seedream-5.5",
    "kling-v4-image",
    "muse-image-2",
    "flux-3.1-image",
    "flux-3.1-image-fast",
    "flux-3-image-klein",
  ])("rejects silently truncated %s inputs", (model) => {
    const refs = Array.from({ length: 11 }, (_, i) => `https://example.com/${i}.png`);
    expect(() => buildFalInput(model, "x", "1:1", "2K", 1, refs)).toThrow(/at most 10/);
    expect(buildFalInput(model, "x", "1:1", "2K", 1, refs.slice(1)).image_urls).toEqual(
      refs.slice(1),
    );
  });

  it("does not leak quality to non-gpt-image models", () => {
    // Passing quality to a non-gpt model is a no-op — the adapter must not
    // forward it, because other fal models don't accept it.
    const input = buildFalInput("nano-banana-2", "draw", "1:1", "1K", 1, undefined, "high");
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

  it("emits image_size auto for gpt-image-2 auto size", () => {
    const input = buildFalInput("gpt-image-2", "a cat", "auto", "1K", 1, undefined, "medium");
    expect(input.image_size).toBe("auto");
    expect(input.quality).toBe("medium");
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

describe("new fal image models use the shared submission adapter", () => {
  it("routes both generation and reference editing", () => {
    expect(getFalEndpoint("nano-banana-2.1")).toBe("google/nano-banana-2.1");
    expect(getFalEditEndpoint("nano-banana-2.1")).toBe("google/nano-banana-2.1/edit");
    expect(getFalEndpoint("ideogram-4.5")).toBe("ideogram/v4.5");
    expect(getFalEditEndpoint("ideogram-4.5")).toBe("ideogram/v4.5/edit");
    expect(getFalEndpoint("flux-3-image")).toBe("blackforestlabs/flux-3/text-to-image");
    expect(getFalEditEndpoint("flux-3-image")).toBe("blackforestlabs/flux-3/edit-image");
  });

  it("shares Nano Banana 2.1 defaults and validation without forwarding generic quality", () => {
    const reference = "https://example.com/source.png";
    for (const references of [undefined, [reference]]) {
      expect(
        buildFalInput("nano-banana-2.1", "draw", "8:1", "4K", 1, references, "medium"),
      ).toEqual({
        prompt: "draw",
        resolution: "4K",
        aspect_ratio: "8:1",
        num_images: 1,
        output_format: "png",
        thinking_level: "medium",
        enable_web_search: false,
        limit_generations: true,
        ...(references ? { image_urls: references } : {}),
      });
    }
    expect(() => buildFalInput("nano-banana-2.1", "draw", "1:1", "1K", 2)).toThrow(
      "batch generation",
    );
    expect(() => buildFalInput("nano-banana-2.1", "no", "1:1", "1K", 1)).toThrow(
      "between 3 and 4000",
    );
  });

  it("keeps Ideogram edit dimensions automatic and rejects excess references", () => {
    const reference = "https://example.com/source.png";
    const input = buildFalInput("ideogram-4.5", "edit", "16:9", "2K", 1, [reference], "high");
    expect(input).toMatchObject({
      image_size: "auto",
      image_url: reference,
      edit_precision: "high",
      quality: "high",
    });
    expect(() =>
      buildFalInput("ideogram-4.5", "edit", "1:1", "1K", 1, Array(6).fill(reference), "high"),
    ).toThrow("at most 5");
  });

  it("routes GPT Image 2.6 generation and edits through the shared builder", () => {
    expect(getFalEndpoint("gpt-image-2.6-flare")).toBe("openai/gpt-image-2.6/flare/text-to-image");
    expect(getFalEditEndpoint("gpt-image-2.6-flare")).toBe("openai/gpt-image-2.6/flare/edit");
    expect(getFalEndpoint("gpt-image-2.6-sunburst")).toBe(
      "openai/gpt-image-2.6/sunburst/text-to-image",
    );
    expect(getFalEditEndpoint("gpt-image-2.6-sunburst")).toBe("openai/gpt-image-2.6/sunburst/edit");
    expect(
      buildFalInput("gpt-image-2.6-flare", "draw", "1:1", "1K", 2, undefined, "medium", 1024, 1280),
    ).toEqual({
      prompt: "draw",
      image_size: { width: 1024, height: 1280 },
      quality: "medium",
      num_images: 2,
      output_format: "png",
    });
    expect(
      buildFalInput(
        "gpt-image-2.6-sunburst",
        "edit",
        "1:1",
        "1K",
        1,
        ["https://example.com/source.png"],
        "low",
      ),
    ).toMatchObject({
      image_urls: ["https://example.com/source.png"],
      quality: "low",
      num_images: 1,
    });
    expect(() => buildFalInput("gpt-image-2.6-flare", "draw", "1:1", "1K", 11)).toThrow(
      "between 1 and 10",
    );
  });

  it("requires FLUX single-image 1K parameters", () => {
    expect(() => buildFalInput("flux-3-image", "draw", "1:1", "2K", 1)).toThrow("only 1K");
    expect(() => buildFalInput("flux-3-image", "draw", "1:1", "1K", 2)).toThrow("batch generation");
  });
});

const { subscribe, download, unpack, upload } = vi.hoisted(() => ({
  upload: vi.fn(),
  subscribe: vi.fn(),
  download: vi.fn(),
  unpack: vi.fn(),
}));
vi.mock("undici", async (load) => ({
  ...(await load<typeof import("undici")>()),
  fetch: download,
}));
vi.mock("./media-byok-context", () => ({
  getFalClient: () => ({ subscribe, storage: { upload } }),
}));
vi.mock("./unpack-generated-artwork", () => ({ unpackGeneratedArtwork: unpack }));
vi.mock("./fal-expand-image", () => ({ expandFalImage: vi.fn() }));

describe("fal image provider contracts", () => {
  const refs = ["https://example.org/first.png", "https://example.org/second.png"];
  const base = { prompt: "studio photo", numberOfImages: 1, imageSize: "2K", aspectRatio: "1:1" };

  it("accepts the registered sizes and ratios for text and reference requests only on exact models", () => {
    const unavailable = ["gpt-image-1.5", "midjourney-v7", "midjourney-v8.1", "midjourney-v8.2"];
    for (const config of Object.values(IMAGE_MODEL_REGISTRY)) {
      const model = config.id;
      expect(canFalExecuteImageModel(model), model).toBe(!unavailable.includes(model));
      if (unavailable.includes(model)) continue;
      for (const imageSize of config.supportedSizes)
        for (const aspectRatio of config.supportedAspectRatios) {
          for (const referenceImages of [undefined, refs]) {
            const { input, endpoint } = buildFalOrdinaryImageSubmission({
              ...base,
              model,
              imageSize,
              aspectRatio,
              referenceImages,
              quality: config.supportsQuality ? "medium" : undefined,
              ...(config.supportsCustomDimensions ? { width: 1024, height: 1536 } : {}),
              longImage: config.longImage
                ? { skill: "webpage", webpageRoles: referenceImages ? ["style", "subject"] : [] }
                : undefined,
            });
            expect(endpoint).toBe(
              referenceImages ? getFalEditEndpoint(model) : getFalEndpoint(model),
            );
            if (referenceImages) {
              if (config.longImage)
                expect(input).toMatchObject({
                  style_image_url: refs[0],
                  subject_image_url: refs[1],
                });
              else if (model === "ideogram-4.5")
                expect(input).toMatchObject({
                  image_url: refs[0],
                  reference_image_urls: refs.slice(1),
                });
              else expect(input.image_urls, model).toEqual(refs);
            } else expect(input).not.toHaveProperty("image_urls");
          }
        }
    }
  });

  it.each(["flare", "sunburst"])(
    "preserves GPT Image 2.5 %s custom size, quality and count",
    (variant) => {
      const model = `gpt-image-2.5-${variant}`;
      for (const referenceImages of [undefined, refs]) {
        const { input, endpoint } = buildFalOrdinaryImageSubmission({
          ...base,
          model,
          referenceImages,
          width: 1024,
          height: 1536,
          quality: "high",
          numberOfImages: 3,
          imageSize: "1K",
        });
        expect(endpoint).toBe(
          `openai/gpt-image-2.5/${variant}/${referenceImages ? "edit" : "text-to-image"}`,
        );
        expect(input).toMatchObject({
          image_size: { width: 1024, height: 1536 },
          quality: "high",
          num_images: 3,
          output_format: "png",
        });
      }
    },
  );

  it.each(["seedream-5-pro", "seedream-5.5"])(
    "keeps wide %s images in the requested pixel tier",
    (model) => {
      for (const imageSize of ["1K", "2K"]) {
        const input = buildFalInput(model, "studio photo", "21:9", imageSize, 1, refs);
        const { width, height } = input.image_size as { width: number; height: number };
        expect((width * height) / (imageSize === "1K" ? 1024 : 2048) ** 2).toBeCloseTo(1, 2);
        expect(width / height).toBeCloseTo(21 / 9, 2);
        expect(input.output_format).toBe("png");
      }
    },
  );

  it("uses Kling single outputs and FLUX Klein pixel dimensions", () => {
    expect(buildFalInput("kling-v4-image", "studio photo", "16:9", "4K", 3, refs)).toEqual({
      prompt: "studio photo",
      result_type: "single",
      num_images: 3,
      resolution: "4K",
      aspect_ratio: "16:9",
      image_urls: refs,
    });
    expect(buildFalInput("flux-3-image-klein", "studio photo", "16:9", "4K", 1, refs)).toEqual({
      prompt: "studio photo",
      output_format: "png",
      enable_prompt_expansion: false,
      image_size: { width: 4096, height: 2304 },
      image_urls: refs,
    });
    expect(
      buildFalInput("flux-3-image-klein", "studio photo", "auto", "2K", 1, refs),
    ).not.toHaveProperty("image_size");
  });

  it("preserves Nano Banana 3 background, resolution, references and negative prompts", () => {
    const { endpoint, input } = buildFalOrdinaryImageSubmission({
      ...base,
      model: "nano-banana-3",
      negativePrompt: "shadows",
      imageSize: "8K",
      referenceImages: refs,
      background: "transparent",
    });
    expect(endpoint).toBe("google/nano-banana-3/edit");
    expect(input).toMatchObject({
      prompt: "studio photo\n\nAvoid: shadows",
      background: "transparent",
      resolution: "8K",
      output_format: "png",
      image_urls: refs,
      num_images: 1,
    });
    expect(() =>
      buildFalOrdinaryImageSubmission({
        ...base,
        model: "nano-banana-3",
        numberOfImages: 2,
        imageSize: "8K",
      }),
    ).toThrow("one image");
  });

  it("accepts product references only in ecommerce and rejects ambiguous webpage roles", () => {
    const model = "kling-v4-long-image";
    const req = { ...base, model, referenceImages: refs };
    expect(
      buildFalOrdinaryImageSubmission({ ...req, longImage: { skill: "ecommerce", length: "long" } })
        .input,
    ).toEqual({
      prompt: base.prompt,
      skill: "ecommerce",
      length: "long",
      resolution: "2K",
      image_urls: refs,
    });
    expect(() =>
      buildFalOrdinaryImageSubmission({
        ...req,
        longImage: { skill: "webpage", webpageRoles: ["style", "style"] },
      }),
    ).toThrow("distinct");
    expect(() =>
      buildFalOrdinaryImageSubmission({
        ...base,
        model,
        longImage: { skill: "ecommerce", length: "short" },
      }),
    ).toThrow("product images");
  });

  it("downloads the singular Kling long-image result and preserves reversed webpage roles", async () => {
    const url = "https://example.org/page.jpg";
    subscribe.mockResolvedValueOnce({
      requestId: "page",
      data: { image: { url, width: 1024, height: 6000, content_type: "image/jpeg" } },
    });
    download.mockResolvedValueOnce(new Response("image bytes"));
    const result = await generateFalImages({
      model: "kling-v4-long-image",
      prompt: "website",
      imageSize: "1K",
      referenceImages: refs,
      longImage: { skill: "webpage", webpageRoles: ["subject", "style"] },
    });
    expect(subscribe).toHaveBeenCalledWith(
      "kling/v4/long-image",
      expect.objectContaining({
        input: {
          prompt: "website",
          resolution: "1K",
          skill: "webpage",
          subject_image_url: refs[0],
          style_image_url: refs[1],
        },
        timeout: 1200000,
      }),
    );
    expect(result).toMatchObject({
      providerRequestId: "page",
      images: [
        {
          width: 1024,
          height: 6000,
          mimeType: "image/jpeg",
          imageData: Buffer.from("image bytes"),
        },
      ],
    });
  });

  it("labels Muse WebP output correctly when fal omits its content type", async () => {
    const webp = await sharp({
      create: { width: 16, height: 16, channels: 3, background: "red" },
    })
      .webp()
      .toBuffer();
    subscribe.mockResolvedValueOnce({
      requestId: "muse",
      data: { images: [{ url: "https://example.org/out", width: 16, height: 16 }] },
    });
    download.mockResolvedValueOnce(new Response(new Uint8Array(webp)));
    const result = await generateFalImages({ model: "muse-image-2", prompt: "a red square" });
    expect(result.images[0]?.mimeType).toBe("image/webp");
  });

  it("uses catalog dimensions for Klein auto edits without reading the local bucket", async () => {
    const url = publicMediaAssets["/changelog/v0-24-0/midjourney-v7-600.webp"].url;
    const read = vi.spyOn(r2, "readR2Bytes").mockRejectedValue(new Error("Missing object"));
    try {
      subscribe.mockResolvedValueOnce({
        requestId: "public",
        data: { images: [{ url: refs[0] }] },
      });
      download.mockResolvedValueOnce(new Response("image bytes"));
      await generateFalImages({
        model: "flux-3-image-klein",
        prompt: "photoshoot",
        aspectRatio: "auto",
        imageSize: "2K",
        referenceImages: [url],
      });
      expect(read).not.toHaveBeenCalled();
      expect(subscribe).toHaveBeenLastCalledWith(
        "blackforestlabs/flux-3/klein/edit-image",
        expect.objectContaining({
          input: expect.objectContaining({
            image_size: { width: 2048, height: 2048 },
            image_urls: [url],
          }),
        }),
      );
    } finally {
      read.mockRestore();
    }
  });

  it("keeps Klein auto edits at 4K using the first local asset aspect ratio and a single storage read", async () => {
    const origin = "http://localhost:8080/media";
    vi.stubEnv("SELF_HOST_MODE", "true");
    vi.stubEnv("S3_PUBLIC_URL", origin);
    try {
      const bytes = await sharp({
        create: { width: 640, height: 360, channels: 3, background: "red" },
      })
        .png()
        .toBuffer();
      const read = vi.spyOn(r2, "readR2Bytes").mockResolvedValue(bytes);
      upload.mockResolvedValueOnce(refs[0]);
      subscribe.mockResolvedValueOnce({ requestId: "klein", data: { images: [{ url: refs[0] }] } });
      download.mockResolvedValueOnce(new Response("image bytes"));
      const result = await generateFalImages({
        model: "flux-3-image-klein",
        prompt: "photoshoot",
        aspectRatio: "auto",
        imageSize: "4K",
        referenceImages: [`${origin}/assets/first.png`, refs[1]],
      });
      expect(read).toHaveBeenCalledTimes(1);
      expect(upload).toHaveBeenCalledTimes(1);
      expect(subscribe).toHaveBeenCalledWith(
        "blackforestlabs/flux-3/klein/edit-image",
        expect.objectContaining({
          input: expect.objectContaining({
            image_size: { width: 4096, height: 2304 },
            image_urls: refs,
          }),
        }),
      );
      expect(result.images[0]).toMatchObject({ width: 4096, height: 2304 });
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    }
  });

  it("unpacks the actual SVG rather than the raster preview", async () => {
    const url = "https://example.org/artwork.svg";
    subscribe.mockResolvedValueOnce({
      requestId: "art",
      data: { svg: { url }, preview_image: { url: refs[0] } },
    });
    download.mockResolvedValueOnce(new Response("<svg/>"));
    unpack.mockResolvedValueOnce({ layers: [{ width: 512, height: 512 }] });
    const result = await generateFalImages({
      model: "nano-banana-3",
      prompt: "logo",
      imageSize: "2K",
      referenceImages: refs,
      editableSvg: true,
    });
    expect(subscribe).toHaveBeenCalledWith(
      "google/nano-banana-3/svg-layering",
      expect.objectContaining({
        input: { prompt: "logo", resolution: "2K", aspect_ratio: "1:1", image_urls: refs },
      }),
    );
    expect(download).toHaveBeenLastCalledWith(url, expect.anything());
    expect(unpack).toHaveBeenCalledWith("<svg/>");
    expect(result).toMatchObject({
      providerRequestId: "art",
      images: [{ width: 512, height: 512 }],
    });
  });
});

it("maps muse-image-2 text and edit routes", () => {
  expect(getFalEndpoint("muse-image-2")).toBe("meta/muse-image-2");
  expect(getFalEditEndpoint("muse-image-2")).toBe("meta/muse-image-2/edit");
  for (const imageSize of ["1K", "2K"]) {
    for (const references of [[], ["https://example.com/a.png"]]) {
      const input = buildFalInput("muse-image-2", "studio photo", "auto", imageSize, 1, references);
      expect(input).toEqual({
        prompt: "studio photo",
        output_format: "webp",
        ...(!references.length
          ? {
              image_size: {
                width: imageSize === "1K" ? 1024 : 2048,
                height: imageSize === "1K" ? 1024 : 2048,
              },
            }
          : {}),
        ...(references.length ? { image_urls: references } : {}),
      });
    }
  }
  expect(() => buildFalInput("muse-image-2", "studio photo", "auto", "3K", 1)).toThrow();
  expect(() => buildFalInput("muse-image-2", "studio photo", "auto", "1K", 2)).toThrow();
});

it.each([
  ["flux-3.1-image", "blackforestlabs/flux-3.1"],
  ["flux-3.1-image-fast", "blackforestlabs/flux-3.1/fast"],
])("maps %s text and edit routes", (model, root) => {
  expect(getFalEndpoint(model)).toBe(`${root}/text-to-image`);
  expect(getFalEditEndpoint(model)).toBe(`${root}/edit-image`);
  for (const imageSize of ["1K", "2K", "4K"]) {
    for (const references of [[], ["https://example.com/a.png"]]) {
      const input = buildFalInput(model, "studio photo", "auto", imageSize, 1, references);
      expect(input).toEqual({
        prompt: "studio photo",
        resolution: imageSize.toLowerCase(),
        aspect_ratio: "auto",
        output_format: "jpeg",
        ...(references.length ? { image_urls: references } : {}),
      });
    }
  }
  expect(() => buildFalInput(model, "studio photo", "auto", "3K", 1)).toThrow();
  expect(() => buildFalInput(model, "studio photo", "auto", "1K", 2)).toThrow();
});
