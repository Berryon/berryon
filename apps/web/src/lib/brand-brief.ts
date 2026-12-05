import {
  type BrandBrief,
  type BrandColor,
  type BrandContext,
  type BrandKitExtraction,
  brandBriefSchema,
  buildBrandFontPrompt,
} from "@repo/shared";

function nowIso() {
  return new Date().toISOString();
}

function cleanList(values: string[]) {
  return values.map((value) => value.trim()).filter(Boolean);
}

function stripEmbeddedImageData(value: string) {
  return value.replace(/data:[^\s"'<>)]*;base64,[A-Za-z0-9+/=]+/gi, "[image reference]");
}

export type BrandBindingStatus = "checking" | "bound" | "unbound" | "error";

export function getBrandBindingStatus(
  isFetching: boolean,
  isError: boolean,
  brief: BrandBrief | null | undefined,
): BrandBindingStatus {
  if (isError) return "error";
  if (isFetching && brief === undefined) return "checking";
  return isReadyBrandBrief(brief) ? "bound" : "unbound";
}

export function shouldRedirectToBrandSetup(
  isFetching: boolean,
  isError: boolean,
  brief: BrandBrief | null | undefined,
) {
  return !isFetching && !isError && brief?.status === "draft";
}

export function createDraftBrandBrief(projectId: string): BrandBrief {
  return {
    version: 1,
    projectId,
    status: "draft",
    identity: {
      name: "",
      positioning: "",
      audience: "",
      personality: [],
    },
    visualDirection: {
      keywords: [],
      styleSummary: "",
      primaryColors: [],
      secondaryColors: [],
      neutralColors: [],
      typography: {
        primaryFontId: undefined,
        fontFamilies: [],
        personality: "",
        hierarchyNotes: "",
        headlineFont: "",
        bodyFont: "",
        numericFont: "",
      },
      graphicLanguage: {
        shapes: [],
        iconStyle: "",
        textureNotes: "",
        illustrationStyle: "",
      },
      layoutSystem: {
        preferredFormats: [],
        composition: "",
        density: "",
        logoPlacement: "",
      },
    },
    voice: {
      tone: [],
      commonWords: [],
      forbiddenWords: [],
      headlineStyle: "",
      ctaStyle: "",
    },
    references: [],
    constraints: {
      mustUse: [],
      avoid: [],
      priorityRules: [],
    },
    agentSummary: {
      promptPrefix: "",
      referenceStrategy: "",
      negativePrompt: "",
      missingInfoPolicy: "",
      updatedAt: nowIso(),
    },
  };
}

export function applyBrandKitExtraction(
  brief: BrandBrief,
  extraction: BrandKitExtraction,
): BrandBrief {
  const brandName = extraction.brandName?.trim();
  const guidelineText = extraction.guidelineText.trim();
  return {
    ...brief,
    identity: {
      ...brief.identity,
      name: brandName || brief.identity.name,
    },
    visualDirection: {
      ...brief.visualDirection,
      styleSummary: guidelineText || brief.visualDirection.styleSummary,
      primaryColors:
        extraction.primaryColors.length > 0
          ? extraction.primaryColors
          : brief.visualDirection.primaryColors,
      secondaryColors:
        extraction.supportingColors.length > 0
          ? extraction.supportingColors
          : brief.visualDirection.secondaryColors,
    },
  };
}

export function migrateBrandBrief(raw: unknown): BrandBrief | null {
  if (!raw || typeof raw !== "object") return null;
  if (!("version" in raw) || raw.version !== 1) return null;
  const result = brandBriefSchema.safeParse(raw);
  return result.success ? result.data : null;
}

export function normalizeBrandBrief(raw: unknown): BrandBrief | null {
  const brief = migrateBrandBrief(raw);
  if (!brief) return null;

  return {
    ...brief,
    identity: {
      name: brief.identity.name.trim(),
      positioning: brief.identity.positioning.trim(),
      audience: brief.identity.audience?.trim(),
      personality: cleanList(brief.identity.personality),
    },
    visualDirection: {
      ...brief.visualDirection,
      keywords: cleanList(brief.visualDirection.keywords),
      styleSummary: brief.visualDirection.styleSummary.trim(),
      neutralColors: brief.visualDirection.neutralColors,
      typography: {
        primaryFontId: brief.visualDirection.typography.primaryFontId,
        fontFamilies: brief.visualDirection.typography.fontFamilies
          ? cleanList(brief.visualDirection.typography.fontFamilies)
          : undefined,
        personality: brief.visualDirection.typography.personality.trim(),
        hierarchyNotes: brief.visualDirection.typography.hierarchyNotes?.trim(),
        headlineFont: brief.visualDirection.typography.headlineFont?.trim(),
        bodyFont: brief.visualDirection.typography.bodyFont?.trim(),
        numericFont: brief.visualDirection.typography.numericFont?.trim(),
      },
      graphicLanguage: {
        shapes: cleanList(brief.visualDirection.graphicLanguage.shapes),
        iconStyle: brief.visualDirection.graphicLanguage.iconStyle.trim(),
        textureNotes: brief.visualDirection.graphicLanguage.textureNotes.trim(),
        illustrationStyle: brief.visualDirection.graphicLanguage.illustrationStyle.trim(),
      },
      layoutSystem: {
        preferredFormats: cleanList(brief.visualDirection.layoutSystem.preferredFormats),
        composition: brief.visualDirection.layoutSystem.composition.trim(),
        density: brief.visualDirection.layoutSystem.density.trim(),
        logoPlacement: brief.visualDirection.layoutSystem.logoPlacement.trim(),
      },
    },
    voice: {
      tone: cleanList(brief.voice.tone),
      commonWords: cleanList(brief.voice.commonWords),
      forbiddenWords: cleanList(brief.voice.forbiddenWords),
      headlineStyle: brief.voice.headlineStyle.trim(),
      ctaStyle: brief.voice.ctaStyle.trim(),
    },
    references: brief.references.map((reference) => ({
      ...reference,
      note: reference.note?.trim(),
    })),
    constraints: {
      mustUse: brief.constraints.mustUse ? cleanList(brief.constraints.mustUse) : undefined,
      avoid: cleanList(brief.constraints.avoid),
      priorityRules: cleanList(brief.constraints.priorityRules),
    },
    agentSummary: {
      promptPrefix: stripEmbeddedImageData(brief.agentSummary.promptPrefix).trim(),
      referenceStrategy: stripEmbeddedImageData(brief.agentSummary.referenceStrategy).trim(),
      negativePrompt: stripEmbeddedImageData(brief.agentSummary.negativePrompt).trim(),
      missingInfoPolicy: brief.agentSummary.missingInfoPolicy.trim(),
      updatedAt: brief.agentSummary.updatedAt,
    },
  };
}

export function isReadyBrandBrief(
  brief: BrandBrief | null | undefined,
): brief is BrandBrief & { status: "ready" } {
  return brief?.status === "ready";
}

export function buildPromptPrefix(brief: BrandBrief): string {
  const colors = [
    ...brief.visualDirection.primaryColors,
    ...brief.visualDirection.secondaryColors,
    ...brief.visualDirection.neutralColors,
  ]
    .map((color: BrandColor) => `${color.name ? `${color.name} ` : ""}${color.hex}`)
    .join(", ");
  const avoid = brief.constraints.avoid.join(", ");
  const layout = brief.visualDirection.layoutSystem.composition;
  const voice = brief.voice.tone.join(", ");
  const graphic = [
    brief.visualDirection.graphicLanguage.iconStyle,
    brief.visualDirection.graphicLanguage.illustrationStyle,
  ]
    .filter(Boolean)
    .join(", ");
  return [
    `Brand context: ${brief.identity.name || "Unnamed brand"}.`,
    brief.identity.positioning ? `Positioning: ${brief.identity.positioning}.` : "",
    brief.visualDirection.styleSummary
      ? `Visual style: ${brief.visualDirection.styleSummary}.`
      : "",
    colors ? `Use color system: ${colors}.` : "",
    buildBrandFontPrompt(brief.visualDirection.typography),
    brief.visualDirection.typography.personality
      ? `Typography mood: ${brief.visualDirection.typography.personality}.`
      : "",
    layout ? `Layout system: ${layout}.` : "",
    graphic ? `Graphic language: ${graphic}.` : "",
    voice ? `Voice tone: ${voice}.` : "",
    avoid ? `Avoid: ${avoid}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function buildReferenceStrategy(brief: BrandBrief): string {
  const usableRefs = brief.references;
  if (usableRefs.length === 0) {
    return "";
  }
  return usableRefs
    .map((reference) => {
      const label = reference.note?.trim() || reference.type;
      return `${reference.type}: ${label}`;
    })
    .join("; ");
}

export function buildBrandContextForAgent(brief: BrandBrief | null): BrandContext | null {
  if (!isReadyBrandBrief(brief)) return null;
  return {
    brandName: brief.identity.name,
    positioning: brief.identity.positioning,
    audience: brief.identity.audience,
    keywords: brief.visualDirection.keywords,
    styleSummary: brief.visualDirection.styleSummary,
    colors: [
      ...brief.visualDirection.primaryColors,
      ...brief.visualDirection.secondaryColors,
      ...brief.visualDirection.neutralColors,
    ],
    typography: brief.visualDirection.typography,
    graphicLanguage: brief.visualDirection.graphicLanguage,
    layoutSystem: brief.visualDirection.layoutSystem,
    voice: brief.voice,
    references: brief.references.map((reference) => ({
      ...reference,
      useAsGenerationReference: true,
    })),
    mustUse: brief.constraints.mustUse ?? [],
    avoid: brief.constraints.avoid,
    priorityRules: brief.constraints.priorityRules,
    agentSummary: {
      promptPrefix: buildPromptPrefix(brief),
      referenceStrategy: buildReferenceStrategy(brief),
      negativePrompt: stripEmbeddedImageData(brief.agentSummary.negativePrompt),
      missingInfoPolicy: brief.agentSummary.missingInfoPolicy,
      updatedAt: brief.agentSummary.updatedAt,
    },
  };
}

export function mergeBrandPromptPrefix(prompt: string, context: BrandContext | null): string {
  const prefix = context?.agentSummary.promptPrefix.trim();
  if (!prefix) return prompt;
  if (prompt.includes(prefix)) return prompt;
  return `${prompt.trim()}\n\n${prefix}`;
}
