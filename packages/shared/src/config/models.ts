/**
 * Backward-compatible model helpers.
 * Capability data lives in model-registry, and pricing is delegated to quote helpers.
 */

import type {
  AIModel,
  BuiltInVideoModel,
  CatalogVideoModelId,
  VideoModel,
} from "../schemas/ai-image";
import { isCatalogVideoModelId } from "../schemas/video-model-catalog";
import {
  type AIProvider,
  IMAGE_MODEL_REGISTRY,
  type ImageModelConfig,
  VIDEO_MODEL_REGISTRY,
  type VideoModelConfig,
} from "./model-registry";
import { findToolModel } from "./tool-model-registry";
import {
  catalogVideoModelToConfig,
  isCatalogVideoModelAvailable,
  listAvailableCatalogVideoModels,
  resolveCatalogVideoModel,
  unavailableCatalogVideoModelConfig,
} from "./video-model-catalog";

export type { AIProvider, ImageModelConfig, VideoModelConfig } from "./model-registry";

export const IMAGE_MODELS = IMAGE_MODEL_REGISTRY;
export const VIDEO_MODELS = VIDEO_MODEL_REGISTRY;

export function getImageModelConfig(id: AIModel): ImageModelConfig {
  return IMAGE_MODELS[id];
}

function isBuiltInVideoModelId(id: string): id is BuiltInVideoModel {
  return Object.hasOwn(VIDEO_MODEL_REGISTRY, id);
}

/**
 * Look up the provider for a model ID across ALL registries (image, video, tool).
 * Returns undefined when the ID is unknown — callers must treat this as a hard
 * error rather than silently defaulting to a provider. This is the single
 * source of truth for routing decisions.
 */
export function findProviderForModel(modelId: string): AIProvider | undefined {
  if (typeof modelId !== "string") return undefined;
  if (Object.hasOwn(IMAGE_MODEL_REGISTRY, modelId)) {
    return IMAGE_MODEL_REGISTRY[modelId as AIModel].provider;
  }
  if (isBuiltInVideoModelId(modelId)) {
    return VIDEO_MODEL_REGISTRY[modelId].provider;
  }
  if (isCatalogVideoModelId(modelId)) {
    return isCatalogVideoModelAvailable(modelId) ? "apimart" : undefined;
  }
  const toolModel = findToolModel(modelId);
  if (toolModel) return toolModel.provider;
  return undefined;
}

/**
 * Strict variant: throws on unknown model IDs.
 * Use this at the boundaries (task submission, service routing) where a
 * missing registration is a programmer error that must fail loudly, not
 * silently fall back to a random provider.
 */
export function getProviderForModel(modelId: string): AIProvider {
  const provider = findProviderForModel(modelId);
  if (!provider) {
    throw new Error(
      `Unknown model ID "${modelId}": not registered in IMAGE_MODEL_REGISTRY, VIDEO_MODEL_REGISTRY, or TOOL_MODEL_REGISTRY. Register it before use.`,
    );
  }
  return provider;
}

export function getVideoModelConfig(id: VideoModel): VideoModelConfig;
export function getVideoModelConfig(id: string): VideoModelConfig | undefined;
export function getVideoModelConfig(id: VideoModel | string): VideoModelConfig | undefined {
  if (isBuiltInVideoModelId(id)) return VIDEO_MODEL_REGISTRY[id];
  if (isCatalogVideoModelId(id)) {
    const catalogId = id as CatalogVideoModelId;
    const resolved = resolveCatalogVideoModel(catalogId);
    if (resolved?.available) return catalogVideoModelToConfig(resolved.model);
    return unavailableCatalogVideoModelConfig(
      catalogId,
      resolved?.available === false ? resolved.model.name : undefined,
    );
  }
  return undefined;
}

const activeCatalogVideoModels = () => listAvailableCatalogVideoModels();

export function getAvailableVideoModels(): VideoModelConfig[] {
  return [...VIDEO_MODEL_LIST, ...activeCatalogVideoModels().map(catalogVideoModelToConfig)];
}

export function isAvailableVideoModel(id: string): boolean {
  if (typeof id !== "string") return false;
  if (isBuiltInVideoModelId(id)) return !VIDEO_MODEL_REGISTRY[id].retired;
  return isCatalogVideoModelId(id) && isCatalogVideoModelAvailable(id);
}

export function isRetiredModel(id: string): boolean {
  if (isBuiltInVideoModelId(id)) return VIDEO_MODEL_REGISTRY[id].retired === true;
  return Object.hasOwn(IMAGE_MODELS, id) && IMAGE_MODELS[id as AIModel].retired === true;
}

export const IMAGE_MODEL_LIST: ImageModelConfig[] = Object.values(IMAGE_MODELS).filter(
  (model) => !model.retired,
);
export const VIDEO_MODEL_LIST: VideoModelConfig[] = Object.values(VIDEO_MODELS).filter(
  (model) => !model.retired,
);
