import type {
  AspectRatio,
  ImageBackground,
  ImageQuality,
  ImageSize,
  KlingLongImageLength,
  KlingLongImageRole,
  KlingLongImageSkill,
  MidjourneyOptions,
  VideoAspectRatio,
  VideoInputMode,
  VideoResolution,
} from "@repo/shared";
import {
  clampMagi2AspectRatio,
  GIF_DEFAULT_FRAME_COUNT,
  GIF_DEFAULT_FRAME_DURATION_MS,
  GIF_FRAME_DURATION_STEP_MS,
  GIF_MAX_FRAME_COUNT,
  GIF_MAX_FRAME_DURATION_MS,
  GIF_MAX_FRAME_SIDE,
  GIF_MIN_FRAME_COUNT,
  GIF_MIN_FRAME_DURATION_MS,
  GIF_TOTAL_PIXELS_MAX,
  GIF_TOTAL_PIXELS_MIN,
  getCatalogVideoModel,
  isCatalogVideoModelId,
  MAGI_2_MODEL_ID,
  magi2CanvasMode,
  NANO_BANANA_3_MODEL_ID,
  nanoBanana3MaxImagesForSize,
  resolveImageOutputCount,
  resolveVideoAspectRatiosForMode,
  resolveVideoDuration,
  VIDEO_MODEL_REGISTRY,
  validateGifAnimationBudget,
  validateGifFrameDimensions,
  validateGptImage2Dimensions,
} from "@repo/shared";
import {
  DEFAULT_ASPECT_RATIO,
  DEFAULT_GPT2_HEIGHT,
  DEFAULT_GPT2_WIDTH,
  DEFAULT_IMAGE_SIZE,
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
  background?: ImageBackground;
  width?: number;
  height?: number;
  midjourneyOptions: MidjourneyOptions;
  /** Animated GIF output toggle (gif-capable models only, text-to-image only). */
  animatedGif: boolean;
  gifFrameCount: number;
  gifFrameDurationMs: number;
  /** Kling Image 4.0 Long Image. Ignored by other models. */
  longImageSkill: KlingLongImageSkill;
  longImageLength: KlingLongImageLength;
  webpageSingleRole: KlingLongImageRole;
  /** Nano Banana 3 structured editable artwork (SVG) output mode. */
  editableSvg?: boolean;
}

export interface PendingGenerationDraft {
  homeSubmission?: import("./home-skill-submission").HomeSubmission;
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
  background?: ImageBackground;
  width?: number;
  height?: number;
  midjourneyOptions?: MidjourneyOptions;
  animatedGif?: boolean;
  gifFrameCount?: number;
  gifFrameDurationMs?: number;
  /** GIF is text-to-image only; references force the still-image edit path. */
  hasReferenceImages?: boolean;
  longImageSkill?: KlingLongImageSkill;
  longImageLength?: KlingLongImageLength;
  webpageSingleRole?: KlingLongImageRole;
  editableSvg?: boolean;
}

