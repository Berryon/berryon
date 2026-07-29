import { createDraftBrandBrief, normalizeBrandBrief } from "@/lib/brand-brief";
import {
  type BrandBrief,
  type BrandKitContent,
  type BrandKitDetail,
  brandKitContentSchema,
} from "@repo/shared";

export const BRAND_KIT_EDITOR_PROJECT_ID = "00000000-0000-4000-8000-000000000000";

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
