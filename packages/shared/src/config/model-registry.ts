/**
 * Model capability registry.
 * This file is the single source of truth for what each model can do.
 * It does not define user-facing prices.
 */

import {
  MUSE_VIDEO_2_ASPECT_RATIOS,
  MUSE_VIDEO_2_DEFAULT_DURATION,
  MUSE_VIDEO_2_DURATIONS,
  MUSE_VIDEO_2_MAX_REFERENCE_AUDIOS,
  MUSE_VIDEO_2_MAX_REFERENCE_IMAGES,
  MUSE_VIDEO_2_MAX_REFERENCE_TOTAL_SECONDS,
  MUSE_VIDEO_2_MAX_REFERENCE_VIDEOS,
  MUSE_VIDEO_2_MIN_REFERENCE_VIDEO_SECONDS,
  MUSE_VIDEO_2_PROMPT_MAX_LENGTH,
  MUSE_VIDEO_2_RESOLUTION,
} from "../lib/muse-video-2";
import { PIXVERSE_DURATIONS, PIXVERSE_RATIOS, PIXVERSE_RESOLUTIONS } from "../lib/pixverse-v7";
import type {
  AspectRatio,
  ImageSize,
  VideoAspectRatio,
  VideoResolution,
} from "../schemas/ai-image";
import type { AIModel, BuiltInVideoModel, VideoModel } from "../schemas/generation-model";
import { isCatalogVideoModelId } from "../schemas/video-model-catalog";
import { SEEDANCE_2_5_MODELS } from "./seedance-2-5";
import { resolveCatalogVideoModel } from "./video-model-catalog";

export type AIProvider = "fal" | "apimart";

export interface ImageModelConfig {
  retired?: boolean;
  id: AIModel;
  name: string;
  provider: AIProvider;
  maxImages: number;
  supportsN: boolean;
  maxReferenceImages?: number;
  publicMaxReferenceImages?: number;
  supportedSizes: ImageSize[];
  supportedAspectRatios: AspectRatio[];
  /**
   * When true, the UI surfaces a quality selector (low/medium/high) and the
   * route requires the `quality` field. Used by models with quality-tier
   * pricing (gpt-image-1.5, gpt-image-2).
   */
  supportsQuality?: boolean;
  /**
   * When true, the UI shows free W/H inputs + preset buttons instead of the
   * default resolution + aspect-ratio controls. The route requires `width`
   * and `height` on the request and runs validateGptImage2Dimensions.
   * Used by gpt-image-2.
   */
  supportsCustomDimensions?: boolean;
  /** Provider returns this many outputs regardless of the requested count. */
  fixedOutputCount?: number;
  supportsHd?: boolean;
  supportsRaw?: boolean;
  supportsReferenceStrength?: boolean;
  preservesReferenceDimensions?: boolean;
  /** Provider supports animated GIF output (text-to-image only). */
  supportsGif?: boolean;
  /** Provider supports native background transparency mode (auto / transparent / opaque). */
  supportsBackground?: boolean;
  /**
   * Kling Image 4.0 Long Image. One tall ecommerce or webpage image.
   * The UI must not offer aspect ratio, batch count, watermark, or 4K.
   */
  longImage?: boolean;
}

export interface VideoModelConfig {
  retired?: boolean;
  id: VideoModel;
  name: string;
  provider: AIProvider;
  supportedDurations: number[];
  supportedAspectRatios: VideoAspectRatio[];
  referenceModeAspectRatios?: VideoAspectRatio[];
  /** Optional aspect ratios specific to first/last-frame mode (e.g. MAGI-2 drops 21:9 and adds auto). */
  imageModeAspectRatios?: VideoAspectRatio[];
  supportedResolutions?: VideoResolution[];
  supportsVideoEdit?: boolean;
  supportsFirstFrame?: boolean;
  supportsStartEndFrames?: boolean;
  /** Provider exposes an audio on/off field for this model (VI05 audio switch). */
  supportsAudio?: boolean;
  maxReferenceImages?: number;
  /** Public marketing reference-image cap (defaults to min(maxReferenceImages, 2) when unset). */
  publicMaxReferenceImages?: number;
  maxReferenceVideos?: number;
  maxReferenceAudios?: number;
  maxReferenceTotalSeconds?: number;
  minReferenceClipSeconds?: number;
  maxReferenceClipSeconds?: number;
  /** Public prompt character cap (defaults to 6000). */
  promptMaxLength?: number;
  /** Used when a saved duration is not legal for the model. */
  defaultDuration?: number;
}

