import {
  type ImageModelConfig,
  quoteImageMicroUsd,
  quoteVideoMicroUsd,
  type VideoModelConfig,
} from "@repo/shared";
import {
  clampImageParamsForModel,
  clampVideoParamsForModel,
  type GenerationParams,
  getGifRequestParams,
  getVideoInputReferenceLimit,
  getVideoRequestResolution,
  type ImageParamsWish,
  type VideoParamsWish,
} from "@/lib/generation-params";
import { isVideoModelIdAvailable, resolveVideoModelConfig } from "@/lib/video-model-catalog";
import { getCanvasImageQuoteReferenceCount } from "./canvas-remix";

type ImageSettings = Pick<
  GenerationParams,
  | "imageSize"
  | "numberOfImages"
  | "aspectRatio"
  | "quality"
  | "width"
  | "height"
  | "animatedGif"
  | "gifFrameCount"
  | "gifFrameDurationMs"
  | "longImageSkill"
  | "longImageLength"
  | "editableSvg"
>;

export function canvasImageQuote(
  model: ImageModelConfig,
  settings: ImageSettings,
  references: readonly string[],
  moodboard: readonly string[] = [],
): number | null {
  const limit = Math.min(
    model.maxReferenceImages ?? 14,
    model.longImage && settings.longImageSkill === "webpage" ? 2 : 14,
  );
  if (references.length > limit) return null;
  const { imageSize, numberOfImages, quality, aspectRatio, width, height, longImageSkill } =
    settings;
  const editableSvg = model.id === "nano-banana-3" && settings.editableSvg;
  return quoteImageMicroUsd({
    modelId: model.id,
    imageSize,
    numberOfImages: editableSvg ? 1 : numberOfImages,
    quality,
    aspectRatio,
    width,
    height,
    referenceImageCount: getCanvasImageQuoteReferenceCount(
      references,
      model.longImage ? [] : moodboard,
      limit,
    ),
    editableSvg,
    ...(!editableSvg &&
      getGifRequestParams({
        modelSupportsGif: model.supportsGif,
        animatedGif: settings.animatedGif,
        frameCount: settings.gifFrameCount,
        frameDurationMs: settings.gifFrameDurationMs,
        hasReferenceImages: references.length > 0,
      })),
    longImage: model.longImage
      ? {
          skill: longImageSkill,
          ...(longImageSkill === "ecommerce" ? { length: settings.longImageLength } : {}),
        }
      : undefined,
  }).microUsd;
}

export function canvasVideoQuote(
  model: VideoModelConfig,
  settings: Pick<GenerationParams, "videoDuration" | "videoResolution">,
  referenceImageCount = 0,
): number | null {
  if (!isVideoModelIdAvailable(model.id)) return null;
  const freshModel = resolveVideoModelConfig(model.id) ?? model;
  const clamped = clampVideoParamsForModel(freshModel, settings);
  try {
    return quoteVideoMicroUsd({
      modelId: freshModel.id,
      duration: clamped.videoDuration,
      resolution: getVideoRequestResolution(freshModel, clamped.videoResolution),
      referenceImageCount,
    }).microUsd;
  } catch {
    return null;
  }
}

export function canvasOptionQuote(
  model: ImageModelConfig | VideoModelConfig,
  params: ImageParamsWish & VideoParamsWish,
  references: readonly string[],
  moodboard?: readonly string[],
) {
  if ("supportedDurations" in model) {
    if (!isVideoModelIdAvailable(model.id)) return null;
    const freshModel = resolveVideoModelConfig(model.id) ?? model;
    const clamped = clampVideoParamsForModel(freshModel, params);
    const mode = clamped.videoInputMode;
    const limit = getVideoInputReferenceLimit(freshModel, mode);
    const limitedCount = Math.min(references.length, limit);
    const referenceImageCount = mode === "start-end" && limitedCount < 2 ? 0 : limitedCount;
    return canvasVideoQuote(freshModel, clamped, referenceImageCount);
  }
  return canvasImageQuote(model, clampImageParamsForModel(model, params), references, moodboard);
}
