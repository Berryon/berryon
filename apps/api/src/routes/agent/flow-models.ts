import {
  getAvailableVideoModels,
  IMAGE_MODEL_LIST,
  isAvailableVideoModel,
  quoteImageMicroUsd,
  quoteVideoMicroUsd,
  selectableImageAspectRatios,
  VIDEO_MODEL_LIST,
} from "@repo/shared";
import { isDesktopCloud } from "../../lib/desktop-cloud-session";
import { isSelfHostMode } from "../../lib/self-host-mode";
import { offeredModel } from "./tool-registry-models";

function lowestPrice(quote: () => number): { fromUsd?: number } {
  if (isSelfHostMode() && !isDesktopCloud()) return {};
  try {
    return { fromUsd: quote() / 1_000_000 };
  } catch {
    return {};
  }
}

export function describeFlowModels(type: "image" | "video") {
  if (type === "image")
    return IMAGE_MODEL_LIST.filter((model) => !model.longImage && offeredModel(model)).map(
      (model) => ({
        id: model.id,
        name: model.name,
        aspectRatios: selectableImageAspectRatios(model),
        resolutions: model.supportedSizes,
        maxReferenceImages: Math.min(model.maxReferenceImages ?? 14, 14),
        maxCount: Math.min(model.maxImages, 4),
        ...lowestPrice(
          () =>
            quoteImageMicroUsd({
              modelId: model.id,
              imageSize: model.supportedSizes[0]!,
              numberOfImages: 1,
              aspectRatio: "1:1",
              ...(model.supportsQuality && { quality: "low" as const }),
              ...(model.supportsCustomDimensions && { width: 1024, height: 1024 }),
            }).microUsd,
        ),
      }),
    );
  return (isDesktopCloud() ? getAvailableVideoModels() : VIDEO_MODEL_LIST)
    .filter((model) => offeredModel(model) && isAvailableVideoModel(model.id))
    .map((model) => {
      const duration = Math.min(...model.supportedDurations);
      return {
        id: model.id,
        name: model.name,
        aspectRatios: model.supportedAspectRatios,
        resolutions: model.supportedResolutions ?? [],
        durations: model.supportedDurations,
        ...(model.referenceModeAspectRatios && {
          referenceAspectRatios: model.referenceModeAspectRatios,
        }),
        startAndEndFrame: model.supportsStartEndFrames === true,
        maxReferenceImages: model.maxReferenceImages ?? 1,
        soundSwitch: model.supportsAudio === true,
        ...lowestPrice(
          () =>
            quoteVideoMicroUsd({
              modelId: model.id,
              duration,
              resolution: model.supportedResolutions?.[0],
            }).microUsd / duration,
        ),
        ...(isSelfHostMode() && !isDesktopCloud() ? {} : { priceUnit: "per second" }),
      };
    });
}
