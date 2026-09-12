import type {
  AspectRatio,
  ImageQuality,
  ImageSize,
  MidjourneyOptions,
  VideoAspectRatio,
  VideoInputMode,
  VideoResolution,
} from "@repo/shared";
import { resolveImageOutputCount, validateGptImage2Dimensions } from "@repo/shared";
import {
  DEFAULT_GPT2_HEIGHT,
  DEFAULT_GPT2_WIDTH,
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

export const DEFAULT_MIDJOURNEY_OPTIONS: MidjourneyOptions = {
  hd: false,
  raw: false,
  referenceStrength: 1,
};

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
  videoInputMode: VideoInputMode;
  videoDuration: number;
  videoResolution: VideoResolution | undefined;
  quality?: ImageQuality;
  width?: number;
  height?: number;
  midjourneyOptions: MidjourneyOptions;
}

export interface PendingGenerationDraft {
  mode?: "agent";
  skill?: { skillId: string; title: string };
  autoSubmit?: boolean;
  prompt: string;
  params: GenerationParams;
  recipe?: PendingGenerationRecipe;
  referenceImages?: string[];
}

export interface PendingGenerationRecipe {
  id: string;
  inputKind: "image-required" | "text-only" | "guided" | "research";
}

export interface PendingGenerationRecipeInput {
  recipeId: string;
  inputKind: PendingGenerationRecipe["inputKind"];
}

export interface PendingGenerationDraftOptions {
  recipe?: PendingGenerationRecipeInput;
  referenceImages?: string[] | null;
}

export interface ImageParamsWish {
  aspectRatio?: AspectRatio;
  imageSize?: ImageSize;
  numberOfImages?: number;
  quality?: ImageQuality;
  width?: number;
  height?: number;
  midjourneyOptions?: MidjourneyOptions;
}

export interface VideoParamsWish {
  videoAspectRatio?: VideoAspectRatio;
  videoInputMode?: VideoInputMode;
  videoDuration?: number;
  videoResolution?: VideoResolution;
}

const GPT2_DIMENSIONS_BY_RATIO: Partial<Record<AspectRatio, { width: number; height: number }>> = {
  "1:1": { width: 1024, height: 1024 },
  "3:2": { width: 1536, height: 1024 },
  "2:3": { width: 1024, height: 1536 },
  "4:3": { width: 1280, height: 960 },
  "3:4": { width: 960, height: 1280 },
  "5:4": { width: 1280, height: 1024 },
  "4:5": { width: 1024, height: 1280 },
  "16:9": { width: 1536, height: 864 },
  "9:16": { width: 864, height: 1536 },
  "21:9": { width: 1344, height: 576 },
};

function getCustomDimensionsWish(wish: ImageParamsWish): {
  width: number | undefined;
  height: number | undefined;
} {
  if (wish.width && wish.height && validateGptImage2Dimensions(wish.width, wish.height) === null) {
    return { width: wish.width, height: wish.height };
  }

  if (wish.aspectRatio === "auto") {
    return { width: undefined, height: undefined };
  }

  if (wish.aspectRatio) {
    const dimensions = GPT2_DIMENSIONS_BY_RATIO[wish.aspectRatio];
    if (dimensions) return dimensions;
  }

  return { width: DEFAULT_GPT2_WIDTH, height: DEFAULT_GPT2_HEIGHT };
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
  midjourneyOptions: MidjourneyOptions;
} {
  let aspectRatio: AspectRatio;
  if (model.supportsCustomDimensions && wish.aspectRatio) {
    aspectRatio = wish.aspectRatio;
  } else if (wish.aspectRatio && model.supportedAspectRatios.includes(wish.aspectRatio)) {
    aspectRatio = wish.aspectRatio;
  } else {
    aspectRatio = model.supportedAspectRatios[0] as AspectRatio;
  }

  const imageSize =
    wish.imageSize && model.supportedSizes.includes(wish.imageSize)
      ? wish.imageSize
      : (model.supportedSizes[0] as ImageSize);

  const rawN = wish.numberOfImages ?? DEFAULT_NUMBER_OF_IMAGES;
  const variableOutputCount = model.supportsN ? Math.max(1, Math.min(rawN, model.maxImages)) : 1;
  const numberOfImages = resolveImageOutputCount(model, variableOutputCount);
  const quality: ImageQuality | undefined = model.supportsQuality
    ? (wish.quality ?? "medium")
    : undefined;

  let width: number | undefined;
  let height: number | undefined;
  if (model.supportsCustomDimensions) {
    const dimensions = getCustomDimensionsWish(wish);
    width = dimensions.width;
    height = dimensions.height;
  }

  const midjourneyOptions = {
    ...DEFAULT_MIDJOURNEY_OPTIONS,
    ...wish.midjourneyOptions,
    hd: Boolean(model.supportsHd && imageSize === "2K" && wish.midjourneyOptions?.hd),
    raw: Boolean(model.supportsRaw && wish.midjourneyOptions?.raw),
  };

  return {
    aspectRatio,
    imageSize,
    numberOfImages,
    quality,
    width,
    height,
    midjourneyOptions,
  };
}

