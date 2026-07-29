import type { BrandContext, MoodboardContext } from "@repo/shared";
import { describe, expect, it } from "vitest";
import { compileGenerationContext } from "./generation-context-compiler";

function makeBrandContext(): BrandContext {
  return {
    brandName: "Luma",
    positioning: "Clinical skincare",
    audience: "Designers",
    keywords: ["clean"],
    styleSummary: "Clean clinical",
    colors: [],
    typography: { primaryFontId: "inter", fontFamilies: ["Legacy"], personality: "Modern" },
    graphicLanguage: { shapes: [], iconStyle: "", textureNotes: "", illustrationStyle: "" },
    layoutSystem: { preferredFormats: [], composition: "", density: "", logoPlacement: "" },
    voice: {
      tone: [],
      commonWords: [],
      forbiddenWords: [],
      headlineStyle: "",
      ctaStyle: "",
    },
    references: [
      {
        id: "brand-ref",
        type: "product",
        url: "https://img.berryon.art/brand.png",
        note: "",
        useAsGenerationReference: true,
      },
    ],
    mustUse: [],
    avoid: [],
    priorityRules: [],
    agentSummary: {
      promptPrefix: "Brand prompt prefix",
      referenceStrategy: "Use product reference",
      negativePrompt: "avoid clutter",
      missingInfoPolicy: "",
      updatedAt: "2026-06-08T00:00:00.000Z",
    },
  };
}

function makeMoodboardContext(): MoodboardContext {
  return {
    id: "00000000-0000-0000-0000-000000000030",
    name: "Soft Glass",
    styleSummary: "Soft daylight and reflective glass.",
    referenceImages: ["https://img.berryon.art/mood-a.png", "https://img.berryon.art/mood-b.png"],
  };
}

const MOODBOARD_PROMPT =
  "Selected moodboard: Soft Glass\n" +
  "Use the selected moodboard reference image(s) as the primary visual style reference.\n" +
  "Match its overall color palette, lighting, contrast, atmosphere, texture, and composition mood while preserving the user's requested subject and scene.\n" +
  "Do not copy specific objects or scene layout from the moodboard unless the user explicitly asks for them.\n" +
  "Moodboard visual direction: Soft daylight and reflective glass.";

describe("compileGenerationContext", () => {
  it("keeps selected references first, then brand references, then moodboard references", () => {
    const compiled = compileGenerationContext({
      prompt: "A fragrance bottle",
      negativePrompt: "low quality",
      referenceImages: ["https://img.berryon.art/selected.png"],
      brandContext: makeBrandContext(),
      moodboardContext: makeMoodboardContext(),
      referenceLimit: 3,
    });

    expect(compiled.prompt).toBe(
      `A fragrance bottle\n\nBrand prompt prefix\n\nTypography: use Inter for all visible text. Do not substitute another typeface.\n\n${MOODBOARD_PROMPT}`,
    );
    expect(compiled.prompt).not.toContain("Legacy");
    expect(compiled.prompt.match(/Typography: use Inter/g)).toHaveLength(1);
    expect(compiled.negativePrompt).toBe("low quality\n\navoid clutter");
    expect(compiled.referenceImages).toEqual([
      "https://img.berryon.art/selected.png",
      "https://img.berryon.art/brand.png",
      "https://img.berryon.art/mood-a.png",
    ]);
    expect(compiled.metadata?.moodboard).toMatchObject({
      id: "00000000-0000-0000-0000-000000000030",
      name: "Soft Glass",
      appliedReferenceImages: ["https://img.berryon.art/mood-a.png"],
      truncated: true,
    });
  });

  it("can skip moodboard references while preserving the style snapshot", () => {
    const compiled = compileGenerationContext({
      prompt: "Animate the scene",
      moodboardContext: makeMoodboardContext(),
      referenceLimit: 1,
      applyMoodboardReferences: false,
    });

    expect(compiled.referenceImages).toBeUndefined();
    expect(compiled.prompt).toContain(
      "Use the selected moodboard as the primary visual style direction.",
    );
    expect(compiled.metadata?.moodboard?.sourceReferenceImages).toHaveLength(2);
    expect(compiled.metadata?.moodboard?.appliedReferenceImages).toEqual([]);
    expect(compiled.metadata?.moodboard?.truncated).toBe(true);
  });

  it("adds moodboard style guidance even when the moodboard has no summary", () => {
    const compiled = compileGenerationContext({
      prompt: "A desert landscape",
      moodboardContext: {
        ...makeMoodboardContext(),
        styleSummary: "",
      },
      referenceLimit: 2,
    });

    expect(compiled.prompt).toContain("Selected moodboard: Soft Glass");
    expect(compiled.prompt).toContain(
      "Use the selected moodboard reference image(s) as the primary visual style reference.",
    );
    expect(compiled.prompt).not.toContain("Moodboard visual direction:");
    expect(compiled.referenceImages).toEqual([
      "https://img.berryon.art/mood-a.png",
      "https://img.berryon.art/mood-b.png",
    ]);
  });
});