export const IMAGE_MODEL_REGISTRY: Record<AIModel, ImageModelConfig> = {
  "nano-banana-3": {
    id: "nano-banana-3",
    name: "Nano Banana 3",
    provider: "apimart",
    maxImages: 4,
    supportsN: true,
    maxReferenceImages: 14,
    publicMaxReferenceImages: 14,
    supportsBackground: true,
    supportedSizes: ["1K", "2K", "4K", "8K"],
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
      "1:4",
      "4:1",
      "1:8",
      "8:1",
    ],
  },
  "gpt-image-2": {
    id: "gpt-image-2",
    name: "GPT-Image-2",
    provider: "apimart",
    maxImages: 4,
    supportsN: true,
    // supportedSizes / supportedAspectRatios are vestigial for this model —
    // the settings panel swaps to <GptImageSizeInput> when
    // supportsCustomDimensions is true. Single-entry arrays keep legacy UI
    // code paths from rendering anything for this model.
    supportedSizes: ["1K"],
    supportedAspectRatios: ["1:1"],
    supportsQuality: true,
    supportsCustomDimensions: true,
  },
  "gpt-image-2.5-flare": {
    id: "gpt-image-2.5-flare",
    name: "GPT Image 2.5 Flare",
    provider: "apimart",
    maxImages: 4,
    supportsN: true,
    supportedSizes: ["1K"],
    supportedAspectRatios: ["1:1"],
    supportsQuality: true,
    supportsCustomDimensions: true,
  },
  "gpt-image-2.5-sunburst": {
    id: "gpt-image-2.5-sunburst",
    name: "GPT Image 2.5 Sunburst",
    provider: "apimart",
    maxImages: 4,
    supportsN: true,
    supportedSizes: ["1K"],
    supportedAspectRatios: ["1:1"],
    supportsQuality: true,
    supportsCustomDimensions: true,
  },
  // GPT Image 2.6 runs on APIMart (gpt-image-2.6-flare / gpt-image-2.6-sunburst).
  // It accepts 1-16 reference images, quality low/medium/high, custom W×H sizes
  // (multiples of 16, 655,360-8,294,400 px, max edge 3840, ratio <= 3:1), and
  // text-to-image GIF output (2-16 frames, sprite-sheet size limits). Product
  // batch cap stays 4 images. fal endpoints stay registered as an unused fallback.
  "gpt-image-2.6-flare": {
    id: "gpt-image-2.6-flare",
    name: "GPT Image 2.6 Flare",
    provider: "apimart",
    maxImages: 4,
    supportsN: true,
    maxReferenceImages: 16,
    supportedSizes: ["1K"],
    supportedAspectRatios: ["1:1"],
    supportsQuality: true,
    supportsCustomDimensions: true,
    supportsGif: true,
  },
  "gpt-image-2.6-sunburst": {
    id: "gpt-image-2.6-sunburst",
    name: "GPT Image 2.6 Sunburst",
    provider: "apimart",
    maxImages: 4,
    supportsN: true,
    maxReferenceImages: 16,
    supportedSizes: ["1K"],
    supportedAspectRatios: ["1:1"],
    supportsQuality: true,
    supportsCustomDimensions: true,
    supportsGif: true,
  },
  "nano-banana-2": {
    id: "nano-banana-2",
    name: "Nano Banana 2",
    provider: "apimart",
    maxImages: 1,
    supportsN: false,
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
      "1:4",
      "4:1",
      "1:8",
      "8:1",
    ],
  },
  "nano-banana-pro": {
    id: "nano-banana-pro",
    name: "Nanobanana Pro",
    provider: "apimart",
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
  "nano-banana-2.1": {
    id: "nano-banana-2.1",
    name: "Nano Banana 2.1",
    // APIMart still lists 2.1 as coming soon; use the available fal API.
    provider: "fal",
    maxImages: 1,
    supportsN: false,
    maxReferenceImages: 14,
    supportedSizes: ["1K", "2K", "4K"],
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
      "1:4",
      "4:1",
      "1:8",
      "8:1",
    ],
  },
  "seedream-4.5": {
    id: "seedream-4.5",
    maxReferenceImages: 10,
    name: "SeedDream 4.5",
    provider: "fal",
    maxImages: 4,
    supportsN: true,
    // APIMart does not support Berryon's Seedream 4.5 route; keep it on FAL.
    supportedSizes: ["2K"],
    supportedAspectRatios: ["1:1", "3:2", "2:3", "3:4", "4:3", "9:16", "16:9", "21:9"],
  },
  "seedream-5-lite": {
    id: "seedream-5-lite",
    name: "SeedDream 5 Lite",
    provider: "apimart",
    maxImages: 4,
    supportsN: true,
    // APIMart Seedream 5 Lite supports 2K and 3K.
    supportedSizes: ["2K", "3K"],
    supportedAspectRatios: ["1:1", "3:2", "2:3", "3:4", "4:3", "9:16", "16:9", "21:9"],
  },
  "seedream-5-pro": {
    id: "seedream-5-pro",
    name: "SeedDream 5 Pro",
    provider: "apimart",
    maxImages: 1,
    supportsN: false,
    maxReferenceImages: 10,
    supportedSizes: ["1K", "2K"],
    supportedAspectRatios: ["1:1", "3:2", "2:3", "3:4", "4:3", "9:16", "16:9", "21:9"],
  },
  "kling-v4-image": {
    id: "kling-v4-image",
    name: "Kling Image 4.0",
    provider: "apimart",
    maxImages: 4,
    supportsN: true,
    maxReferenceImages: 10,
    // APIMart exposes 2K, 4K and 8K; the product schema stops at 4K.
    supportedSizes: ["2K", "4K"],
    supportedAspectRatios: ["auto", "16:9", "9:16", "1:1", "4:3", "3:4", "3:2", "2:3", "21:9"],
  },
  "seedream-5.5": {
    id: "seedream-5.5",
    name: "SeedDream 5.5",
    provider: "apimart",
    maxImages: 1,
    supportsN: false,
    maxReferenceImages: 10,
    // Live APIMart probe on 2026-11-11 returned 1024x1024 for 1K and 2048x2048 for 2K.
    supportedSizes: ["1K", "2K"],
    supportedAspectRatios: ["1:1", "3:2", "2:3", "3:4", "4:3", "9:16", "16:9", "21:9"],
  },
  "flux-2-pro": {
    id: "flux-2-pro",
    name: "Flux 2 Pro",
    provider: "apimart",
    maxImages: 1,
    supportsN: false,
    maxReferenceImages: 8,
    supportedSizes: ["1K", "2K"],
    supportedAspectRatios: ["1:1", "3:2", "2:3", "3:4", "4:3", "9:16", "16:9"],
  },
  "flux-3-image": {
    id: "flux-3-image",
    name: "FLUX.3 Image",
    provider: "fal",
    maxImages: 1,
    supportsN: false,
    maxReferenceImages: 10,
    supportedSizes: ["1K"],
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
  "muse-image-2": {
    id: "muse-image-2",
    name: "Meta Muse Image 2",
    provider: "apimart",
    maxImages: 1,
    supportsN: false,
    maxReferenceImages: 10,
    publicMaxReferenceImages: 10,
    supportedSizes: ["1K", "2K"],
    supportedAspectRatios: [
      "auto",
      "1:1",
      "16:9",
      "9:16",
      "4:3",
      "3:4",
      "3:2",
      "2:3",
      "4:5",
      "5:4",
      "21:9",
    ],
  },
  "flux-3.1-image": {
    id: "flux-3.1-image",
    name: "FLUX 3.1 Image",
    provider: "apimart",
    maxImages: 1,
    supportsN: false,
    maxReferenceImages: 10,
    publicMaxReferenceImages: 10,
    supportedSizes: ["1K", "2K", "4K"],
    supportedAspectRatios: [
      "auto",
      "1:1",
      "16:9",
      "9:16",
      "4:3",
      "3:4",
      "3:2",
      "2:3",
      "4:5",
      "5:4",
      "21:9",
    ],
  },
  "flux-3.1-image-fast": {
    id: "flux-3.1-image-fast",
    name: "FLUX 3.1 Image Fast",
    provider: "apimart",
    maxImages: 1,
    supportsN: false,
    maxReferenceImages: 10,
    publicMaxReferenceImages: 10,
    supportedSizes: ["1K", "2K", "4K"],
    supportedAspectRatios: [
      "auto",
      "1:1",
      "16:9",
      "9:16",
      "4:3",
      "3:4",
      "3:2",
      "2:3",
      "4:5",
      "5:4",
      "21:9",
    ],
  },
  "flux-3-image-klein": {
    id: "flux-3-image-klein",
    name: "FLUX.3 Image Klein",
    provider: "apimart",
    maxImages: 1,
    supportsN: false,
    maxReferenceImages: 10,
    // APIMart also offers 768sq and 1.5k. Berryon image sizes do not include them.
    supportedSizes: ["1K", "2K", "4K"],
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
  "ideogram-4.5": {
    id: "ideogram-4.5",
    name: "Ideogram 4.5",
    provider: "fal",
    maxImages: 4,
    supportsN: true,
    maxReferenceImages: 5,
    preservesReferenceDimensions: true,
    supportsQuality: true,
    supportedSizes: ["1K", "2K"],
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
    ],
  },
  "gpt-image-1.5": {
    id: "gpt-image-1.5",
    retired: true,
    name: "GPT-Image-1.5",
    provider: "apimart",
    // APIMart official channel supports 1-4 per request; we mirror that.
    maxImages: 4,
    supportsN: true,
    // gpt-image only has one resolution tier (1024px); the 3 aspect-ratio
    // values are modeled as aspect ratios below. The single-entry array hides
    // the resolution picker in the UI (settings-panel checks length > 1).
    supportedSizes: ["1K"],
    // gpt-image's 3 APIMart official sizes: 1024x1024 / 1536x1024 / 1024x1536.
    supportedAspectRatios: ["1:1", "3:2", "2:3"],
    supportsQuality: true,
  },
  "midjourney-v8.2": {
    id: "midjourney-v8.2",
    name: "Midjourney 8.2",
    provider: "apimart",
    maxImages: 4,
    supportsN: false,
    fixedOutputCount: 4,
    supportedSizes: ["1K", "2K"],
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
    supportsHd: true,
    supportsRaw: true,
    supportsReferenceStrength: true,
  },
  "midjourney-v8.1": {
    id: "midjourney-v8.1",
    name: "Midjourney 8.1",
    provider: "apimart",
    maxImages: 4,
    supportsN: false,
    fixedOutputCount: 4,
    supportedSizes: ["1K", "2K"],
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
    supportsHd: true,
    supportsRaw: true,
    supportsReferenceStrength: true,
  },
  "midjourney-v7": {
    id: "midjourney-v7",
    name: "Midjourney 7",
    provider: "apimart",
    maxImages: 4,
    supportsN: false,
    fixedOutputCount: 4,
    supportedSizes: ["1K"],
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
    supportsHd: false,
    supportsRaw: true,
    supportsReferenceStrength: true,
  },
  // Kling Image 4.0 Long Image. Not the Kling 4.0 video model.
  // Height follows the content; 1K is 1024px wide and 2K is 2048px wide.
  "kling-v4-long-image": {
    id: "kling-v4-long-image",
    name: "Kling Image 4.0 Long Image",
    provider: "apimart",
    maxImages: 1,
    supportsN: false,
    maxReferenceImages: 3,
    supportedSizes: ["1K", "2K"],
    supportedAspectRatios: ["1:1"],
    longImage: true,
  },
};

