import {
  DEFAULT_MODEL,
  DEFAULT_NUMBER_OF_IMAGES,
  DEFAULT_VIDEO_ASPECT_RATIO,
  DEFAULT_VIDEO_DURATION,
  DEFAULT_VIDEO_MODEL,
  DEFAULT_VIDEO_RESOLUTION,
  type ImageModel,
  type MediaMode,
  type VideoModelOption,
} from "@/stores/ai-store-constants";
import type {
  AspectRatio,
  ImageQuality,
  ImageSize,
  VideoAspectRatio,
  VideoResolution,
} from "@repo/shared";
import { validateGptImage2Dimensions } from "@repo/shared";

/**
 * Shared generation params used by the home composer and the canvas action bar.
 * Image and video fields coexist so switching media modes preserves the other
 * mode's last legal values.
 */
export interface GenerationParams {
  currentModel: ImageModel;
  currentVideoModel: VideoModelOption;
  mediaMode: MediaMode;
  aspectRatio: AspectRatio;
  videoAspectRatio: VideoAspectRatio;
  imageSize: ImageSize;
  numberOfImages: number;
  videoDuration: number;
  videoResolution: VideoResolution | undefined;
  quality?: ImageQuality;
  width?: number;
  height?: number;
}

export interface PendingGenerationDraft {
  prompt: string;
  params: GenerationParams;
}

export interface ImageParamsWish {
  aspectRatio?: AspectRatio;
  imageSize?: ImageSize;
  numberOfImages?: number;
  quality?: ImageQuality;
  width?: number;
  height?: number;
}

export interface VideoParamsWish {
  videoAspectRatio?: VideoAspectRatio;
  videoDuration?: number;
  videoResolution?: VideoResolution;
}

export function clampImageParamsForModel(
  model: ImageModel,
  wish: ImageParamsWish,
): {
  aspectRatio: AspectRatio;
  imageSize: ImageSize;
  numberOfImages: number;
  quality: ImageQuality | undefined;
  width: number | undefined;
  height: number | undefined;
} {
  const aspectRatio =
    wish.aspectRatio && model.supportedAspectRatios.includes(wish.aspectRatio)
      ? wish.aspectRatio
      : (model.supportedAspectRatios[0] as AspectRatio);

  const imageSize =
    wish.imageSize && model.supportedSizes.includes(wish.imageSize)
      ? wish.imageSize
      : (model.supportedSizes[0] as ImageSize);

  const rawN = wish.numberOfImages ?? DEFAULT_NUMBER_OF_IMAGES;
  const numberOfImages = model.supportsN ? Math.max(1, Math.min(rawN, model.maxImages)) : 1;
  const quality: ImageQuality | undefined = model.supportsQuality
    ? (wish.quality ?? "medium")
    : undefined;

  let width: number | undefined;
  let height: number | undefined;
  if (model.supportsCustomDimensions) {
    const wishW = wish.width ?? 1024;
    const wishH = wish.height ?? 1024;
    const ok = validateGptImage2Dimensions(wishW, wishH) === null;
    width = ok ? wishW : 1024;
    height = ok ? wishH : 1024;
  }

  return { aspectRatio, imageSize, numberOfImages, quality, width, height };
}

export function clampVideoParamsForModel(
  model: VideoModelOption,
  wish: VideoParamsWish,
): {
  videoAspectRatio: VideoAspectRatio;
  videoDuration: number;
  videoResolution: VideoResolution | undefined;
} {
  const videoAspectRatio =
    wish.videoAspectRatio && model.supportedAspectRatios.includes(wish.videoAspectRatio)
      ? wish.videoAspectRatio
      : (model.supportedAspectRatios[0] as VideoAspectRatio);

  const videoDuration =
    wish.videoDuration && model.supportedDurations.includes(wish.videoDuration)
      ? wish.videoDuration
      : model.supportedDurations[0];

  const supportedResolutions = model.supportedResolutions;
  let videoResolution: VideoResolution | undefined;
  if (supportedResolutions && supportedResolutions.length > 0) {
    if (wish.videoResolution && supportedResolutions.includes(wish.videoResolution)) {
      videoResolution = wish.videoResolution;
    } else if (supportedResolutions.includes(DEFAULT_VIDEO_RESOLUTION)) {
      videoResolution = DEFAULT_VIDEO_RESOLUTION;
    } else {
      videoResolution = supportedResolutions[0];
    }
  }

  return { videoAspectRatio, videoDuration, videoResolution };
}

export function createDefaultGenerationParams(): GenerationParams {
  const imageDefaults = clampImageParamsForModel(DEFAULT_MODEL, {});

  return {
    currentModel: DEFAULT_MODEL,
    currentVideoModel: DEFAULT_VIDEO_MODEL,
    mediaMode: "image",
    videoAspectRatio: DEFAULT_VIDEO_ASPECT_RATIO,
    videoDuration: DEFAULT_VIDEO_DURATION,
    videoResolution: DEFAULT_VIDEO_RESOLUTION,
    ...imageDefaults,
  };
}

export function getGenerationSettingsSummary(params: GenerationParams): string {
  if (params.mediaMode === "video") {
    const supportsMultipleDurations = params.currentVideoModel.supportedDurations.length > 1;
    const parts: string[] = [params.videoAspectRatio];
    if (params.currentVideoModel.supportedResolutions && params.videoResolution) {
      parts.push(params.videoResolution);
    }
    if (supportsMultipleDurations) {
      parts.push(`${params.videoDuration}s`);
    }
    return parts.join(" · ");
  }

  if (params.currentModel.supportsCustomDimensions) {
    const width = params.width ?? 1024;
    const height = params.height ?? 1024;
    return `${width}x${height}${params.numberOfImages > 1 ? ` x${params.numberOfImages}` : ""}`;
  }

  const sizePrefix = params.currentModel.supportedSizes.length > 1 ? `${params.imageSize} · ` : "";
  const countSuffix = params.numberOfImages > 1 ? ` x${params.numberOfImages}` : "";
  return `${sizePrefix}${params.aspectRatio}${countSuffix}`;
}

export function createPendingGenerationDraft(
  prompt: string,
  params: GenerationParams,
): PendingGenerationDraft {
  return {
    prompt: prompt.trim(),
    params: { ...params },
  };
}
