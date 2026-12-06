import type { BrandContext, MoodboardContext } from "@repo/shared";
import { describe, expect, it } from "vitest";
import { buildApimartMidjourneyBody } from "./apimart-midjourney-adapter";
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
        url: "https://img.berryon.ai/brand.png",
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
    referenceImages: ["https://img.berryon.ai/mood-a.png", "https://img.berryon.ai/mood-b.png"],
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
      referenceImages: ["https://img.berryon.ai/selected.png"],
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
      "https://img.berryon.ai/selected.png",
      "https://img.berryon.ai/brand.png",
      "https://img.berryon.ai/mood-a.png",
    ]);
    expect(compiled.metadata?.moodboard).toMatchObject({
      id: "00000000-0000-0000-0000-000000000030",
      name: "Soft Glass",
      appliedReferenceImages: ["https://img.berryon.ai/mood-a.png"],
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
      "https://img.berryon.ai/mood-a.png",
      "https://img.berryon.ai/mood-b.png",
    ]);
  });

  it.each(["--style raw", "--raw"])(
    "keeps native Midjourney parameters after moodboard and brand guidance (%s)",
    (rawFlag) => {
      const compiled = compileGenerationContext({
        model: "midjourney-v8.2",
        prompt: `Cinematic portrait ${rawFlag} --seed 42 --no text logos`,
        brandContext: makeBrandContext(),
        moodboardContext: makeMoodboardContext(),
        referenceLimit: 14,
      });
      const body = buildApimartMidjourneyBody({
        model: "midjourney-v8.2",
        prompt: compiled.prompt,
        referenceImages: compiled.referenceImages,
        aspectRatio: "4:3",
        midjourneyOptions: { hd: false, raw: rawFlag === "--style raw", referenceStrength: 1 },
      });

      expect(body.prompt).toContain("Selected moodboard: Soft Glass");
      expect(body.prompt).toContain("Brand prompt prefix");
      expect(body.prompt).toMatch(/--seed 42 --no text logos$/);
      expect(body.prompt).toContain("Cinematic portrait\n\nBrand prompt prefix");
      expect(body.prompt).not.toContain("--style raw");
      expect(body.prompt).not.toContain("--raw");
      expect(body.raw).toBe(true);
      expect(body.image_urls).toHaveLength(3);
      expect(compiled.metadata?.moodboard?.appliedReferenceImages).toHaveLength(2);
    },
  );

  it("moves parameters from Brand Kit and moodboard text after all Midjourney prose", () => {
    const brandContext = makeBrandContext();
    brandContext.agentSummary.promptPrefix = "Editorial --seed 42";
    const compiled = compileGenerationContext({
      model: "midjourney-v8.2",
      prompt: "Portrait",
      brandContext,
      moodboardContext: { ...makeMoodboardContext(), styleSummary: "Soft light --s 250" },
      referenceLimit: 14,
    });

    expect(compiled.prompt).toContain("Portrait\n\nEditorial\n\nTypography:");
    expect(compiled.prompt).toContain("Moodboard visual direction: Soft light");
    expect(compiled.prompt).toMatch(/--seed 42 --s 250$/);
  });

  it("keeps moodboard guidance before parameters found in its name", () => {
    const compiled = compileGenerationContext({
      model: "midjourney-v8.2",
      prompt: "Portrait",
      moodboardContext: { ...makeMoodboardContext(), name: "Soft --seed 42" },
      referenceLimit: 14,
    });

    expect(compiled.prompt).toContain("Selected moodboard: Soft\nUse the selected moodboard");
    expect(compiled.prompt).toContain("Moodboard visual direction: Soft daylight");
    expect(compiled.prompt).toMatch(/--seed 42$/);
  });

  it("rejects a Midjourney prompt consisting only of Raw parameters", () => {
    expect(() =>
      buildApimartMidjourneyBody({ model: "midjourney-v8.2", prompt: "--style raw" }),
    ).toThrow("Midjourney prompt must include a description besides Raw parameters");
  });

  it("keeps a Raw parameter and value split across lines together", () => {
    const compiled = compileGenerationContext({
      model: "midjourney-v8.2",
      prompt: "Portrait --style\nraw",
      moodboardContext: makeMoodboardContext(),
      referenceLimit: 14,
    });
    const body = buildApimartMidjourneyBody({ model: "midjourney-v8.2", prompt: compiled.prompt });

    expect(body.prompt).toContain("Selected moodboard: Soft Glass");
    expect(body.prompt).not.toContain("--style");
    expect(body.raw).toBe(true);
  });
});

it("sends reviewed lines in order and limits copy-free art to existing lettering", () => {
  const input = { prompt: "A hand-painted menu", referenceLimit: 0 };
  expect(compileGenerationContext({ ...input, visibleCopy: ["茶", "￥２８"] }).prompt).toContain(
    '["茶","￥２８"]',
  );
  expect(compileGenerationContext({ ...input, visibleCopy: [] }).prompt).toContain(
    "Add no new lettering.",
  );
});
