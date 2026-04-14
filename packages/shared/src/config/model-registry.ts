/**
 * Model capability registry.
 * This file is the single source of truth for what each model can do.
 * It does not define user-facing credit prices.
 */

import type {
  AIModel,
  AspectRatio,
  ImageSize,
  VideoAspectRatio,
  VideoModel,
} from "../schemas/ai-image";

export type AIProvider = "vertex" | "fal";

export interface ImageModelConfig {
  id: AIModel;
  name: string;
  description: string;
  provider: AIProvider;
  maxImages: number;
  supportsN: boolean;
  supportedSizes: ImageSize[];
  supportedAspectRatios: AspectRatio[];
}

export interface VideoModelConfig {
  id: VideoModel;
  name: string;
  description: string;
  provider: AIProvider;
  supportedDurations: number[];
  supportedAspectRatios: VideoAspectRatio[];
}

export const IMAGE_MODEL_REGISTRY: Record<AIModel, ImageModelConfig> = {
  "nano-banana-2": {
    id: "nano-banana-2",
    name: "Nano Banana 2",
    description: "快速生成，适合快速迭代",
    provider: "fal",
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
    maxImages: 4,
    supportsN: true,
    // fal.ai constraint: total pixels 2560x1440 ~ 4096x4096, or each side 1920~4096.
    // Fixed at 2K — dimensions computed to satisfy total-pixel constraint.
    supportedSizes: ["2K"],
    supportedAspectRatios: ["1:1", "3:2", "2:3", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"],
  },
  "seedream-5-lite": {
    id: "seedream-5-lite",
    name: "SeedDream 5 Lite",
    description: "新一代高质量图像生成",
    provider: "fal",
    maxImages: 4,
    supportsN: true,
    // fal.ai constraint: total pixels 2560x1440 ~ 3072x3072.
    // 2K = ~lower bound target, 3K = ~upper bound target.
    supportedSizes: ["2K", "3K"],
    supportedAspectRatios: ["1:1", "3:2", "2:3", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"],
  },
  "flux-2-pro": {
    id: "flux-2-pro",
    name: "Flux 2 Pro",
    description: "高质量图像生成",
    provider: "fal",
    maxImages: 1,
    supportsN: false,
    supportedSizes: ["1K", "2K"],
    supportedAspectRatios: ["1:1", "3:2", "2:3", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"],
  },
  "gpt-image-1.5": {
    id: "gpt-image-1.5",
    name: "GPT Image 1.5",
    description: "OpenAI GPT image generation with quality tiers",
    provider: "fal",
    maxImages: 1,
    supportsN: false,
    supportedSizes: ["1K", "2K", "4K"],
    supportedAspectRatios: ["1:1", "3:2", "2:3", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"],
  },
};

export const VIDEO_MODEL_REGISTRY: Record<VideoModel, VideoModelConfig> = {
  "veo-3.1-fast-generate-preview": {
    id: "veo-3.1-fast-generate-preview",
    name: "Veo Fast",
    description: "快速生成",
    provider: "vertex",
    supportedDurations: [4, 6, 8],
    supportedAspectRatios: ["16:9", "9:16"],
  },
  "veo-3.1-generate-preview": {
    id: "veo-3.1-generate-preview",
    name: "Veo",
    description: "高质量视频生成",
    provider: "vertex",
    supportedDurations: [4, 6, 8],
    supportedAspectRatios: ["16:9", "9:16"],
  },
  "kling-v3-pro": {
    id: "kling-v3-pro",
    name: "Kling 3.0 Pro",
    description: "高质量视频生成，支持原生音频",
    provider: "fal",
    supportedDurations: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    supportedAspectRatios: ["16:9", "9:16", "1:1"],
  },
  "seedance-v1.5-pro": {
    id: "seedance-v1.5-pro",
    name: "SeedDance 1.5 Pro",
    description: "高质量视频生成，支持原生音频",
    provider: "fal",
    supportedDurations: [4, 5, 6, 7, 8, 9, 10, 11, 12],
    supportedAspectRatios: ["16:9", "9:16", "1:1"],
  },
};
