import { skincarePackagingCase } from "../../marketing/data/locales/skincare-packaging-design";
import { marketingAssetUrl } from "../../marketing/lib/marketing-assets";
import { createDefaultGenerationParams, createPendingGenerationDraft } from "./generation-params";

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
