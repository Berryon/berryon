import {
  type AIProvider,
  getAvailableVideoModels,
  getProviderForModel,
  IMAGE_MODEL_LIST,
  isCatalogVideoModelId,
} from "@repo/shared";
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

function canApimartHandleModel(model: string): boolean {
  return (
    model === "gpt-image-2-official" ||
    canApimartExecuteImageModel(model) ||
    canApimartMidjourneyExecuteModel(model) ||
    canApimartExecuteVideoModel(model)
  );
}

function canFalHandleModel(model: string, registeredProvider: AIProvider): boolean {
  return (
    canFalExecuteImageModel(model) || canFalExecuteVideoModel(model) || registeredProvider === "fal"
  );
}

export function supportsDesktopModel(model: string, providers: { fal: boolean; apimart: boolean }) {
  if (isCatalogVideoModelId(model)) return false;
  return (
    (providers.apimart && canApimartHandleModel(model)) ||
    (providers.fal && canFalHandleModel(model, getProviderForModel(model)))
  );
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
  const canApimartHandle = canApimartHandleModel(params.providerModel);
  const canFalHandle = canFalHandleModel(params.providerModel, registeredProvider);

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

type MediaRouting = {
  provider: AIProvider;
  registeredProvider: AIProvider;
  providerModel: string;
  taskType: string;
};

function mediaKeyProviders(
  model: string,
  registeredProvider: AIProvider,
  provider = registeredProvider,
): ("apimart" | "fal")[] {
  const providers: ("apimart" | "fal")[] = [];
  if (canApimartHandleModel(model)) providers.push("apimart");
  if (canFalHandleModel(model, registeredProvider)) providers.push("fal");
  return providers.length ? providers : [provider === "fal" ? "fal" : "apimart"];
}

export function getMediaModelProviders(): Record<string, ("apimart" | "fal")[]> {
  return Object.fromEntries(
    [...IMAGE_MODEL_LIST, ...getAvailableVideoModels()].map(({ id, provider }) => [
      id,
      mediaKeyProviders(id, provider),
    ]),
  );
}

export function getMissingMediaKey(params: MediaRouting): { provider?: "apimart" | "fal" } | null {
  if (!isSelfHostMode()) return null;
  const configured = {
    apimart: Boolean(getActiveApimartCredentials().apiKey),
    fal: Boolean(getActiveFalApiKey()),
  };
  const providers: ("apimart" | "fal")[] =
    isImageTool(params.taskType) ||
    (params.taskType === "video_edit" && params.providerModel === "happywan")
      ? [params.provider === "fal" ? "fal" : "apimart"]
      : mediaKeyProviders(params.providerModel, params.registeredProvider, params.provider);
  if (providers.some((provider) => configured[provider])) return null;
  return providers.length === 1 ? { provider: providers[0] } : {};
}

export function canExecuteGenerationTaskProvider(
  aiService: ProviderAvailabilityService,
  params: MediaRouting,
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
