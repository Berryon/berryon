/**
 * Model configuration registry
 * Single source of truth for all AI model capabilities and constraints.
 * Used by both frontend (UI options, credits display) and backend (validation, billing, SDK calls).
 */

import type {
  AIModel,
  AspectRatio,
  ImageSize,
  VideoAspectRatio,
  VideoModel,
} from "../schemas/ai-image";

/** AI provider identifier */
export type AIProvider = "vertex" | "fal";

/** Image model configuration */
export interface ImageModelConfig {
  id: AIModel;
  name: string;
  description: string;
  /** AI provider that serves this model */
  provider: AIProvider;
  /** Base credits per image (at 1K resolution) */
  credits: number;
  /** Credits multiplier by imageSize, default 1. e.g. { "4K": 1.8 } */
  creditMultipliers?: Partial<Record<ImageSize, number>>;
  /** Maximum images per request */
  maxImages: number;
  /** Whether the SDK/provider supports the `n` parameter for batch generation */
  supportsN: boolean;
  supportedSizes: ImageSize[];
  supportedAspectRatios: AspectRatio[];
}

/** Video model configuration */
export interface VideoModelConfig {
  id: VideoModel;
  name: string;
  description: string;
  /** AI provider that serves this model */
  provider: AIProvider;
  credits: number;
  supportedDurations: number[];
  supportedAspectRatios: VideoAspectRatio[];
}

// ---------------------------------------------------------------------------
// Image Models
// ---------------------------------------------------------------------------

export const IMAGE_MODELS: Record<AIModel, ImageModelConfig> = {
  "nano-banana-2": {
    id: "nano-banana-2",
    name: "Nano Banana 2",
    description: "快速生成，适合快速迭代",
    provider: "fal",
    credits: 50,
    creditMultipliers: { "0.5K": 0.75, "2K": 1.5, "4K": 2 },
    maxImages: 4,
    supportsN: true,
    supportedSizes: ["0.5K", "1K", "2K", "4K"],
    supportedAspectRatios: [
      "auto",
      "1:1",
      "3:2",
      "2:3",
      "3:4",
      "4:3",
      "4:5",
      "5:4",
      "9:16",
      "16:9",
      "21:9",
    ],
  },
  "gemini-3-pro-image-preview": {
    id: "gemini-3-pro-image-preview",
    name: "Nanobanana Pro",
    description: "高质量图像生成",
    provider: "vertex",
    credits: 100,
    creditMultipliers: { "4K": 1.8 },
    maxImages: 1,
    supportsN: false,
    supportedSizes: ["1K", "2K", "4K"],
    supportedAspectRatios: [
      "1:1",
      "3:2",
      "2:3",
      "3:4",
      "4:3",
      "4:5",
      "5:4",
      "9:16",
      "16:9",
      "21:9",
    ],
  },
  "seedream-4.5": {
    id: "seedream-4.5",
    name: "SeedDream 4.5",
    description: "高质量图像生成",
    provider: "fal",
    credits: 80,
    maxImages: 4,
    supportsN: true,
    supportedSizes: ["1K", "2K"],
    supportedAspectRatios: ["1:1", "3:2", "2:3", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"],
  },
};

// ---------------------------------------------------------------------------
// Video Models
// ---------------------------------------------------------------------------

export const VIDEO_MODELS: Record<VideoModel, VideoModelConfig> = {
  "veo-3.1-fast-generate-preview": {
    id: "veo-3.1-fast-generate-preview",
    name: "Veo Fast",
    description: "快速生成",
    provider: "vertex",
    credits: 200,
    supportedDurations: [4, 6, 8],
    supportedAspectRatios: ["16:9", "9:16"],
  },
  "veo-3.1-generate-preview": {
    id: "veo-3.1-generate-preview",
    name: "Veo",
    description: "高质量视频生成",
    provider: "vertex",
    credits: 400,
    supportedDurations: [4, 6, 8],
    supportedAspectRatios: ["16:9", "9:16"],
  },
  "kling-v3-pro": {
    id: "kling-v3-pro",
    name: "Kling 3.0 Pro",
    description: "高质量视频生成，支持原生音频",
    provider: "fal",
    credits: 300,
    supportedDurations: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    supportedAspectRatios: ["16:9", "9:16", "1:1"],
  },
  "seedance-v1.5-pro": {
    id: "seedance-v1.5-pro",
    name: "SeedDance 1.5 Pro",
    description: "高质量视频生成，支持原生音频",
    provider: "fal",
    credits: 250,
    supportedDurations: [4, 5, 6, 7, 8, 9, 10, 11, 12],
    supportedAspectRatios: ["16:9", "9:16", "1:1"],
  },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function getImageModelConfig(id: AIModel): ImageModelConfig {
  return IMAGE_MODELS[id];
}

/** Get provider for a model ID (image or video) */
export function getProviderForModel(modelId: string): AIProvider {
  const imageModel = IMAGE_MODELS[modelId as AIModel];
  if (imageModel) return imageModel.provider;
  const videoModel = VIDEO_MODELS[modelId as VideoModel];
  if (videoModel) return videoModel.provider;
  return "vertex"; // default fallback
}

export function getVideoModelConfig(id: VideoModel): VideoModelConfig {
  return VIDEO_MODELS[id];
}

/** Calculate total credits for an image generation request */
export function calculateImageCredits(
  modelId: AIModel,
  imageSize: ImageSize = "1K",
  numberOfImages = 1,
): number {
  const config = IMAGE_MODELS[modelId];
  const multiplier = config.creditMultipliers?.[imageSize] ?? 1;
  return Math.round(config.credits * multiplier) * numberOfImages;
}

/** All image model configs as an ordered array (for UI iteration) */
export const IMAGE_MODEL_LIST: ImageModelConfig[] = Object.values(IMAGE_MODELS);

/** All video model configs as an ordered array (for UI iteration) */
export const VIDEO_MODEL_LIST: VideoModelConfig[] = Object.values(VIDEO_MODELS);
