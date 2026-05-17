import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  type BrandBrief,
  type BrandColor,
  type BrandContext,
  brandBriefSchema,
} from "@repo/shared";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const BRAND_BRIEF_STORAGE_DIR = resolve(__dirname, "../../.local/brand-briefs");

export function getBrandBriefPath(projectId: string) {
  return resolve(BRAND_BRIEF_STORAGE_DIR, `${projectId}.json`);
}

export async function readBrandBrief(projectId: string) {
  try {
    const raw = await readFile(getBrandBriefPath(projectId), "utf8");
    return brandBriefSchema.parse(JSON.parse(raw));
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

export async function writeBrandBrief(projectId: string, brief: BrandBrief) {
  await mkdir(BRAND_BRIEF_STORAGE_DIR, { recursive: true });
  await writeFile(getBrandBriefPath(projectId), `${JSON.stringify(brief, null, 2)}\n`, "utf8");
}

export function buildBrandContextForAgent(brief: BrandBrief | null): BrandContext | null {
  if (brief?.status !== "ready") return null;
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
    references: brief.references,
    mustUse: brief.constraints.mustUse ?? [],
    avoid: brief.constraints.avoid,
    priorityRules: brief.constraints.priorityRules,
    agentSummary: {
      promptPrefix:
        stripEmbeddedImageData(brief.agentSummary.promptPrefix) || buildPromptPrefix(brief),
      referenceStrategy:
        stripEmbeddedImageData(brief.agentSummary.referenceStrategy) ||
        buildReferenceStrategy(brief),
      negativePrompt: stripEmbeddedImageData(brief.agentSummary.negativePrompt),
      missingInfoPolicy: brief.agentSummary.missingInfoPolicy,
      updatedAt: brief.agentSummary.updatedAt,
    },
  };
}

function buildPromptPrefix(brief: BrandBrief): string {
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

function buildReferenceStrategy(brief: BrandBrief): string {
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

function stripEmbeddedImageData(value: string) {
  return value.replace(/data:[^\s"'<>)]*;base64,[A-Za-z0-9+/=]+/gi, "[image reference]");
}
