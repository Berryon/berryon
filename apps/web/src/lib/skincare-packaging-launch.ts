import { skincarePackagingCase } from "../../marketing/data/locales/skincare-packaging-design";
import { marketingAssetUrl } from "../../marketing/lib/marketing-assets";
import { createDefaultGenerationParams, createPendingGenerationDraft } from "./generation-params";

export const SKINCARE_PACKAGING_TRIAL_URL = "/canvas/new?example=skincare-packaging-design";

export function createSkincarePackagingTrialDraft() {
  return {
    ...createPendingGenerationDraft(
      skincarePackagingCase.starterPrompt,
      createDefaultGenerationParams(),
      { referenceImages: [marketingAssetUrl(skincarePackagingCase.source.src)] },
    ),
    autoSubmit: false,
  };
}
