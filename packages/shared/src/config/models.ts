/**
 * Backward-compatible model helpers.
 * Capability data lives in model-registry, and pricing is delegated to quote helpers.
 */

import type { AIModel, ImageSize, VideoModel } from "../schemas/ai-image";
import {
  IMAGE_MODEL_REGISTRY,
  VIDEO_MODEL_REGISTRY,
  type AIProvider,
  type ImageModelConfig,
  type VideoModelConfig,
} from "./model-registry";
import { quoteImageCredits, quoteVideoCredits } from "../lib/quote-credits";

export { type AIProvider, type ImageModelConfig, type VideoModelConfig } from "./model-registry";

export const IMAGE_MODELS = IMAGE_MODEL_REGISTRY;
export const VIDEO_MODELS = VIDEO_MODEL_REGISTRY;

export function getImageModelConfig(id: AIModel): ImageModelConfig {
  return IMAGE_MODELS[id];
}

export function getProviderForModel(modelId: string): AIProvider {
  const imageModel = IMAGE_MODELS[modelId as AIModel];
  if (imageModel) return imageModel.provider;
  const videoModel = VIDEO_MODELS[modelId as VideoModel];
  if (videoModel) return videoModel.provider;
  return "vertex";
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

export function calculateVideoCredits(modelId: VideoModel, duration = 5): number {
  return quoteVideoCredits({ modelId, duration }).finalCredits;
}

export const IMAGE_MODEL_LIST: ImageModelConfig[] = Object.values(IMAGE_MODELS);
export const VIDEO_MODEL_LIST: VideoModelConfig[] = Object.values(VIDEO_MODELS);
