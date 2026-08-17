import { type AIProvider, getProviderForModel } from "@repo/shared";
import type { IAIService } from "../services/types";
import type { GenerateImageParams } from "./generation-types";

type ImageRoutingParams = Pick<GenerateImageParams, "model" | "numberOfImages" | "referenceImages">;

type ProviderRoutingParams = {
  taskType: string;
  providerModel: string;
  request?: ImageRoutingParams;
};

export type ProviderAvailabilityService = Pick<IAIService, "canExecuteModel"> & {
  canExecuteProvider?: (provider: AIProvider) => boolean;
};

export function shouldUseFalForSeedream45(params: ImageRoutingParams): boolean {
  return params.model === "seedream-4.5";
}

export function getImageRequestProvider(
  params: ImageRoutingParams,
  registeredProvider: AIProvider,
): AIProvider {
  return shouldUseFalForSeedream45(params) ? "fal" : registeredProvider;
}

export function getGenerationTaskProvider(params: ProviderRoutingParams): {
  provider: AIProvider;
  registeredProvider: AIProvider;
} {
  const registeredProvider =
    params.taskType === "image_upscale" ||
    params.taskType === "image_background_remove" ||
    params.taskType === "image_decompose" ||
    params.taskType === "image_expand"
      ? "fal"
      : getProviderForModel(params.providerModel);
  const provider =
    params.taskType === "image_generate" && params.request
      ? getImageRequestProvider(params.request, registeredProvider)
      : registeredProvider;

  return { provider, registeredProvider };
}

export function canExecuteGenerationTaskProvider(
  aiService: ProviderAvailabilityService,
  params: { provider: AIProvider; registeredProvider: AIProvider; providerModel: string },
): boolean {
  if (params.provider === params.registeredProvider) {
    return aiService.canExecuteModel(params.providerModel);
  }

  return aiService.canExecuteProvider?.(params.provider) ?? false;
}
