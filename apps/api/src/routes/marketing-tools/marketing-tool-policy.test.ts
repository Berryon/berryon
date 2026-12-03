import { describe, expect, it } from "vitest";
import { normalizeMarketingGenerationData } from "./generation-prompts";
import {
  isImageGenerationMarketingTool,
  isReferenceImageMarketingTool,
  validateMarketingToolReferenceImages,
} from "./marketing-tool-policy";

describe("marketing tool policy", () => {
  it("requires reference images for upload-driven inline generation tools", () => {
    expect(isImageGenerationMarketingTool("ai-watermark-remover")).toBe(true);
    expect(isImageGenerationMarketingTool("ai-character-sheet-generator")).toBe(true);
    expect(isImageGenerationMarketingTool("photo-to-cartoon")).toBe(true);
    expect(isImageGenerationMarketingTool("ai-vintage-poster-maker")).toBe(true);
    expect(isImageGenerationMarketingTool("ai-risograph-generator")).toBe(true);
    expect(isImageGenerationMarketingTool("ai-cyanotype-generator")).toBe(true);
    expect(isImageGenerationMarketingTool("ai-stipple-generator")).toBe(true);
    expect(isImageGenerationMarketingTool("ai-woodcut-generator")).toBe(true);
    expect(isImageGenerationMarketingTool("ai-etching-generator")).toBe(true);
    expect(isImageGenerationMarketingTool("ai-linocut-generator")).toBe(true);
    expect(isImageGenerationMarketingTool("ai-silkscreen-generator")).toBe(true);
    expect(isImageGenerationMarketingTool("cut-paper-collage-maker")).toBe(true);
    expect(isReferenceImageMarketingTool("clumsy-scribble-generator")).toBe(true);
    expect(isReferenceImageMarketingTool("ai-watermark-remover")).toBe(true);
    expect(isReferenceImageMarketingTool("ai-character-sheet-generator")).toBe(true);
    expect(isReferenceImageMarketingTool("photo-to-cartoon")).toBe(true);
    expect(isReferenceImageMarketingTool("ai-vintage-poster-maker")).toBe(true);
    expect(isReferenceImageMarketingTool("ai-risograph-generator")).toBe(true);
    expect(isReferenceImageMarketingTool("ai-cyanotype-generator")).toBe(true);
    expect(isReferenceImageMarketingTool("ai-stipple-generator")).toBe(true);
    expect(isReferenceImageMarketingTool("ai-woodcut-generator")).toBe(true);
    expect(isReferenceImageMarketingTool("ai-etching-generator")).toBe(true);
    expect(isReferenceImageMarketingTool("ai-linocut-generator")).toBe(true);
    expect(isReferenceImageMarketingTool("ai-silkscreen-generator")).toBe(true);
    expect(isReferenceImageMarketingTool("cut-paper-collage-maker")).toBe(true);
    for (const toolSlug of ["photo-to-anime", "photo-to-comic", "ai-claymation-filter"]) {
      expect(isImageGenerationMarketingTool(toolSlug)).toBe(true);
      expect(isReferenceImageMarketingTool(toolSlug)).toBe(true);
      expect(validateMarketingToolReferenceImages(toolSlug, [])).toBe(
        "Reference image is required",
      );
    }
    for (const toolSlug of [
      "ai-dreamcore-generator",
      "ai-fauvism-generator",
      "ai-age-filter",
      "ai-candy-cane-photo",
    ]) {
      expect(isImageGenerationMarketingTool(toolSlug)).toBe(true);
      expect(isReferenceImageMarketingTool(toolSlug)).toBe(true);
      expect(validateMarketingToolReferenceImages(toolSlug, [])).toBe(
        "Reference image is required",
      );
      expect(
        validateMarketingToolReferenceImages(toolSlug, ["https://cdn.berryon.ai/source.webp"]),
      ).toBeNull();
    }

    expect(validateMarketingToolReferenceImages("ai-watermark-remover", undefined)).toBe(
      "Reference image is required",
    );
    expect(validateMarketingToolReferenceImages("ai-character-sheet-generator", [])).toBe(
      "Reference image is required",
    );
    expect(validateMarketingToolReferenceImages("photo-to-cartoon", [])).toBe(
      "Reference image is required",
    );
    expect(
      validateMarketingToolReferenceImages("photo-to-cartoon", ["data:image/png;base64,abc123"]),
    ).toBeNull();
    expect(validateMarketingToolReferenceImages("ai-vintage-poster-maker", [])).toBe(
      "Reference image is required",
    );
    expect(validateMarketingToolReferenceImages("ai-risograph-generator", [])).toBe(
      "Reference image is required",
    );
    expect(validateMarketingToolReferenceImages("ai-cyanotype-generator", [])).toBe(
      "Reference image is required",
    );
    expect(validateMarketingToolReferenceImages("ai-stipple-generator", [])).toBe(
      "Reference image is required",
    );
    expect(validateMarketingToolReferenceImages("ai-woodcut-generator", [])).toBe(
      "Reference image is required",
    );
    expect(validateMarketingToolReferenceImages("ai-etching-generator", [])).toBe(
      "Reference image is required",
    );
    expect(validateMarketingToolReferenceImages("ai-linocut-generator", [])).toBe(
      "Reference image is required",
    );
    expect(validateMarketingToolReferenceImages("ai-silkscreen-generator", [])).toBe(
      "Reference image is required",
    );
    expect(validateMarketingToolReferenceImages("cut-paper-collage-maker", [])).toBe(
      "Reference image is required",
    );
    expect(validateMarketingToolReferenceImages("clumsy-scribble-generator", [])).toBe(
      "Reference image is required",
    );
  });

  it("does not require uploads for prompt-only generation tools", () => {
    expect(isImageGenerationMarketingTool("ai-logo-generator")).toBe(true);
    expect(isReferenceImageMarketingTool("ai-logo-generator")).toBe(false);
    expect(validateMarketingToolReferenceImages("ai-logo-generator", undefined)).toBeNull();
    expect(isImageGenerationMarketingTool("seamless-texture-generator")).toBe(true);
    expect(isReferenceImageMarketingTool("seamless-texture-generator")).toBe(false);
    for (const toolSlug of [
      "seedream-5-lite",
      "seedream-5-pro",
      "seedream-5-5",
      "kling-image-4-0",
    ]) {
      expect(isImageGenerationMarketingTool(toolSlug)).toBe(true);
      expect(isReferenceImageMarketingTool(toolSlug)).toBe(false);
      expect(validateMarketingToolReferenceImages(toolSlug, undefined)).toBeNull();
    }
  });
});

