import { describe, expect, it } from "vitest";
import { normalizeMarketingGenerationData } from "./generation-prompts";

describe("age filter prompt normalization", () => {
  it("keeps a free-form age direction inside the server-owned photo-editing brief", () => {
    const result = normalizeMarketingGenerationData({
      toolSlug: "ai-age-filter",
      prompt: "  Make me look about 15 years younger, with subtle changes.  ",
      model: "another-model",
      aspectRatio: "16:9",
      promptSlug: "untrusted-prompt",
    });

    expect(result).toMatchObject({
      model: "gpt-image-2.5-flare",
      aspectRatio: "auto",
      promptSlug: "ai-age-filter",
    });
    expect(result?.prompt).toContain("Make me look about 15 years younger");
    expect(result?.prompt).toContain("creative simulation, not a prediction");
    expect(result?.prompt).toContain("Preserve the same person's recognizable features");
    expect(result?.prompt).toContain("Do not make unrelated edits");
  });

  it("uses a meaningful default direction when the user provides no brief", () => {
    expect(normalizeMarketingGenerationData({ toolSlug: "ai-age-filter" })?.prompt).toContain(
      "older by about 20 years",
    );
  });
});
