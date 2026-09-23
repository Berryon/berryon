import { describe, expect, it } from "vitest";
import { normalizeMarketingGenerationData } from "./generation-prompts";

describe("seamless texture prompt normalization", () => {
  it("locks a material brief to a square tileable prompt", () => {
    const result = normalizeMarketingGenerationData({
      toolSlug: "seamless-texture-generator",
      prompt: "  warm travertine with small pores  ",
      aspectRatio: "16:9",
    });

    expect(result).toMatchObject({
      aspectRatio: "1:1",
      promptSlug: "seamless-texture-generator",
    });
    expect(result?.prompt).toContain("warm travertine with small pores");
    expect(result?.prompt).toContain("no object");
    expect(result?.prompt).toContain("all four edges");
  });

  it("rejects an empty texture brief", () => {
    expect(
      normalizeMarketingGenerationData({ toolSlug: "seamless-texture-generator", prompt: "  " }),
    ).toBeNull();
  });
});