export function resolveImageOutputCount(model: ImageModelConfig, requestedCount: number): number {
  return model.fixedOutputCount ?? requestedCount;
}

const seedance25 = SEEDANCE_2_5_MODELS["seedance-2.5"];
const seedance25Flash = SEEDANCE_2_5_MODELS["seedance-2-5-flash"];

export const VIDEO_MODEL_REGISTRY: Record<BuiltInVideoModel, VideoModelConfig> = {
  "veo-3.1-fast-generate-preview": {
    id: "veo-3.1-fast-generate-preview",
    name: "Veo Fast",
    provider: "apimart",
    supportedDurations: [4, 6, 8],
    supportedAspectRatios: ["16:9", "9:16"],
  },
  "veo-3.1-generate-preview": {
    id: "veo-3.1-generate-preview",
    name: "Veo",
    provider: "apimart",
    supportedDurations: [4, 6, 8],
    supportedAspectRatios: ["16:9", "9:16"],
  },
  "kling-v4.5-preview": {
    id: "kling-v4.5-preview",
    name: "Kling 4.5 Preview",
    provider: "apimart",
    supportedDurations: Array.from({ length: 43 }, (_, i) => i + 3),
    defaultDuration: 5,
    supportedAspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
    supportedResolutions: ["480p", "1080p"],
    supportsStartEndFrames: true,
    maxReferenceImages: 1,
    publicMaxReferenceImages: 0,
  },
  "kling-v3-pro": {
    id: "kling-v3-pro",
    name: "Kling 3.0 Pro",
    provider: "apimart",
    supportedDurations: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    supportedAspectRatios: ["16:9", "9:16", "1:1"],
  },
  "seedance-v1.5-pro": {
    id: "seedance-v1.5-pro",
    retired: true,
    name: "SeedDance 1.5 Pro",
    provider: "apimart",
    supportedDurations: [4, 5, 6, 7, 8, 9, 10, 11, 12],
    supportedAspectRatios: ["16:9", "9:16", "1:1"],
    supportsAudio: true,
  },
  "seedance-2.6": {
    id: "seedance-2.6",
    name: "Seedance 2.6",
    provider: "apimart",
    supportedDurations: [...seedance25.capabilities.supportedDurations],
    defaultDuration: 5,
    supportedAspectRatios: ["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
    supportedResolutions: ["720p", "1080p", "4k"],
    supportsStartEndFrames: true,
    supportsAudio: true,
    maxReferenceImages: 30,
    publicMaxReferenceImages: 30,
  },
  "pixverse-v7": {
    id: "pixverse-v7",
    name: "PixVerse V7",
    provider: "apimart",
    supportedDurations: PIXVERSE_DURATIONS,
    defaultDuration: 5,
    supportedAspectRatios: [...PIXVERSE_RATIOS],
    referenceModeAspectRatios: ["auto", ...PIXVERSE_RATIOS],
    supportedResolutions: [...PIXVERSE_RESOLUTIONS],
    supportsFirstFrame: true,
    supportsAudio: true,
    maxReferenceImages: 30,
    publicMaxReferenceImages: 30,
    promptMaxLength: 20000,
  },
  "seedance-2.6-flash": {
    id: "seedance-2.6-flash",
    name: "Seedance 2.6 Flash",
    provider: "apimart",
    supportedDurations: [...seedance25.capabilities.supportedDurations],
    defaultDuration: 5,
    supportedAspectRatios: ["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
    supportedResolutions: ["480p", "720p", "1080p"],
    supportsStartEndFrames: true,
    supportsAudio: true,
    maxReferenceImages: 10,
    publicMaxReferenceImages: 10,
  },
  "seedance-2.0": {
    id: "seedance-2.0",
    name: "Seedance 2.0",
    provider: "apimart",
    supportedDurations: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    supportedAspectRatios: ["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
    supportedResolutions: ["480p", "720p", "1080p"],
    supportsStartEndFrames: true,
    supportsAudio: true,
    maxReferenceImages: 9,
  },
  "seedance-2.5": {
    id: "seedance-2.5",
    name: seedance25.name,
    provider: seedance25.provider,
    supportedDurations: [...seedance25.capabilities.supportedDurations],
    supportedAspectRatios: [...seedance25.capabilities.supportedAspectRatios],
    supportedResolutions: [...seedance25.capabilities.supportedResolutions],
    supportsAudio: seedance25.capabilities.supportsAudio,
    maxReferenceImages: seedance25.capabilities.maxReferenceImages,
  },
  // APIMart rejects the dotted id `seedance-2.5-flash`. 1080p/2k/4k and draft are not valid.
  "seedance-2-5-flash": {
    id: "seedance-2-5-flash",
    name: seedance25Flash.name,
    provider: seedance25Flash.provider,
    supportedDurations: [...seedance25Flash.capabilities.supportedDurations],
    supportedAspectRatios: [...seedance25Flash.capabilities.supportedAspectRatios],
    supportedResolutions: [...seedance25Flash.capabilities.supportedResolutions],
    supportsAudio: seedance25Flash.capabilities.supportsAudio,
    maxReferenceImages: seedance25Flash.capabilities.maxReferenceImages,
  },
  "seedance-2.0-fast": {
    id: "seedance-2.0-fast",
    name: "Seedance 2.0 Fast",
    provider: "apimart",
    supportedDurations: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    supportedAspectRatios: ["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
    supportedResolutions: ["480p", "720p"],
    supportsStartEndFrames: true,
    supportsAudio: true,
    maxReferenceImages: 9,
  },
  "happy-horse": {
    id: "happy-horse",
    name: "Happy Horse",
    provider: "apimart",
    supportedDurations: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    supportedAspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4"],
    supportedResolutions: ["720p", "1080p"],
    supportsVideoEdit: true,
    maxReferenceImages: 9,
  },
  "minimax-h3": {
    id: "minimax-h3",
    name: "MiniMax H3",
    provider: "apimart",
    supportedDurations: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    supportedAspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
    supportedResolutions: ["2k", "768p"],
    supportsStartEndFrames: true,
    maxReferenceImages: 9,
  },
  "grok-imagine-video-1.5": {
    id: "grok-imagine-video-1.5",
    name: "Grok Imagine Video 1.5",
    provider: "apimart",
    supportedDurations: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    supportedAspectRatios: ["auto", "16:9", "9:16", "1:1", "4:3", "3:4", "3:2", "2:3"],
    supportedResolutions: ["480p", "720p", "1080p"],
    maxReferenceImages: 9,
  },
  // APIMart `magi-2`. 1080p only. Image-to-video drops 21:9 and may use auto;
  // that split is enforced in lib/magi-2.ts, not by this ratio list.
  "magi-2": {
    id: "magi-2",
    name: "MAGI-2",
    provider: "apimart",
    supportedDurations: Array.from({ length: 27 }, (_, index) => index + 4),
    defaultDuration: 5,
    supportedAspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
    imageModeAspectRatios: ["auto", "16:9", "9:16", "1:1", "4:3", "3:4"],
    supportedResolutions: ["1080p"],
    supportsStartEndFrames: true,
    supportsAudio: true,
    maxReferenceImages: 10,
    publicMaxReferenceImages: 10,
    maxReferenceVideos: 5,
    maxReferenceAudios: 5,
    maxReferenceTotalSeconds: 30,
    minReferenceClipSeconds: 2,
    maxReferenceClipSeconds: 30,
    promptMaxLength: 15_000,
  },
  // APIMart `happywan`: Alibaba HappyWan Standard (480p/720p/1080p, 2-45s, audio, frames & omni-references).
  happywan: {
    id: "happywan",
    name: "HappyWan",
    provider: "apimart",
    supportedDurations: Array.from({ length: 44 }, (_, index) => index + 2),
    defaultDuration: 5,
    supportedAspectRatios: ["auto", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
    supportedResolutions: ["480p", "720p", "1080p"],
    supportsStartEndFrames: true,
    supportsAudio: true,
    maxReferenceImages: 50,
    publicMaxReferenceImages: 10,
    maxReferenceVideos: 10,
    maxReferenceAudios: 10,
    maxReferenceTotalSeconds: 45,
    minReferenceClipSeconds: 2,
    maxReferenceClipSeconds: 45,
    promptMaxLength: 20_000,
  },
  // APIMart `happywan-prime`: Faster HappyWan tier with the same capabilities and parameters.
  "happywan-prime": {
    id: "happywan-prime",
    name: "HappyWan Prime",
    provider: "apimart",
    supportedDurations: Array.from({ length: 44 }, (_, index) => index + 2),
    defaultDuration: 5,
    supportedAspectRatios: ["auto", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
    supportedResolutions: ["480p", "720p", "1080p"],
    supportsStartEndFrames: true,
    supportsAudio: true,
    maxReferenceImages: 50,
    publicMaxReferenceImages: 10,
    maxReferenceVideos: 10,
    maxReferenceAudios: 10,
    maxReferenceTotalSeconds: 45,
    minReferenceClipSeconds: 2,
    maxReferenceClipSeconds: 45,
    promptMaxLength: 20_000,
  },
  "muse-video-2": {
    id: "muse-video-2",
    name: "Meta Muse Video 2",
    provider: "apimart",
    supportedDurations: MUSE_VIDEO_2_DURATIONS,
    defaultDuration: MUSE_VIDEO_2_DEFAULT_DURATION,
    supportedAspectRatios: [...MUSE_VIDEO_2_ASPECT_RATIOS],
    supportedResolutions: [MUSE_VIDEO_2_RESOLUTION],
    supportsFirstFrame: true,
    maxReferenceImages: MUSE_VIDEO_2_MAX_REFERENCE_IMAGES,
    publicMaxReferenceImages: MUSE_VIDEO_2_MAX_REFERENCE_IMAGES,
    maxReferenceVideos: MUSE_VIDEO_2_MAX_REFERENCE_VIDEOS,
    maxReferenceAudios: MUSE_VIDEO_2_MAX_REFERENCE_AUDIOS,
    minReferenceClipSeconds: MUSE_VIDEO_2_MIN_REFERENCE_VIDEO_SECONDS,
    maxReferenceClipSeconds: MUSE_VIDEO_2_MAX_REFERENCE_TOTAL_SECONDS,
    maxReferenceTotalSeconds: MUSE_VIDEO_2_MAX_REFERENCE_TOTAL_SECONDS,
    promptMaxLength: MUSE_VIDEO_2_PROMPT_MAX_LENGTH,
  },
  "muse-video-2-fast": {
    id: "muse-video-2-fast",
    name: "Muse Video 2 Fast",
    provider: "fal",
    supportedDurations: MUSE_VIDEO_2_DURATIONS,
    defaultDuration: MUSE_VIDEO_2_DEFAULT_DURATION,
    supportedAspectRatios: [...MUSE_VIDEO_2_ASPECT_RATIOS],
    supportedResolutions: [MUSE_VIDEO_2_RESOLUTION],
    supportsFirstFrame: true,
    maxReferenceImages: MUSE_VIDEO_2_MAX_REFERENCE_IMAGES,
    publicMaxReferenceImages: MUSE_VIDEO_2_MAX_REFERENCE_IMAGES,
    maxReferenceVideos: MUSE_VIDEO_2_MAX_REFERENCE_VIDEOS,
    maxReferenceAudios: MUSE_VIDEO_2_MAX_REFERENCE_AUDIOS,
    minReferenceClipSeconds: MUSE_VIDEO_2_MIN_REFERENCE_VIDEO_SECONDS,
    maxReferenceClipSeconds: MUSE_VIDEO_2_MAX_REFERENCE_TOTAL_SECONDS,
    maxReferenceTotalSeconds: MUSE_VIDEO_2_MAX_REFERENCE_TOTAL_SECONDS,
    promptMaxLength: MUSE_VIDEO_2_PROMPT_MAX_LENGTH,
  },
};

export type PublicVideoInputTab = "text" | "image" | "reference";

export function resolvePublicImageMaxReferenceImages(
  model: Pick<ImageModelConfig, "publicMaxReferenceImages">,
): number {
  return model.publicMaxReferenceImages ?? 1;
}

/** Effective reference-image cap for public marketing video endpoints. */
export function resolvePublicVideoMaxReferenceImages(
  model: Pick<VideoModelConfig, "maxReferenceImages" | "publicMaxReferenceImages">,
): number {
  if (typeof model.publicMaxReferenceImages === "number") {
    return Math.max(0, model.publicMaxReferenceImages);
  }
  const max = model.maxReferenceImages ?? 0;
  return max > 0 ? Math.min(max, 2) : 0;
}

/** Valid aspect ratios for the given video model and public input mode. */
export function resolveVideoAspectRatiosForMode(
  model: Pick<
    VideoModelConfig,
    "supportedAspectRatios" | "imageModeAspectRatios" | "referenceModeAspectRatios"
  >,
  mode: PublicVideoInputTab,
): VideoAspectRatio[] {
  if (mode === "reference" && model.referenceModeAspectRatios?.length)
    return model.referenceModeAspectRatios;
  if (mode === "image" && model.imageModeAspectRatios?.length) {
    return model.imageModeAspectRatios;
  }
  return model.supportedAspectRatios;
}

/** Supported public input tabs derived purely from a video model's capability metadata. */
export function resolvePublicVideoInputTabs(
  model: Pick<
    VideoModelConfig,
    | "supportsFirstFrame"
    | "supportsStartEndFrames"
    | "maxReferenceImages"
    | "publicMaxReferenceImages"
    | "maxReferenceVideos"
    | "maxReferenceAudios"
  >,
): PublicVideoInputTab[] {
  const tabs: PublicVideoInputTab[] = ["text"];
  if (model.supportsFirstFrame || model.supportsStartEndFrames) tabs.push("image");
  const hasReferences =
    resolvePublicVideoMaxReferenceImages(model) > 0 ||
    (model.maxReferenceVideos ?? 0) > 0 ||
    (model.maxReferenceAudios ?? 0) > 0;
  if (hasReferences) tabs.push("reference");
  return tabs;
}

/** supportedDurations is ascending. The range is inclusive; discrete lists are enforced separately. */
export function resolveVideoDuration(
  model: Pick<VideoModelConfig, "supportedDurations" | "defaultDuration">,
  duration?: number,
): number {
  if (duration && model.supportedDurations.includes(duration)) return duration;
  if (model.defaultDuration && model.supportedDurations.includes(model.defaultDuration)) {
    return model.defaultDuration;
  }
  return model.supportedDurations[0];
}

export function isVideoDurationInRange(model: VideoModel | string, duration: number): boolean {
  if (typeof model !== "string" || !Number.isInteger(duration)) return false;
  if (Object.hasOwn(VIDEO_MODEL_REGISTRY, model)) {
    const durations = VIDEO_MODEL_REGISTRY[model as BuiltInVideoModel].supportedDurations;
    if (!durations.length) return false;
    return duration >= durations[0] && duration <= durations[durations.length - 1];
  }
  if (!isCatalogVideoModelId(model)) return false;
  const resolved = resolveCatalogVideoModel(model);
  return resolved?.available === true && resolved.model.durations.includes(duration);
}
