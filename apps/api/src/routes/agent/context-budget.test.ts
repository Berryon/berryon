import type { BrandContext } from "@repo/shared";
import { describe, expect, it } from "vitest";
import { buildContextBudget } from "./context-budget";

const brandContext: BrandContext = {
  brandName: "Nova Labs",
  positioning: "",
  audience: "Independent beauty founders",
  keywords: [],
  styleSummary: "",
  colors: [],
  typography: { primaryFontId: "inter", fontFamilies: [], personality: "" },
  graphicLanguage: { shapes: [], iconStyle: "", textureNotes: "", illustrationStyle: "" },
  layoutSystem: { preferredFormats: [], composition: "", density: "", logoPlacement: "" },
  voice: { tone: [], commonWords: [], forbiddenWords: [], headlineStyle: "", ctaStyle: "" },
  references: [],
  mustUse: [],
  avoid: [],
  priorityRules: [],
  agentSummary: {
    promptPrefix: "",
    referenceStrategy: "",
    negativePrompt: "",
    missingInfoPolicy: "",
    updatedAt: "2026-05-12T00:00:00.000Z",
  },
};

describe("buildContextBudget", () => {
  it("keeps Brand Kit rules when a large canvas exhausts the context budget", () => {
    const shapes = Array.from({ length: 80 }, (_, index) => ({
      id: `shape:text-${index}`,
      type: "text",
      x: index * 10,
      y: index * 10,
      w: 300,
      h: 80,
      props: { text: `Canvas copy ${index} ${"x".repeat(160)}` },
    }));
    const budget = buildContextBudget({
      canvasContext: {
        shapes,
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
      },
      brandContext,
      maxContextChars: 12_000,
    });

    expect(budget.telemetry.truncated).toBe(true);
    expect(budget.text).toContain("## Brand Context");
    expect(budget.text).toContain("- Audience: Independent beauty founders");
    expect(budget.text).toContain("- Typography: Inter;");
    expect(budget.text).toContain("[Context truncated to budget]");
  });
});
