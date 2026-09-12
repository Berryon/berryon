import { describe, expect, it } from "vitest";
import { normalizeMarketingGenerationData } from "./generation-prompts";
import { validateMarketingToolReferenceImages } from "./marketing-tool-policy";

const request = {
  toolSlug: "ai-thumbnail-generator",
  prompt: "One week with a pocket console",
  aspectRatio: "16:9",
  thumbnail: { style: "editorial", headline: "ONE WEEK IN", mode: "create" },
  model: "other",
  numberOfImages: 4,
  width: 4096,
  height: 4096,
};

describe("thumbnail generation boundary", () => {
  it("owns the prompt, pricing model and single-image policy; requires an uploaded reference", () => {
    const result = normalizeMarketingGenerationData(request);
    expect(result).toMatchObject({
      model: "gpt-image-2.5-flare",
      numberOfImages: 1,
      quality: "medium",
      imageSize: "1K",
      width: undefined,
      height: undefined,
    });
    expect(result?.prompt).toContain('"ONE WEEK IN"');
    expect(result?.prompt).toContain("Preserve the person's identity");
    expect(validateMarketingToolReferenceImages(request.toolSlug, [])).toBeTruthy();
    expect(validateMarketingToolReferenceImages(request.toolSlug, ["uploaded-url"])).toBeNull();
  });
  it("rejects missing or invalid choices and unbounded creative briefs", () => {
    for (const patch of [
      { prompt: " " },
      { prompt: "x".repeat(1001) },
      { aspectRatio: "auto" },
      { thumbnail: undefined },
      { thumbnail: { ...request.thumbnail, style: "__proto__" } },
      { thumbnail: { ...request.thumbnail, mode: "bulk" } },
      { thumbnail: { ...request.thumbnail, headline: "x".repeat(81) } },
    ])
      expect(normalizeMarketingGenerationData({ ...request, ...patch })).toBeNull();
  });
  it("adapts the approved design with a safe central crop, without inventing a new headline", () => {
    const result = normalizeMarketingGenerationData({
      ...request,
      aspectRatio: "9:16",
      thumbnail: { ...request.thumbnail, mode: "adapt", headline: "SHOULD NOT REPLACE IT" },
    });
    expect(result?.prompt).toContain("approved cover");
    expect(result?.prompt).toContain("13% and 87%");
    expect(result?.prompt).not.toContain("SHOULD NOT REPLACE IT");
  });
});
