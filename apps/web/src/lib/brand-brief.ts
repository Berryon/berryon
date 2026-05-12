import {
  type BrandBrief,
  type BrandColor,
  type BrandContext,
  brandBriefSchema,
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

export function createDraftBrandBrief(projectId: string): BrandBrief {
  return {
    version: 1,
    projectId,
    status: "draft",
    identity: {
      name: "",
      positioning: "",
      audience: "",
    },
    visualDirection: {
      keywords: [],
      styleSummary: "",
      primaryColors: [],
      secondaryColors: [],
      typography: {
        fontFamilies: [],
        personality: "",
        hierarchyNotes: "",
      },
    },
    references: [],
    constraints: {
      mustUse: [],
      avoid: [],
    },
    agentSummary: {
      promptPrefix: "",
      referenceStrategy: "",
      updatedAt: nowIso(),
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
    },
    visualDirection: {
      ...brief.visualDirection,
      keywords: cleanList(brief.visualDirection.keywords),
      styleSummary: brief.visualDirection.styleSummary.trim(),
      typography: {
        fontFamilies: brief.visualDirection.typography.fontFamilies
          ? cleanList(brief.visualDirection.typography.fontFamilies)
          : undefined,
        personality: brief.visualDirection.typography.personality.trim(),
        hierarchyNotes: brief.visualDirection.typography.hierarchyNotes?.trim(),
      },
    },
    references: brief.references.map((reference) => ({
      ...reference,
      note: reference.note?.trim(),
    })),
    constraints: {
      mustUse: brief.constraints.mustUse ? cleanList(brief.constraints.mustUse) : undefined,
      avoid: cleanList(brief.constraints.avoid),
    },
    agentSummary: {
      promptPrefix: stripEmbeddedImageData(brief.agentSummary.promptPrefix).trim(),
      referenceStrategy: stripEmbeddedImageData(brief.agentSummary.referenceStrategy).trim(),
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
  const colors = [...brief.visualDirection.primaryColors, ...brief.visualDirection.secondaryColors]
    .map((color: BrandColor) => `${color.name ? `${color.name} ` : ""}${color.hex}`)
    .join(", ");
  const avoid = brief.constraints.avoid.join(", ");
  return [
    `Brand context: ${brief.identity.name || "Unnamed brand"}.`,
    brief.identity.positioning ? `Positioning: ${brief.identity.positioning}.` : "",
    brief.visualDirection.styleSummary
      ? `Visual style: ${brief.visualDirection.styleSummary}.`
      : "",
    colors ? `Use color system: ${colors}.` : "",
    brief.visualDirection.typography.personality
      ? `Typography mood: ${brief.visualDirection.typography.personality}.`
      : "",
    avoid ? `Avoid: ${avoid}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function buildReferenceStrategy(brief: BrandBrief): string {
  const usableRefs = brief.references.filter((reference) => reference.useAsGenerationReference);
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
    colors: [...brief.visualDirection.primaryColors, ...brief.visualDirection.secondaryColors],
    typography: brief.visualDirection.typography,
    references: brief.references,
    mustUse: brief.constraints.mustUse ?? [],
    avoid: brief.constraints.avoid,
    agentSummary: {
      promptPrefix:
        stripEmbeddedImageData(brief.agentSummary.promptPrefix) || buildPromptPrefix(brief),
      referenceStrategy:
        stripEmbeddedImageData(brief.agentSummary.referenceStrategy) ||
        buildReferenceStrategy(brief),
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
