import { type AIProvider, getProviderForModel, isCatalogVideoModelId } from "@repo/shared";
import type { IAIService } from "../services/types";
import { canApimartExecuteModel as canApimartExecuteImageModel } from "./apimart-image-adapter";
import { getApimartImageRequestError } from "./apimart-image-model-configs";
import { canApimartMidjourneyExecuteModel } from "./apimart-midjourney-adapter";
import { canApimartExecuteVideoModel } from "./apimart-video-adapter";
import { canFalExecuteImageModel, canFalExecuteVideoModel } from "./fal-ai-utils";
import type { GenerateImageParams } from "./generation-types";
import {
  getActiveApimartCredentials,
  getActiveFalApiKey,
  preferPersonalFal,
} from "./media-byok-context";
import { isSelfHostMode } from "./self-host-mode";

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

function isImageTool(taskType: string): boolean {
  return taskType.startsWith("image_") && taskType !== "image_generate";
}

export function getGenerationTaskProvider(params: ProviderRoutingParams): {
  provider: AIProvider;
  registeredProvider: AIProvider;
} {
  const registeredProvider = isCatalogVideoModelId(params.providerModel)
    ? "apimart"
    : (params.taskType === "image_upscale" && params.providerModel !== "nano-banana-3") ||
        params.taskType === "image_angle" ||
        params.taskType === "image_background_remove" ||
        params.taskType === "image_vectorize" ||
        params.taskType === "image_expand"
      ? "fal"
      : getProviderForModel(params.providerModel);
  const provider =
    params.taskType === "image_generate" && params.request
      ? getImageRequestProvider(params.request, registeredProvider)
      : registeredProvider;

  if (
    !isSelfHostMode() ||
    isImageTool(params.taskType) ||
    (params.taskType === "video_edit" && params.providerModel === "happywan")
  ) {
    return { provider, registeredProvider };
  }

  const hasApimart = Boolean(getActiveApimartCredentials().apiKey);
  const hasFal = Boolean(getActiveFalApiKey());
  const canApimartHandle =
    params.providerModel === "gpt-image-2-official" ||
    canApimartExecuteImageModel(params.providerModel) ||
    canApimartMidjourneyExecuteModel(params.providerModel) ||
    canApimartExecuteVideoModel(params.providerModel);
  const canFalHandle =
    canFalExecuteImageModel(params.providerModel) ||
    canFalExecuteVideoModel(params.providerModel) ||
    registeredProvider === "fal";

  if (preferPersonalFal() && canFalHandle) return { provider: "fal", registeredProvider };
  if (hasFal && canFalHandle && params.request && getApimartImageRequestError(params.request)) {
    return { provider: "fal", registeredProvider };
  }
  if (hasApimart && canApimartHandle) {
    return { provider: "apimart", registeredProvider };
  }
  if (hasFal && canFalHandle) {
    return { provider: "fal", registeredProvider };
  }

  return { provider, registeredProvider };
}

export function canExecuteGenerationTaskProvider(
  aiService: ProviderAvailabilityService,
  params: {
    provider: AIProvider;
    registeredProvider: AIProvider;
    providerModel: string;
    taskType: string;
  },
): boolean {
  if (
    isSelfHostMode() &&
    (isImageTool(params.taskType) ||
      (params.taskType === "video_edit" && params.providerModel === "happywan")) &&
    aiService.canExecuteProvider
  ) {
    return (
      aiService.canExecuteProvider(params.provider) &&
      aiService.canExecuteModel(params.providerModel)
    );
  }
  if (params.provider === params.registeredProvider || isSelfHostMode()) {
    return aiService.canExecuteModel(params.providerModel);
  }

  return aiService.canExecuteProvider?.(params.provider) ?? false;
}