export function clampVideoParamsForModel(
  model: VideoModelOption,
  wish: VideoParamsWish,
): {
  videoAspectRatio: VideoAspectRatio;
  videoDuration: number;
  videoResolution: VideoResolution | undefined;
  videoInputMode: VideoInputMode;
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

  const videoInputMode = clampVideoInputModeForModel(model, wish.videoInputMode);

  return { videoAspectRatio, videoDuration, videoResolution, videoInputMode };
}

export function getAllowedVideoInputModes(
  model: Pick<VideoModelOption, "maxReferenceImages" | "supportsStartEndFrames">,
): VideoInputMode[] {
  const modes: VideoInputMode[] = ["first-frame"];
  if (model.supportsStartEndFrames) {
    modes.push("start-end");
  }
  if ((model.maxReferenceImages ?? 1) > 1) {
    modes.push("reference");
  }
  return modes;
}

export function clampVideoInputModeForModel(
  model: Pick<VideoModelOption, "maxReferenceImages" | "supportsStartEndFrames">,
  mode: VideoInputMode | undefined,
): VideoInputMode {
  const allowedModes = getAllowedVideoInputModes(model);
  return mode && allowedModes.includes(mode) ? mode : allowedModes[0];
}

export function getVideoInputReferenceLimit(
  model: Pick<VideoModelOption, "maxReferenceImages">,
  mode: VideoInputMode,
): number {
  if (mode === "reference") return model.maxReferenceImages ?? 1;
  if (mode === "start-end") return 2;
  return 1;
}

export function getVideoRequestResolution(
  model: Pick<VideoModelOption, "supportedResolutions">,
  resolution: VideoResolution | undefined,
): VideoResolution | undefined {
  if (!resolution || !model.supportedResolutions?.includes(resolution)) {
    return undefined;
  }

  return resolution;
}

export function createDefaultGenerationParams(): GenerationParams {
  const imageDefaults = clampImageParamsForModel(DEFAULT_MODEL, {});

  return {
    currentModel: DEFAULT_MODEL,
    currentVideoModel: DEFAULT_VIDEO_MODEL,
    mediaMode: "image",
    videoAspectRatio: DEFAULT_VIDEO_ASPECT_RATIO,
    videoInputMode: "first-frame",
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
    if (params.aspectRatio === "auto") {
      return `Auto${params.numberOfImages > 1 ? ` x${params.numberOfImages}` : ""}`;
    }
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
  options: PendingGenerationDraftOptions = {},
): PendingGenerationDraft {
  const draft: PendingGenerationDraft = {
    prompt: prompt.trim(),
    params: {
      ...params,
      midjourneyOptions: { ...params.midjourneyOptions },
    },
  };

  if (options.recipe) {
    draft.recipe = {
      id: options.recipe.recipeId,
      inputKind: options.recipe.inputKind,
    };
  }

  if (options.referenceImages?.length) {
    draft.referenceImages = [...options.referenceImages];
  }

  return draft;
}

export function shouldAutoSubmitPendingGenerationDraft(draft: PendingGenerationDraft): boolean {
  if (draft.mode === "agent" && draft.skill) return draft.referenceImages?.length === 1;
  if (!draft.recipe) return true;
  if (draft.recipe.inputKind === "image-required") {
    return Boolean(draft.referenceImages?.length);
  }
  return true;
}
