/**
 * Backward-compatible model helpers.
 * Capability data lives in model-registry, and pricing is delegated to quote helpers.
 */

import { quoteImageCredits, quoteVideoCredits } from "../lib/quote-credits";
import type { AIModel, ImageSize, VideoModel, VideoResolution } from "../schemas/ai-image";
import {
  type AIProvider,
  IMAGE_MODEL_REGISTRY,
  type ImageModelConfig,
  VIDEO_MODEL_REGISTRY,
  type VideoModelConfig,
} from "./model-registry";
import { findToolModel } from "./tool-model-registry";

export type { AIProvider, ImageModelConfig, VideoModelConfig } from "./model-registry";

export const IMAGE_MODELS = IMAGE_MODEL_REGISTRY;
export const VIDEO_MODELS = VIDEO_MODEL_REGISTRY;

export function getImageModelConfig(id: AIModel): ImageModelConfig {
  return IMAGE_MODELS[id];
}

/**
 * Look up the provider for a model ID across ALL registries (image, video, tool).
 * Returns undefined when the ID is unknown — callers must treat this as a hard
 * error rather than silently defaulting to a provider. This is the single
 * source of truth for routing decisions.
 */
export function findProviderForModel(modelId: string): AIProvider | undefined {
  const imageModel = IMAGE_MODELS[modelId as AIModel];
  if (imageModel) return imageModel.provider;
  const videoModel = VIDEO_MODELS[modelId as VideoModel];
  if (videoModel) return videoModel.provider;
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
      `Unknown model ID "${modelId}" — not registered in IMAGE_MODEL_REGISTRY, VIDEO_MODEL_REGISTRY, or TOOL_MODEL_REGISTRY. Register it before use.`,
    );
  }
  return provider;
}

export function getVideoModelConfig(id: VideoModel): VideoModelConfig {
  return VIDEO_MODELS[id];
}

export function calculateImageCredits(
  modelId: AIModel,
  imageSize: ImageSize = "1K",
  numberOfImages = 1,
): number {
  return quoteImageCredits({ modelId, imageSize, numberOfImages }).finalCredits;
}

export function calculateVideoCredits(
  modelId: VideoModel,
  duration = 5,
  resolution?: VideoResolution,
): number {
  return quoteVideoCredits({ modelId, duration, resolution }).finalCredits;
}

export const IMAGE_MODEL_LIST: ImageModelConfig[] = Object.values(IMAGE_MODELS);
export const VIDEO_MODEL_LIST: VideoModelConfig[] = Object.values(VIDEO_MODELS);
