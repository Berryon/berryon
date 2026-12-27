import { describe, expect, it } from "vitest";
import { normalizeMarketingGenerationData } from "./generation-prompts";
import {
  isImageGenerationMarketingTool,
  isReferenceImageMarketingTool,
  validateMarketingToolReferenceImages,
} from "./marketing-tool-policy";

describe("marketing tool policy", () => {
  it("requires reference images for upload-driven inline generation tools", () => {
    for (const toolSlug of [
      "ai-watermark-remover",
      "ai-character-sheet-generator",
      "ai-age-filter",
      "bald-filter",
      "buzz-cut-filter",
      "ai-hair-color-changer",
      "ai-product-photography",
      "photo-restoration",
    ]) {
      expect(isImageGenerationMarketingTool(toolSlug)).toBe(true);
      expect(isReferenceImageMarketingTool(toolSlug)).toBe(true);
      expect(validateMarketingToolReferenceImages(toolSlug, [])).toBe(
        "Reference image is required",
      );
      expect(
        validateMarketingToolReferenceImages(toolSlug, ["https://example.org/source.webp"]),
      ).toBeNull();
    }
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
