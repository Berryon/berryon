import {
  getAvailableVideoModels,
  getVideoModelConfig,
  isAvailableVideoModel,
  VIDEO_MODEL_LIST,
  type VideoModel,
  type VideoModelConfig,
} from "@repo/shared";
import { useMemo } from "react";
import { usePricingTariffVersion } from "./pricing-tariffs-client";

export function isVideoModelIdAvailable(modelId: string): boolean {
  try {
    return isAvailableVideoModel(modelId);
  } catch {
    return false;
  }
}

export function resolveVideoModelConfig(modelId: string): VideoModelConfig | undefined {
  try {
    return getVideoModelConfig(modelId as VideoModel) ?? undefined;
  } catch {
    return undefined;
  }
}

export function refreshVideoModelConfig(model: VideoModelConfig): VideoModelConfig {
  return resolveVideoModelConfig(model.id) ?? model;
}

export function hasAvailableVideoModelSelection(
  models: readonly Pick<VideoModelConfig, "id">[],
): boolean {
  return models.some((model) => isVideoModelIdAvailable(model.id));
}

export function listAvailableVideoModels(): VideoModelConfig[] {
  try {
    return getAvailableVideoModels();
  } catch {
    return VIDEO_MODEL_LIST;
  }
}

export function useAvailableVideoModels(): VideoModelConfig[] {
  const version = usePricingTariffVersion();
  return useMemo(() => {
    void version;
    return listAvailableVideoModels();
  }, [version]);
}

export function useFreshVideoModelConfig(model: VideoModelConfig): VideoModelConfig {
  const version = usePricingTariffVersion();
  return useMemo(() => {
    void version;
    return refreshVideoModelConfig(model);
  }, [model, version]);
}
