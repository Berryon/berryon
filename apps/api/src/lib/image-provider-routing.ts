import { type AIProvider, getProviderForModel } from "@repo/shared";
import type { IAIService } from "../services/types";
import type { GenerateImageParams } from "./gemini-ai";

type ImageRoutingParams = Pick<GenerateImageParams, "model" | "numberOfImages" | "referenceImages">;

type ProviderRoutingParams = {
  taskType: string;
  providerModel: string;
  request?: ImageRoutingParams;
};

export type ProviderAvailabilityService = Pick<IAIService, "canExecuteModel"> & {
  canExecuteProvider?: (provider: AIProvider) => boolean;
};

export function shouldUseFalForSeedream45TextOnlyMultiImage(params: ImageRoutingParams): boolean {
  return (
    params.model === "seedream-4.5" &&
    (params.numberOfImages ?? 1) > 1 &&
    !params.referenceImages?.length
  );
}

export function getImageRequestProvider(
  params: ImageRoutingParams,
  registeredProvider: AIProvider,
): AIProvider {
  return shouldUseFalForSeedream45TextOnlyMultiImage(params) ? "fal" : registeredProvider;
}

export function getGenerationTaskProvider(params: ProviderRoutingParams): {
  provider: AIProvider;
  registeredProvider: AIProvider;
} {
  const registeredProvider =
    params.taskType === "image_upscale" ||
    params.taskType === "image_background_remove" ||
    params.taskType === "image_decompose"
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
  const canExecuteProvider = aiService.canExecuteProvider?.(params.provider);
  return (
    canExecuteProvider ??
    (params.provider === params.registeredProvider &&
      aiService.canExecuteModel(params.providerModel))
  );
}
