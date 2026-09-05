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
});
