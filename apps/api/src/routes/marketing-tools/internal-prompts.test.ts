import { describe, expect, it } from "vitest";
import { buildInternalMarketingToolPrompt } from "./internal-prompts";

describe("internal marketing tool prompts", () => {
  it("keeps the clumsy scribble direction server-owned", () => {
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "clumsy-scribble-ms-paint-redraw",
        toolSlug: "clumsy-scribble-generator",
      }),
    ).toMatchObject({
      aspectRatio: "1:1",
      model: "gpt-image-2",
      promptSlug: "clumsy-scribble-ms-paint-redraw",
    });
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "unknown",
        toolSlug: "clumsy-scribble-generator",
      }),
    ).toBeNull();
  });

  it("keeps the vintage poster direction server-owned", () => {
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "photo-to-vintage-poster",
        toolSlug: "ai-vintage-poster-maker",
      }),
    ).toMatchObject({
      aspectRatio: "4:5",
      model: "gpt-image-2",
      promptSlug: "photo-to-vintage-poster",
    });
  });

  it("keeps the risograph direction server-owned", () => {
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "photo-to-risograph",
        toolSlug: "ai-risograph-generator",
      }),
    ).toMatchObject({
      aspectRatio: "4:5",
      model: "gpt-image-2",
      promptSlug: "photo-to-risograph",
    });
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "unknown",
        toolSlug: "ai-risograph-generator",
      }),
    ).toBeNull();
  });

  it("keeps the cyanotype direction server-owned", () => {
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "photo-to-cyanotype",
        toolSlug: "ai-cyanotype-generator",
      }),
    ).toMatchObject({
      aspectRatio: "4:5",
      model: "gpt-image-2",
      promptSlug: "photo-to-cyanotype",
    });
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "unknown",
        toolSlug: "ai-cyanotype-generator",
      }),
    ).toBeNull();
  });

  it("keeps each cartoon style fixed and server-owned", () => {
    for (const [toolSlug, promptSlug] of [
      ["photo-to-anime", "photo-to-anime-redraw"],
      ["photo-to-comic", "photo-to-western-comic"],
      ["ai-claymation-filter", "photo-to-claymation"],
    ] as const) {
      expect(buildInternalMarketingToolPrompt({ promptSlug, toolSlug })).toMatchObject({
        aspectRatio: "4:5",
        model: "gpt-image-2",
        promptSlug,
      });
      expect(buildInternalMarketingToolPrompt({ promptSlug: "unknown", toolSlug })).toBeNull();
    }
  });
});
