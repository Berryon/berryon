import { describe, expect, it } from "vitest";
import { buildInternalMarketingToolPrompt } from "./internal-prompts";
import {
  isImageGenerationMarketingTool,
  isReferenceImageMarketingTool,
  validateMarketingToolReferenceImages,
} from "./marketing-tool-policy";

describe("internal marketing tool prompts", () => {
  it("requires references and locks distinct photo art prompts on the server", () => {
    for (const toolSlug of ["photo-to-illustration", "photo-to-oil-painting", "photo-to-crayon"]) {
      expect(isImageGenerationMarketingTool(toolSlug)).toBe(true);
      expect(isReferenceImageMarketingTool(toolSlug)).toBe(true);
      expect(validateMarketingToolReferenceImages(toolSlug, [])).toBe(
        "Reference image is required",
      );
      expect(
        validateMarketingToolReferenceImages(toolSlug, ["https://cdn.berryon.ai/source.webp"]),
      ).toBeNull();
      expect(buildInternalMarketingToolPrompt({ toolSlug })).toMatchObject({
        model: "gpt-image-2.6-flare",
        aspectRatio: "auto",
        promptSlug: toolSlug,
      });
      expect(buildInternalMarketingToolPrompt({ toolSlug, promptSlug: "wrong-style" })).toBeNull();
    }
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "photo-to-illustration" })?.prompt,
    ).toContain("clear visual hierarchy");
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "photo-to-oil-painting" })?.prompt,
    ).toContain("impasto");
  });
  it("keeps the clumsy scribble direction server-owned", () => {
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "clumsy-scribble-ms-paint-redraw",
        toolSlug: "clumsy-scribble-generator",
      }),
    ).toMatchObject({
      aspectRatio: "1:1",
      model: "gpt-image-2.6-flare",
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
      model: "gpt-image-2.6-flare",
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
      model: "gpt-image-2.6-flare",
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
      model: "gpt-image-2.6-flare",
      promptSlug: "photo-to-cyanotype",
    });
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "unknown",
        toolSlug: "ai-cyanotype-generator",
      }),
    ).toBeNull();
  });

  it("keeps the stipple direction server-owned", () => {
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "photo-to-stipple",
        toolSlug: "ai-stipple-generator",
      }),
    ).toMatchObject({
      aspectRatio: "4:5",
      model: "gpt-image-2.6-flare",
      promptSlug: "photo-to-stipple",
    });
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "unknown",
        toolSlug: "ai-stipple-generator",
      }),
    ).toBeNull();
  });

  it("keeps the woodcut direction server-owned", () => {
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "photo-to-woodcut",
        toolSlug: "ai-woodcut-generator",
      }),
    ).toMatchObject({
      aspectRatio: "4:5",
      model: "gpt-image-2.6-flare",
      promptSlug: "photo-to-woodcut",
    });
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "unknown",
        toolSlug: "ai-woodcut-generator",
      }),
    ).toBeNull();
  });

  it("keeps the etching direction server-owned", () => {
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "photo-to-etching",
        toolSlug: "ai-etching-generator",
      }),
    ).toMatchObject({
      aspectRatio: "4:5",
      model: "gpt-image-2.6-flare",
      promptSlug: "photo-to-etching",
    });
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "unknown",
        toolSlug: "ai-etching-generator",
      }),
    ).toBeNull();
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "ai-etching-generator" })?.prompt,
    ).toContain("intaglio etching");
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "ai-etching-generator" })?.prompt,
    ).toContain("acid-bitten copper plate");
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "ai-etching-generator" })?.prompt,
    ).not.toContain("serum");
  });

  it("keeps the linocut direction server-owned", () => {
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "photo-to-linocut",
        toolSlug: "ai-linocut-generator",
      }),
    ).toMatchObject({
      aspectRatio: "4:5",
      model: "gpt-image-2.6-flare",
      promptSlug: "photo-to-linocut",
    });
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "unknown",
        toolSlug: "ai-linocut-generator",
      }),
    ).toBeNull();
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "ai-linocut-generator" })?.prompt,
    ).toContain("linoleum block print");
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "ai-linocut-generator" })?.prompt,
    ).toContain("broad flat ink planes");
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "ai-linocut-generator" })?.prompt,
    ).not.toContain("serum");
  });

  it("keeps the silkscreen direction server-owned", () => {
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "photo-to-silkscreen",
        toolSlug: "ai-silkscreen-generator",
      }),
    ).toMatchObject({
      aspectRatio: "4:5",
      model: "gpt-image-2.6-flare",
      promptSlug: "photo-to-silkscreen",
    });
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "unknown",
        toolSlug: "ai-silkscreen-generator",
      }),
    ).toBeNull();
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "ai-silkscreen-generator" })?.prompt,
    ).toContain("silkscreen / screen-print");
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "ai-silkscreen-generator" })?.prompt,
    ).toContain("squeegee-pulled graphic edges");
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "ai-silkscreen-generator" })?.prompt,
    ).not.toContain("serum");
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "ai-silkscreen-generator" })?.prompt,
    ).not.toContain("woodcut");
  });

  it("keeps each cartoon style fixed and server-owned", () => {
    for (const [toolSlug, promptSlug] of [
      ["photo-to-anime", "photo-to-anime-redraw"],
      ["photo-to-comic", "photo-to-western-comic"],
      ["ai-claymation-filter", "photo-to-claymation"],
    ] as const) {
      expect(buildInternalMarketingToolPrompt({ promptSlug, toolSlug })).toMatchObject({
        aspectRatio: "4:5",
        model: "gpt-image-2.6-flare",
        promptSlug,
      });
      expect(buildInternalMarketingToolPrompt({ promptSlug: "unknown", toolSlug })).toBeNull();
    }
  });

  it("keeps dreamcore and Fauvism photo transformations distinct and server-owned", () => {
    for (const [toolSlug, promptSlug] of [
      ["ai-dreamcore-generator", "photo-to-dreamcore"],
      ["ai-fauvism-generator", "photo-to-fauvism"],
    ] as const) {
      expect(buildInternalMarketingToolPrompt({ toolSlug, promptSlug })).toMatchObject({
        model: "gpt-image-2.6-flare",
        aspectRatio: "auto",
        promptSlug,
      });
      expect(buildInternalMarketingToolPrompt({ toolSlug, promptSlug: "wrong-style" })).toBeNull();
    }
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "ai-dreamcore-generator" })?.prompt,
    ).toContain("faded 1970s to 1980s 35mm film print");
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "ai-dreamcore-generator" })?.prompt,
    ).toContain("exactly ONE impossible element");
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "ai-fauvism-generator" })?.prompt,
    ).toContain("expressive non-natural vivid color planes");
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "ai-fauvism-generator" })?.prompt,
    ).toContain("not a photographic color filter");
  });

  it("keeps the candy cane Christmas portrait server-owned and identity-preserving", () => {
    const config = buildInternalMarketingToolPrompt({
      toolSlug: "ai-candy-cane-photo",
      promptSlug: "photo-to-candy-cane",
    });
    expect(config).toMatchObject({
      model: "gpt-image-2.6-flare",
      aspectRatio: "auto",
      promptSlug: "photo-to-candy-cane",
    });
    expect(config?.prompt).toContain("red-and-white diagonal striped backdrop");
    expect(config?.prompt).toContain("Preserve the main subject's recognizable identity");
    expect(
      buildInternalMarketingToolPrompt({
        toolSlug: "ai-candy-cane-photo",
        promptSlug: "photo-to-christmas",
      }),
    ).toBeNull();
  });

  it("keeps the game camera direction server-owned", () => {
    expect(
      buildInternalMarketingToolPrompt({
        promptSlug: "photo-to-game-camera",
        toolSlug: "game-camera",
      }),
    ).toMatchObject({
      aspectRatio: "auto",
      model: "gpt-image-2.6-flare",
      promptSlug: "photo-to-game-camera",
    });
    const prompt = buildInternalMarketingToolPrompt({ toolSlug: "game-camera" })?.prompt ?? "";
    expect(prompt).toContain("CAMERA (critical)");
    expect(prompt).toContain("COMPOSITION CLASS");
    expect(prompt).toContain("Ⓐ 拍摄");
    expect(isImageGenerationMarketingTool("game-camera")).toBe(true);
    expect(isReferenceImageMarketingTool("game-camera")).toBe(true);
    expect(validateMarketingToolReferenceImages("game-camera", [])).toBe(
      "Reference image is required",
    );
  });

  it("keeps the bald and buzz cut directions server-owned", () => {
    for (const toolSlug of ["bald-filter", "buzz-cut-filter"]) {
      expect(isImageGenerationMarketingTool(toolSlug)).toBe(true);
      expect(isReferenceImageMarketingTool(toolSlug)).toBe(true);
      expect(validateMarketingToolReferenceImages(toolSlug, [])).toBe(
        "Reference image is required",
      );
      expect(
        validateMarketingToolReferenceImages(toolSlug, ["https://cdn.berryon.ai/source.webp"]),
      ).toBeNull();
      expect(buildInternalMarketingToolPrompt({ toolSlug })).toMatchObject({
        aspectRatio: "4:5",
        model: "gpt-image-2.6-flare",
      });
      expect(buildInternalMarketingToolPrompt({ toolSlug, promptSlug: "wrong-style" })).toBeNull();
    }
    expect(buildInternalMarketingToolPrompt({ toolSlug: "bald-filter" })?.prompt).toContain(
      "Remove all scalp hair",
    );
    expect(buildInternalMarketingToolPrompt({ toolSlug: "buzz-cut-filter" })?.prompt).toContain(
      "3 mm buzz cut",
    );
  });

  it("keeps product photography and photo restoration directions server-owned", () => {
    for (const [toolSlug, promptSlug, aspectRatio] of [
      ["ai-product-photography", "product-photography-studio", "4:5"],
      ["photo-restoration", "photo-restoration-repair", "auto"],
    ] as const) {
      expect(isImageGenerationMarketingTool(toolSlug)).toBe(true);
      expect(isReferenceImageMarketingTool(toolSlug)).toBe(true);
      expect(validateMarketingToolReferenceImages(toolSlug, [])).toBe(
        "Reference image is required",
      );
      expect(
        validateMarketingToolReferenceImages(toolSlug, ["https://cdn.berryon.ai/source.webp"]),
      ).toBeNull();
      expect(buildInternalMarketingToolPrompt({ toolSlug, promptSlug })).toMatchObject({
        aspectRatio,
        model: "gpt-image-2.6-flare",
        promptSlug,
      });
      expect(buildInternalMarketingToolPrompt({ toolSlug, promptSlug: "wrong-style" })).toBeNull();
    }
    expect(
      buildInternalMarketingToolPrompt({ toolSlug: "ai-product-photography" })?.prompt,
    ).toContain("commercial e-commerce studio photograph");
    expect(buildInternalMarketingToolPrompt({ toolSlug: "photo-restoration" })?.prompt).toContain(
      "remove creases, fold lines",
    );
  });
});
