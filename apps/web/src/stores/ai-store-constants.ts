import type { AspectRatio, ImageSize, VideoAspectRatio, VideoResolution } from "@repo/shared";
import {
  DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION,
  getImageModelConfig,
  getVideoModelConfig,
  IMAGE_MODEL_LIST,
  type ImageModelConfig,
  VIDEO_MODEL_LIST,
  type VideoModelConfig,
} from "@repo/shared";
import { env } from "@/env";

export type ImageModel = ImageModelConfig;
export type VideoModelOption = VideoModelConfig;

export const IMAGE_MODELS = IMAGE_MODEL_LIST;
export const VIDEO_MODELS = VIDEO_MODEL_LIST;
export const DEFAULT_MODEL = getImageModelConfig(
  env.VITE_SELF_HOST_MODE ? "nano-banana-2" : "nano-banana-3",
);
export const DEFAULT_VIDEO_MODEL = env.VITE_SELF_HOST_MODE
  ? getVideoModelConfig("kling-v3-pro")
  : VIDEO_MODELS[0];

export const ASPECT_RATIOS: readonly { value: AspectRatio; label: string; description: string }[] =
  [
    { value: "auto", label: "Auto", description: "Auto" },
    { value: "1:1", label: "1:1", description: "Square" },
    { value: "3:2", label: "3:2", description: "Landscape photo" },
    { value: "2:3", label: "2:3", description: "Portrait photo" },
    { value: "4:3", label: "4:3", description: "Standard" },
    { value: "3:4", label: "3:4", description: "Portrait standard" },
    { value: "5:4", label: "5:4", description: "Landscape frame" },
    { value: "4:5", label: "4:5", description: "Instagram" },
    { value: "16:9", label: "16:9", description: "Widescreen" },
    { value: "9:16", label: "9:16", description: "Mobile portrait" },
    { value: "21:9", label: "21:9", description: "Ultra-wide" },
    { value: "1:4", label: "1:4", description: "Vertical banner" },
    { value: "4:1", label: "4:1", description: "Wide banner" },
    { value: "1:8", label: "1:8", description: "Tall strip" },
    { value: "8:1", label: "8:1", description: "Panoramic strip" },
  ];

export const DEFAULT_ASPECT_RATIO: AspectRatio = "1:1";

export const IMAGE_SIZES: readonly { value: ImageSize; label: string; description: string }[] = [
  { value: "0.5K", label: "0.5K", description: "512px draft" },
  { value: "1K", label: "1K", description: "1024px standard" },
  { value: "2K", label: "2K", description: "2048px high resolution" },
  { value: "4K", label: "4K", description: "4096px ultra resolution" },
  { value: "8K", label: "8K", description: "8192px native 8K" },
];

export const DEFAULT_IMAGE_SIZE: ImageSize = "1K";
export const DEFAULT_NUMBER_OF_IMAGES = 1;

/** Default width for GPT Image 2.5 (a multiple of 16, satisfies all constraints). */
export const DEFAULT_GPT2_WIDTH = 1024;
/** Default height for GPT Image 2.5. */
export const DEFAULT_GPT2_HEIGHT = 1024;

export type MediaMode = "image" | "video";

export const VIDEO_ASPECT_RATIOS: readonly {
  value: VideoAspectRatio;
  label: string;
  description: string;
}[] = [
  { value: "auto", label: "Auto", description: "Auto" },
  { value: "21:9", label: "21:9", description: "Ultra-wide" },
  { value: "16:9", label: "16:9", description: "Landscape" },
  { value: "9:16", label: "9:16", description: "Portrait" },
  { value: "1:1", label: "1:1", description: "Square" },
  { value: "4:3", label: "4:3", description: "Standard" },
  { value: "3:4", label: "3:4", description: "Portrait standard" },
  { value: "3:2", label: "3:2", description: "Landscape photo" },
  { value: "2:3", label: "2:3", description: "Portrait photo" },
];

export const DEFAULT_VIDEO_ASPECT_RATIO: VideoAspectRatio = "9:16";
export const DEFAULT_VIDEO_DURATION = env.VITE_SELF_HOST_MODE
  ? 5
  : DEFAULT_VIDEO_MODEL.supportedDurations[0];
export const VIDEO_RESOLUTIONS: readonly {
  value: VideoResolution;
  label: string;
  description: string;
}[] = [
  { value: "480p", label: "480p", description: "Draft" },
  { value: "720p", label: "720p", description: "HD" },
  { value: "768p", label: "768p", description: "768P" },
  { value: "1080p", label: "1080p", description: "Full HD" },
  { value: "2k", label: "2K", description: "2K" },
  { value: "4k", label: "4K", description: "4K" },
];
export const DEFAULT_VIDEO_RESOLUTION: VideoResolution = DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION;

export type EditMode = "normal" | "inpaint" | "outpaint";