export interface VideoParamsWish {
  referenceCount?: number;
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

export function clampGifFrameCount(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return GIF_DEFAULT_FRAME_COUNT;
  return Math.max(GIF_MIN_FRAME_COUNT, Math.min(GIF_MAX_FRAME_COUNT, Math.round(value)));
}

export function clampGifFrameDurationMs(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return GIF_DEFAULT_FRAME_DURATION_MS;
  const stepped = Math.round(value / GIF_FRAME_DURATION_STEP_MS) * GIF_FRAME_DURATION_STEP_MS;
  return Math.max(GIF_MIN_FRAME_DURATION_MS, Math.min(GIF_MAX_FRAME_DURATION_MS, stepped));
}

function roundDownTo16(value: number): number {
  return Math.max(16, Math.floor(value / 16) * 16);
}

/**
 * Fit concrete W×H into fal's total animation budget (frames × width × height)
 * while keeping the requested aspect ratio and 16px grid. Used whenever the GIF
 * toggle turns on or the frame count changes.
 */
export function fitGifDimensions(input: { width: number; height: number; frameCount: number }): {
  width: number;
  height: number;
} {
  const width = Math.max(16, input.width);
  const height = Math.max(16, input.height);
  const frameCount = clampGifFrameCount(input.frameCount);
  const maxPerFrame = Math.floor(GIF_TOTAL_PIXELS_MAX / frameCount);
  const minPerFrame = Math.ceil(GIF_TOTAL_PIXELS_MIN / frameCount);
  const ratio = width / height;
  const target = Math.min(maxPerFrame, Math.max(minPerFrame, width * height));
  const scale = Math.min(1, GIF_MAX_FRAME_SIDE / Math.sqrt(target * Math.max(ratio, 1 / ratio)));
  let outWidth = roundDownTo16(Math.sqrt(target * ratio) * scale);
  let outHeight = roundDownTo16(Math.sqrt(target / ratio) * scale);
  while (outWidth * outHeight * frameCount > GIF_TOTAL_PIXELS_MAX) {
    if (outWidth >= outHeight) outWidth -= 16;
    else outHeight -= 16;
    if (outWidth < 16 || outHeight < 16) break;
  }
  if (outWidth > outHeight * 3) outWidth = outHeight * 3;
  if (outHeight > outWidth * 3) outHeight = outWidth * 3;
  while (outWidth * outHeight * frameCount < GIF_TOTAL_PIXELS_MIN) {
    if (outWidth >= outHeight) outHeight += 16;
    else outWidth += 16;
  }
  return { height: Math.max(16, outHeight), width: Math.max(16, outWidth) };
}

/** Error message for an invalid GIF frame budget, or null when it fits (or is unknown). */
export function getGifFrameBudgetError(input: {
  width: number | undefined;
  height: number | undefined;
  aspectRatio: AspectRatio;
  frameCount: number;
}): string | null {
  if (input.aspectRatio === "auto" || !input.width || !input.height) return null;
  return validateGifAnimationBudget({
    frameCount: clampGifFrameCount(input.frameCount),
    height: input.height,
    width: input.width,
  });
}

/** Redundant per-frame dimension error used to disable canvas submit. */
export function getCustomDimensionError(input: {
  width: number | undefined;
  height: number | undefined;
  animatedGif: boolean;
}): string | null {
  if (!input.width || !input.height) return "missing";
  return input.animatedGif
    ? validateGifFrameDimensions(input.width, input.height)
    : validateGptImage2Dimensions(input.width, input.height);
}

/** Request fields for GIF output; empty object means still image. */
export function getGifRequestParams(input: {
  modelSupportsGif: boolean | undefined;
  animatedGif: boolean | undefined;
  frameCount: number | undefined;
  frameDurationMs: number | undefined;
  hasReferenceImages: boolean;
}): { outputFormat?: "gif"; frameCount?: number; frameDurationMs?: number } {
  if (!input.modelSupportsGif || !input.animatedGif || input.hasReferenceImages) return {};
  return {
    frameCount: clampGifFrameCount(input.frameCount),
    frameDurationMs: clampGifFrameDurationMs(input.frameDurationMs),
    outputFormat: "gif",
  };
}

export function clampImageParamsForModel(
  model: ImageModel,
  wish: ImageParamsWish,
): {
  aspectRatio: AspectRatio;
  imageSize: ImageSize;
  numberOfImages: number;
  quality: ImageQuality | undefined;
  background: ImageBackground | undefined;
  width: number | undefined;
  height: number | undefined;
  midjourneyOptions: MidjourneyOptions;
  animatedGif: boolean;
  gifFrameCount: number;
  gifFrameDurationMs: number;
  longImageSkill: KlingLongImageSkill;
  longImageLength: KlingLongImageLength;
  webpageSingleRole: KlingLongImageRole;
  editableSvg: boolean;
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
  const maxImagesForSize =
    model.id === NANO_BANANA_3_MODEL_ID ? nanoBanana3MaxImagesForSize(imageSize) : model.maxImages;
  const variableOutputCount = model.supportsN ? Math.max(1, Math.min(rawN, maxImagesForSize)) : 1;
  const numberOfImages = resolveImageOutputCount(model, variableOutputCount);
  const quality: ImageQuality | undefined = model.supportsQuality
    ? (wish.quality ?? "medium")
    : undefined;
  const background: ImageBackground | undefined = model.supportsBackground
    ? (wish.background ?? "auto")
    : undefined;

  // GIF is text-to-image only, so reference/remix flows force the still path.
  const animatedGif =
    model.supportsGif === true && wish.animatedGif === true && !wish.hasReferenceImages;
  const gifFrameCount = clampGifFrameCount(wish.gifFrameCount);
  const gifFrameDurationMs = clampGifFrameDurationMs(wish.gifFrameDurationMs);

  let width: number | undefined;
  let height: number | undefined;
  if (model.supportsCustomDimensions) {
    const dimensions = getCustomDimensionsWish(wish);
    width = dimensions.width;
    height = dimensions.height;
    if (animatedGif && width && height && aspectRatio !== "auto") {
      const fitted = fitGifDimensions({ frameCount: gifFrameCount, height, width });
      width = fitted.width;
      height = fitted.height;
    }
  }

  const midjourneyOptions = {
    ...DEFAULT_MIDJOURNEY_OPTIONS,
    ...wish.midjourneyOptions,
    hd: Boolean(model.supportsHd && imageSize === "2K" && wish.midjourneyOptions?.hd),
    raw: Boolean(model.supportsRaw && wish.midjourneyOptions?.raw),
  };

  const longImageSkill = wish.longImageSkill === "webpage" ? "webpage" : "ecommerce";
  const longImageLength =
    wish.longImageLength === "short" || wish.longImageLength === "long"
      ? wish.longImageLength
      : "medium";
  const webpageSingleRole = wish.webpageSingleRole === "subject" ? "subject" : "style";

  const editableSvg =
    model.id === NANO_BANANA_3_MODEL_ID && wish.editableSvg === true && !animatedGif;

  return {
    aspectRatio,
    imageSize,
    numberOfImages: animatedGif || editableSvg ? 1 : numberOfImages,
    quality,
    background: editableSvg ? (model.supportsBackground ? "auto" : undefined) : background,
    width,
    height,
    midjourneyOptions,
    animatedGif,
    gifFrameCount,
    gifFrameDurationMs,
    longImageSkill,
    longImageLength,
    webpageSingleRole,
    editableSvg,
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
  const hasReferences = (wish.referenceCount ?? 0) > 0;
  const videoInputMode = clampVideoInputModeForModel(
    model,
    wish.videoInputMode ?? (model.id === "pixverse-v7" && hasReferences ? "reference" : undefined),
  );
  const ratios = resolveVideoAspectRatiosForMode(
    model,
    videoInputMode === "reference" && hasReferences ? "reference" : "text",
  );
  const videoAspectRatio =
    wish.videoAspectRatio && ratios.includes(wish.videoAspectRatio)
      ? wish.videoAspectRatio
      : model.supportedAspectRatios[0];

  const videoDuration = resolveVideoDuration(model, wish.videoDuration);

  const supportedResolutions = model.supportedResolutions;
  let videoResolution: VideoResolution | undefined;
  if (supportedResolutions && supportedResolutions.length > 0) {
    if (wish.videoResolution && supportedResolutions.includes(wish.videoResolution)) {
      videoResolution = wish.videoResolution;
    } else {
      const catalogDefault = isCatalogVideoModelId(model.id)
        ? getCatalogVideoModel(model.id)?.defaultResolution
        : undefined;
      if (catalogDefault && supportedResolutions.includes(catalogDefault)) {
        videoResolution = catalogDefault;
      } else if (supportedResolutions.includes(DEFAULT_VIDEO_RESOLUTION)) {
        videoResolution = DEFAULT_VIDEO_RESOLUTION;
      } else {
        videoResolution = supportedResolutions[0];
      }
    }
  }

  return { videoAspectRatio, videoDuration, videoResolution, videoInputMode };
}

export function clampCanvasVideoAspectRatio(input: {
  modelId: string;
  videoInputMode: VideoInputMode;
  referenceCount: number;
  aspectRatio: VideoAspectRatio;
}): VideoAspectRatio {
  if (input.modelId === "pixverse-v7") {
    const ratios = resolveVideoAspectRatiosForMode(
      VIDEO_MODEL_REGISTRY[input.modelId],
      input.videoInputMode === "reference" && input.referenceCount > 0 ? "reference" : "text",
    );
    return ratios.includes(input.aspectRatio) ? input.aspectRatio : "16:9";
  }
  if (input.modelId !== MAGI_2_MODEL_ID) return input.aspectRatio;
  return clampMagi2AspectRatio({
    mode: magi2CanvasMode({
      videoInputMode: input.videoInputMode,
      referenceCount: input.referenceCount,
    }),
    aspectRatio: input.aspectRatio,
  });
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
  if (model.maxReferenceImages === 0) return 0;
  if (mode === "reference") return model.maxReferenceImages ?? 1;
  if (mode === "start-end") return 2;
  return 1;
}

export function canvasVideoInputs(mode: VideoInputMode, images: string[]) {
  if (!images.length) return {};
  if (mode === "reference") return { videoInputMode: mode, referenceImages: images };
  return {
    videoInputMode: mode,
    startImage: images[0],
    ...(mode === "start-end" ? { endImage: images[1] } : {}),
  };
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
  const { quality, background, width, height, ...requiredImageDefaults } = clampImageParamsForModel(
    DEFAULT_MODEL,
    { aspectRatio: DEFAULT_ASPECT_RATIO, imageSize: DEFAULT_IMAGE_SIZE },
  );

  return {
    currentModel: DEFAULT_MODEL,
    currentVideoModel: DEFAULT_VIDEO_MODEL,
    mediaMode: "image",
    videoAspectRatio: DEFAULT_VIDEO_ASPECT_RATIO,
    videoInputMode: "first-frame",
    videoDuration: DEFAULT_VIDEO_DURATION,
    videoResolution: DEFAULT_VIDEO_RESOLUTION,
    ...requiredImageDefaults,
    ...(quality !== undefined ? { quality } : {}),
    ...(background !== undefined ? { background } : {}),
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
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
    const gifSuffix = params.animatedGif ? ` · GIF ${params.gifFrameCount}f` : "";
    if (params.aspectRatio === "auto") {
      return `Auto${params.numberOfImages > 1 ? ` x${params.numberOfImages}` : ""}${gifSuffix}`;
    }
    const width = params.width ?? 1024;
    const height = params.height ?? 1024;
    return `${width}x${height}${params.numberOfImages > 1 ? ` x${params.numberOfImages}` : ""}${gifSuffix}`;
  }

  if (params.currentModel.longImage) {
    const length = params.longImageSkill === "webpage" ? "" : `${params.longImageLength} · `;
    return `${params.longImageSkill} · ${length}${params.imageSize}`;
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
  if (draft.mode === "agent" && draft.skill) {
    if (draft.homeSubmission?.quoteToken) return true;
    return (
      draft.autoSubmit !== false && Boolean(draft.prompt.trim() || draft.referenceImages?.length)
    );
  }
  if (!draft.recipe) return true;
  if (draft.recipe.inputKind === "image-required") {
    return Boolean(draft.referenceImages?.length);
  }
  return true;
}
