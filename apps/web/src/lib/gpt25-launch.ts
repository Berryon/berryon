import { getImageModelConfig } from "@repo/shared";
import { gpt25Asset, gpt25Examples } from "../../marketing/data/gpt-image-25";
import { marketingAssetUrl } from "../../marketing/lib/marketing-assets";
import { createDefaultGenerationParams, createPendingGenerationDraft } from "./generation-params";

export const GPT25_TRIAL_URL = "/canvas/new?example=gpt-image-25";

export function createGpt25TrialDraft() {
  const example = gpt25Examples[0];
  return {
    ...createPendingGenerationDraft(
      example.prompt,
      {
        ...createDefaultGenerationParams(),
        currentModel: getImageModelConfig(example.model),
        aspectRatio: "1:1",
        quality: "medium",
        numberOfImages: 1,
      },
      { referenceImages: [marketingAssetUrl(gpt25Asset(example.before))] },
    ),
    autoSubmit: false,
  };
}