describe("background changer", () => {
  const toolSlug = "ai-background-changer";
  const referenceImages = ["https://img.berryon.ai/owned.png"];
  it("registers one-reference editing", () => {
    expect(isImageGenerationMarketingTool(toolSlug)).toBe(true);
    expect(isReferenceImageMarketingTool(toolSlug)).toBe(true);
    expect(validateMarketingToolReferenceImages(toolSlug, referenceImages)).toBeNull();
    for (const refs of [undefined, [], [...referenceImages, ...referenceImages]]) {
      expect(validateMarketingToolReferenceImages(toolSlug, refs)).toBeTruthy();
    }
  });
  it("normalizes the scene, model, count, and dimensions before pricing", () => {
    for (const direction of ["  a sunlit studio  ", " #abcdef "]) {
      const request = normalizeMarketingGenerationData({
        toolSlug,
        referenceImages,
        prompt: direction,
        model: "arbitrary",
        numberOfImages: 4,
        width: 1200,
        longImage: {},
        aspectRatio: "16:9",
      });
      expect(request).toMatchObject({
        model: "nano-banana-2.1",
        numberOfImages: 1,
        imageSize: "1K",
        aspectRatio: "16:9",
        referenceImages,
        width: undefined,
        longImage: undefined,
      });
      expect(request?.prompt).toContain(direction.includes("#") ? "#ABCDEF" : "a sunlit studio");
      expect(request?.prompt).toContain("foreground");
    }
    for (const prompt of [" ", "x".repeat(301), "#12xz11", "#abc"]) {
      expect(normalizeMarketingGenerationData({ toolSlug, referenceImages, prompt })).toBeNull();
    }
  });
});
