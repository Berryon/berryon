import { describe, expect, it } from "vitest";
import {
  buildApimartInpaintBody,
  buildApimartNanoBanana3DecomposeBody,
  buildApimartNanoBanana3UpscaleBody,
  buildFalVectorizeSubmission,
  FAL_RECRAFT_VECTORIZE_ENDPOINT,
} from "./apimart-inpaint";

describe("buildApimartInpaintBody", () => {
  it("defaults to gemini-nano-banana-3 and omits forbidden fields", () => {
    const body = buildApimartInpaintBody({
      prompt: "  Replace the mug with a brass teapot  ",
      imageData: "https://cdn.example.com/base.png",
      maskData: "https://cdn.example.com/mask.png",
      referenceImages: ["https://cdn.example.com/ref-1.png"],
    });

    expect(body).toEqual({
      model: "gemini-nano-banana-3",
      prompt: "Replace the mug with a brass teapot",
      image_urls: ["https://cdn.example.com/base.png", "https://cdn.example.com/ref-1.png"],
      mask_url: "https://cdn.example.com/mask.png",
    });
    expect("task" in body).toBe(false);
    expect("size" in body).toBe(false);
    expect("resolution" in body).toBe(false);
    expect("quality" in body).toBe(false);
    expect("background" in body).toBe(false);
    expect("output_format" in body).toBe(false);
  });

  it("keeps the legacy gpt-image-2-official payload when explicitly requested", () => {
    const body = buildApimartInpaintBody(
      {
        prompt: "Remove the logo",
        imageData: "https://cdn.example.com/base.png",
        maskData: "https://cdn.example.com/mask.png",
      },
      { providerModel: "gpt-image-2-official" },
    );

    expect(body).toEqual({
      model: "gpt-image-2-official",
      prompt: "Remove the logo",
      image_urls: ["https://cdn.example.com/base.png"],
      mask_url: "https://cdn.example.com/mask.png",
      size: "auto",
      resolution: "1k",
      quality: "medium",
      output_format: "webp",
      n: 1,
    });
  });

  it("rejects empty prompt or non-HTTPS URLs", () => {
    expect(() =>
      buildApimartInpaintBody({
        prompt: "   ",
        imageData: "https://cdn.example.com/base.png",
        maskData: "https://cdn.example.com/mask.png",
      }),
    ).toThrow("Inpaint prompt is required");

    expect(() =>
      buildApimartInpaintBody({
        prompt: "Edit",
        imageData: "http://cdn.example.com/base.png",
        maskData: "https://cdn.example.com/mask.png",
      }),
    ).toThrow("HTTPS");
  });
});

describe("buildApimartNanoBanana3UpscaleBody", () => {
  it("builds the minimal upscale payload without prompt or output_format", () => {
    const body = buildApimartNanoBanana3UpscaleBody({
      imageData: "https://cdn.example.com/input.png",
      targetResolution: "4K",
    });

    expect(body).toEqual({
      model: "gemini-nano-banana-3",
      task: "upscale",
      image_urls: ["https://cdn.example.com/input.png"],
      resolution: "4K",
    });
    expect("prompt" in body).toBe(false);
    expect("thinking_level" in body).toBe(false);
    expect("background" in body).toBe(false);
    expect("size" in body).toBe(false);
    expect("output_format" in body).toBe(false);
  });
});

describe("buildApimartNanoBanana3DecomposeBody", () => {
  it("uses 2K by default, 1K in fast mode, and supports custom prompts", () => {
    const qualityBody = buildApimartNanoBanana3DecomposeBody({
      imageUrl: "https://cdn.example.com/poster.png",
    });
    expect(qualityBody).toMatchObject({
      model: "gemini-nano-banana-3",
      image_urls: ["https://cdn.example.com/poster.png"],
      layer_decomposition: true,
      resolution: "2K",
      output_format: "png",
    });
    expect(qualityBody.prompt).toContain("reconstructed opaque background");

    const fastBody = buildApimartNanoBanana3DecomposeBody({
      imageUrl: "https://cdn.example.com/poster.png",
      prompt: "Split headline, bottle, and studio backdrop",
      mode: "fast",
    });
    expect(fastBody).toEqual({
      model: "gemini-nano-banana-3",
      prompt: "Split headline, bottle, and studio backdrop",
      image_urls: ["https://cdn.example.com/poster.png"],
      layer_decomposition: true,
      resolution: "1K",
      output_format: "png",
    });
  });
});

describe("buildFalVectorizeSubmission", () => {
  it("targets fal-ai/recraft/vectorize with staged HTTPS image_url", () => {
    expect(FAL_RECRAFT_VECTORIZE_ENDPOINT).toBe("fal-ai/recraft/vectorize");
    expect(buildFalVectorizeSubmission({ imageData: "https://cdn.example.com/logo.png" })).toEqual({
      endpoint: "fal-ai/recraft/vectorize",
      input: { image_url: "https://cdn.example.com/logo.png" },
    });
    expect(() =>
      buildFalVectorizeSubmission({ imageData: "http://cdn.example.com/logo.png" }),
    ).toThrow("HTTPS");
  });
});
