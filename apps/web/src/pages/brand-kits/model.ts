import {
  type BrandBrief,
  type BrandKitContent,
  type BrandKitDetail,
  brandKitContentSchema,
} from "@repo/shared";
import { env } from "@/env";
import { createDraftBrandBrief, normalizeBrandBrief } from "@/lib/brand-brief";
import { marketingAssetUrl } from "@/site/lib/marketing-assets";

export const BRAND_KIT_EDITOR_PROJECT_ID = "00000000-0000-4000-8000-000000000000";
export const BRAND_KIT_EXAMPLE_ID = "orbita";

const EXAMPLE_ASSET_ROOT = "/release-campaign/2026-08-brand-kits-agent-chat";

export function brandKitExampleAsset(file: string, selfHost = env.VITE_SELF_HOST_MODE) {
  const path = `${EXAMPLE_ASSET_ROOT}/${file}`;
  return selfHost ? marketingAssetUrl(path) : path;
}

export interface BrandKitExampleCopy {
  positioning: string;
  audience: string;
  styleSummary: string;
  logoNote: string;
  referenceNote: string;
  tone: string[];
}

export function createBrandKitExampleBrief(
  copy: BrandKitExampleCopy,
  assetBaseUrl: string,
  selfHost = env.VITE_SELF_HOST_MODE,
): BrandBrief {
  const draft = createBrandKitEditorBrief();
  const assetUrl = (file: string) =>
    new URL(brandKitExampleAsset(file, selfHost), assetBaseUrl).toString();

  return {
    ...draft,
    identity: {
      ...draft.identity,
      name: "ORBITA BOOKS",
      positioning: copy.positioning,
      audience: copy.audience,
    },
    visualDirection: {
      ...draft.visualDirection,
      styleSummary: copy.styleSummary,
      primaryColors: [
        { name: "Graphite", hex: "#171719" },
        { name: "Warm Ivory", hex: "#EEEAE1" },
      ],
      secondaryColors: [
        { name: "Cobalt", hex: "#2146C7" },
        { name: "Berry", hex: "#761532" },
        { name: "Soft Coral", hex: "#D66A59" },
      ],
      typography: {
        ...draft.visualDirection.typography,
        primaryFontId: "noto-sans-sc",
      },
    },
    voice: {
      ...draft.voice,
      tone: copy.tone,
    },
    references: [
      {
        id: "orbita-example-logo",
        type: "logo",
        url: assetUrl("brand-world-logo.svg"),
        note: copy.logoNote,
        useAsGenerationReference: true,
      },
      {
        id: "orbita-example-brand-world",
        type: "mood",
        url: assetUrl("brand-world-hero.webp"),
        note: copy.referenceNote,
        useAsGenerationReference: true,
      },
    ],
  };
}

export function createBrandKitEditorBrief(brandKit?: BrandKitDetail): BrandBrief {
  if (!brandKit) {
    return createDraftBrandBrief(BRAND_KIT_EDITOR_PROJECT_ID);
  }

  return {
    ...brandKit.content,
    projectId: BRAND_KIT_EDITOR_PROJECT_ID,
    brandKitId: brandKit.id,
    identity: {
      ...brandKit.content.identity,
      name: brandKit.name,
    },
  };
}

export function prepareBrandKitContent(brief: BrandBrief): BrandKitContent | null {
  if (!brief.identity.name.trim()) return null;

  const normalized = normalizeBrandBrief({
    ...brief,
    status: "ready",
    agentSummary: {
      ...brief.agentSummary,
      updatedAt: new Date().toISOString(),
    },
  });
  if (!normalized) return null;
  return brandKitContentSchema.parse(normalized);
}
