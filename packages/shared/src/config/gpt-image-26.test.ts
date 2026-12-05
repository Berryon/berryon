import { describe, expect, it } from "vitest";
import { quoteImageCredits } from "../lib/quote-credits";
import { generateImageSchema } from "../schemas/ai-image";
import { getImageModelConfig } from "./models";

const MODELS = ["gpt-image-2.6-flare", "gpt-image-2.6-sunburst"] as const;

describe("GPT Image 2.6", () => {
  it.each(MODELS)("registers %s as a first-class APIMart model", (model) => {
    expect(getImageModelConfig(model)).toMatchObject({
      id: model,
      name: model.endsWith("flare") ? "GPT Image 2.6 Flare" : "GPT Image 2.6 Sunburst",
      provider: "apimart",
      maxImages: 4,
      supportsN: true,
      maxReferenceImages: 16,
      supportsCustomDimensions: true,
      supportsQuality: true,
    });
  });

  it.each(MODELS)("quotes %s like GPT Image 2.5 (same token prices)", (model) => {
    const request = {
      projectId: "00000000-0000-4000-8000-000000000001",
      prompt: "Render my sketch",
      model,
      aspectRatio: "1:1" as const,
      imageSize: "1K" as const,
      numberOfImages: 1,
      quality: "medium" as const,
      width: 1024,
      height: 1024,
    };

    expect(generateImageSchema.parse(request).model).toBe(model);
    expect(
      quoteImageCredits({ modelId: model, quality: "medium", width: 1024, height: 1024 })
        .finalCredits,
    ).toBe(4);
    expect(
      quoteImageCredits({
        modelId: model,
        quality: "medium",
        width: 1024,
        height: 1024,
        numberOfImages: 4,
      }).finalCredits,
    ).toBe(16);
    expect(
      quoteImageCredits({ modelId: model, quality: "low", width: 1024, height: 1024 }).finalCredits,
    ).toBe(2);
    expect(
      quoteImageCredits({ modelId: model, quality: "medium", width: 1024, height: 1024 })
        .finalCredits,
    ).toBe(4);
    expect(
      quoteImageCredits({ modelId: model, quality: "high", width: 1024, height: 1024 })
        .finalCredits,
    ).toBe(12);
    expect(
      quoteImageCredits({ modelId: model, quality: "low", width: 2048, height: 2048 }).finalCredits,
    ).toBe(4);
    expect(
      quoteImageCredits({ modelId: model, quality: "medium", width: 2048, height: 2048 })
        .finalCredits,
    ).toBe(5);
    expect(
      quoteImageCredits({ modelId: model, quality: "high", width: 2048, height: 2048 })
        .finalCredits,
    ).toBe(13);
    expect(
      quoteImageCredits({ modelId: model, quality: "low", width: 3840, height: 2160 }).finalCredits,
    ).toBe(4);
    expect(
      quoteImageCredits({ modelId: model, quality: "medium", width: 3840, height: 2160 })
        .finalCredits,
    ).toBe(7);
    expect(
      quoteImageCredits({ modelId: model, quality: "high", width: 3840, height: 2160 })
        .finalCredits,
    ).toBe(20);

    for (const [quality, width, height] of [
      ["low", 1024, 1024],
      ["medium", 1536, 1024],
      ["high", 864, 1536],
    ] as const) {
      const args = { modelId: model, quality, width, height };
      expect(quoteImageCredits(args).finalCredits).toBe(
        quoteImageCredits({ ...args, modelId: "gpt-image-2.5-flare" }).finalCredits,
      );
    }
  });
});

describe("GPT Image 2.6 animated GIF credits", () => {
  it("charges per-image credits x ceil(frames/9)", () => {
    const png = quoteImageCredits({
      modelId: "gpt-image-2.6-flare",
      quality: "medium",
      width: 640,
      height: 640,
    });
    expect(png.finalCredits).toBe(4);

    expect(
      quoteImageCredits({
        modelId: "gpt-image-2.6-flare",
        quality: "medium",
        width: 640,
        height: 640,
        outputFormat: "gif",
        frameCount: 16,
      }).finalCredits,
    ).toBe(8);
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2.6-sunburst",
        quality: "medium",
        width: 640,
        height: 640,
        outputFormat: "gif",
        frameCount: 9,
      }).finalCredits,
    ).toBe(4);
    // No frameCount => APIMart's default 9-frame animation, one credit block.
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2.6-flare",
        quality: "medium",
        width: 640,
        height: 640,
        outputFormat: "gif",
      }).finalCredits,
    ).toBe(4);
  });
});
