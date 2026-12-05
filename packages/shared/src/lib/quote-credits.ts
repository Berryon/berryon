import { IMAGE_MODEL_PRICING_MAP, VIDEO_MODEL_PRICING_MAP } from "../config/model-pricing-map";
import {
  COST_USD_TO_CREDITS_RATE,
  creditsFromPublicListUsd,
  creditsFromUsdCost,
  getPricingProfile,
  type PricingProfileId,
} from "../config/pricing-profiles";
import type {
  AIModel,
  AspectRatio,
  ImageQuality,
  ImageSize,
  VideoModel,
  VideoResolution,
} from "../schemas/ai-image";
import { DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION } from "../schemas/ai-image";
import type { DecomposeProcessingMode } from "../schemas/decompose-image";
import { gifCreditsMultiplier } from "./gif-output";
import type { KlingLongImageOptions } from "./kling-long-image";
import { klingLongImageSupplierUsd } from "./kling-long-image";

export type FixedOperationPricingId =
  | "image-edit"
  | "image-layerize"
  | "image-bria-delayer"
  | "image-expand"
  | "image-upscale"
  | "background-remove";

export interface CreditQuote {
  finalCredits: number;
  profileId: PricingProfileId;
  breakdown: {
    baseCredits: number;
    multiplier: number;
    quantity: number;
    roundingUnit: number;
    roundedFrom: number;
  };
}

function roundCredits(value: number, roundingUnit: number) {
  return Math.round(value / roundingUnit) * roundingUnit;
}

function pickSizeQualityBucket(
  buckets: Array<{ maxPixels: number; credits: Record<ImageQuality, number> }>,
  maxPixels: number,
) {
  return buckets.find((bucket) => maxPixels <= bucket.maxPixels) ?? buckets[buckets.length - 1];
}

function buildQuote(params: {
  profileId: PricingProfileId;
  baseCredits: number;
  multiplier?: number;
  quantity?: number;
  creditsOverride?: number;
}): CreditQuote {
  const profile = getPricingProfile(params.profileId);
  const multiplier = params.multiplier ?? 1;
  const quantity = params.quantity ?? 1;
  const roundingUnit = profile.roundingUnit ?? 10;
  const effectiveBaseCredits = params.creditsOverride ?? params.baseCredits;
  const roundedFrom = effectiveBaseCredits * multiplier * quantity;
  const finalCredits = roundCredits(Math.max(roundedFrom, 0), roundingUnit);

  return {
    finalCredits,
    profileId: params.profileId,
    breakdown: {
      baseCredits: effectiveBaseCredits,
      multiplier,
      quantity,
      roundingUnit,
      roundedFrom,
    },
  };
}

export function quoteImageCredits(input: {
  modelId: AIModel;
  imageSize?: ImageSize;
  numberOfImages?: number;
  quality?: ImageQuality;
  aspectRatio?: AspectRatio;
  width?: number;
  height?: number;
  referenceImageCount?: number;
  /** Animated GIF output: one per-image credit block per GIF_CREDITS_FRAME_BLOCK frames. */
  outputFormat?: "png" | "gif";
  frameCount?: number;
  /** Kling Image 4.0 Long Image mode. Defaults to ecommerce medium when omitted. */
  longImage?: Pick<KlingLongImageOptions, "skill" | "length">;
}): CreditQuote {
  const binding = IMAGE_MODEL_PRICING_MAP[input.modelId];
  const profile = getPricingProfile(binding.profileId);
  const numberOfImages = input.numberOfImages ?? 1;
  const referenceImageCount = input.referenceImageCount ?? 0;
  const gifMultiplier = input.outputFormat === "gif" ? gifCreditsMultiplier(input.frameCount) : 1;
  if (profile.longImageUsd) {
    const skill = input.longImage?.skill ?? "ecommerce";
    const length = skill === "ecommerce" ? (input.longImage?.length ?? "medium") : undefined;
    if (!Number.isInteger(referenceImageCount) || referenceImageCount < 0) {
      throw new Error("referenceImageCount must be a non-negative integer");
    }
    return buildQuote({
      profileId: binding.profileId,
      baseCredits: creditsFromUsdCost(
        klingLongImageSupplierUsd({
          skill,
          length,
          imageSize: input.imageSize,
          referenceImageCount,
        }),
      ),
      quantity: 1,
    });
  }
  if (
    profile.referenceImageCredits !== undefined &&
    (!Number.isInteger(referenceImageCount) || referenceImageCount < 0 || referenceImageCount > 14)
  ) {
    throw new Error("referenceImageCount must be an integer between 0 and 14");
  }

  // gpt-image-2: (size bucket, quality) matrix. User's W×H rounds UP to
  // the nearest fal-documented bucket by total pixel count.
  if (profile.sizeQualityMatrix) {
    const quality = input.quality ?? "medium";
    const buckets = profile.sizeQualityMatrix.buckets;
    const pixels =
      input.aspectRatio === "auto"
        ? (profile.sizeQualityMatrix.autoMaxPixels ?? 1024 * 1024)
        : (input.width ?? 1024) * (input.height ?? 1024);
    const bucket = pickSizeQualityBucket(buckets, pixels);
    const perImageCredits = bucket.credits[quality];
    return buildQuote({
      profileId: binding.profileId,
      baseCredits: perImageCredits,
      multiplier: gifMultiplier,
      quantity: numberOfImages,
      creditsOverride: binding.creditsOverride,
    });
  }

  // gpt-image-1.5: (quality, aspectRatio) matrix. Falls back to the
  // profile's roundingUnit floor if the combination is unexpectedly
  // missing (protects against billing at 0 from payload drift).
  if (profile.qualityAspectMatrix) {
    const quality = input.quality ?? "medium";
    const ratio = input.aspectRatio ?? "1:1";
    const roundingUnit = profile.roundingUnit ?? 2;
    const perImageCredits = profile.qualityAspectMatrix[quality]?.[ratio] ?? roundingUnit;
    return buildQuote({
      profileId: binding.profileId,
      baseCredits: perImageCredits,
      multiplier: gifMultiplier,
      quantity: numberOfImages,
      creditsOverride: binding.creditsOverride,
    });
  }

  // Per-size credits table (image-basic / image-premium). Falls back to
  // baseCredits when the requested size isn't in the matrix.
  if (profile.sizeCreditsMatrix) {
    const imageSize = input.imageSize ?? "1K";
    const perImageCredits =
      (profile.sizeCreditsMatrix[imageSize] ?? profile.baseCredits) +
      referenceImageCount * (profile.referenceImageCredits ?? 0);
    return buildQuote({
      profileId: binding.profileId,
      baseCredits: perImageCredits,
      multiplier: gifMultiplier,
      quantity: numberOfImages,
      creditsOverride: binding.creditsOverride,
    });
  }

  return buildQuote({
    profileId: binding.profileId,
    baseCredits: profile.baseCredits,
    multiplier: gifMultiplier,
    quantity: numberOfImages,
    creditsOverride: binding.creditsOverride,
  });
}

export function quoteVideoCredits(input: {
  modelId: VideoModel;
  duration?: number;
  resolution?: VideoResolution;
}): CreditQuote {
  const binding = VIDEO_MODEL_PRICING_MAP[input.modelId];
  const profile = getPricingProfile(binding.profileId);
  const duration = input.duration ?? 5;

  if (profile.resolutionDurationCreditsMatrix) {
    const resolution =
      input.resolution ??
      (profile.id === "video-minimax-h3" ? "2k" : DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION);
    const perCallCredits =
      profile.resolutionDurationCreditsMatrix[resolution]?.[duration] ??
      getResolutionDurationFallbackRate(profile.id, resolution, profile.baseCredits) * duration;
    return buildQuote({
      profileId: binding.profileId,
      baseCredits: perCallCredits,
      multiplier: 1,
      creditsOverride: binding.creditsOverride,
    });
  }

  // Per-duration credits table (video-fast / video-kling / etc). Falls
  // back to baseCredits × duration if the duration isn't in the matrix
  // (lets short/long custom durations still get charged).
  if (profile.durationCreditsMatrix) {
    const perCallCredits =
      profile.durationCreditsMatrix[duration] ?? profile.baseCredits * duration;
    return buildQuote({
      profileId: binding.profileId,
      baseCredits: perCallCredits,
      multiplier: 1,
      creditsOverride: binding.creditsOverride,
    });
  }

  return buildQuote({
    profileId: binding.profileId,
    baseCredits: profile.baseCredits,
    multiplier: 1,
    creditsOverride: binding.creditsOverride,
  });
}

function getResolutionDurationFallbackRate(
  profileId: PricingProfileId,
  resolution: VideoResolution,
  baseCredits: number,
): number {
  if (profileId === "video-happy-horse") {
    const rates: Record<VideoResolution, number> = {
      "480p": creditsFromPublicListUsd(0.14),
      "720p": creditsFromPublicListUsd(0.14),
      "768p": creditsFromPublicListUsd(0.14),
      "1080p": creditsFromPublicListUsd(0.28),
      "2k": creditsFromPublicListUsd(0.28),
    };
    return rates[resolution];
  }

  if (profileId === "video-edit-happy-horse") {
    const rates: Record<VideoResolution, number> = {
      "480p": creditsFromPublicListUsd(0.28),
      "720p": creditsFromPublicListUsd(0.28),
      "768p": creditsFromPublicListUsd(0.28),
      "1080p": creditsFromPublicListUsd(0.56),
      "2k": creditsFromPublicListUsd(0.56),
    };
    return rates[resolution];
  }

  if (profileId === "video-seedance-2") {
    const rates: Record<VideoResolution, number> = {
      "480p": creditsFromPublicListUsd(0.066),
      "720p": creditsFromPublicListUsd(0.142),
      "768p": creditsFromPublicListUsd(0.142),
      "1080p": creditsFromPublicListUsd((0.142 * (1920 * 1080)) / (1280 * 720)),
      "2k": creditsFromPublicListUsd((0.142 * (1920 * 1080)) / (1280 * 720)),
    };
    return rates[resolution];
  }

  if (profileId === "video-seedance-2-5") {
    const rates: Record<VideoResolution, number> = {
      "480p": creditsFromPublicListUsd(0.0968),
      "720p": creditsFromPublicListUsd(0.216),
      "768p": creditsFromPublicListUsd(0.216),
      "1080p": creditsFromPublicListUsd(0.5346),
      "2k": creditsFromPublicListUsd(0.5346),
    };
    return rates[resolution];
  }

  if (profileId === "video-seedance-2-fast") {
    const rates: Record<VideoResolution, number> = {
      "480p": creditsFromPublicListUsd(0.055),
      "720p": creditsFromPublicListUsd(0.12),
      "768p": creditsFromPublicListUsd(0.12),
      "1080p": creditsFromPublicListUsd(0.12),
      "2k": creditsFromPublicListUsd(0.12),
    };
    return rates[resolution];
  }

  if (profileId === "video-minimax-h3") {
    const rates: Record<VideoResolution, number> = {
      "480p": creditsFromPublicListUsd(0.09144),
      "720p": creditsFromPublicListUsd(0.09144),
      "768p": creditsFromPublicListUsd(0.05712),
      "1080p": creditsFromPublicListUsd(0.09144),
      "2k": creditsFromPublicListUsd(0.09144),
    };
    return rates[resolution];
  }

  if (profileId === "video-grok-imagine-1-5") {
    const rates: Record<VideoResolution, number> = {
      "480p": creditsFromPublicListUsd(0.064),
      "720p": creditsFromPublicListUsd(0.112),
      "768p": creditsFromPublicListUsd(0.112),
      "1080p": creditsFromPublicListUsd(0.2),
      "2k": creditsFromPublicListUsd(0.2),
    };
    return rates[resolution];
  }

  return baseCredits;
}

export function quoteVideoEditCredits(input: {
  duration?: number;
  resolution?: VideoResolution;
}): CreditQuote {
  const profile = getPricingProfile("video-edit-happy-horse");
  const duration = input.duration ?? 5;
  const resolution = input.resolution ?? DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION;
  const perCallCredits =
    profile.resolutionDurationCreditsMatrix?.[resolution]?.[duration] ??
    getResolutionDurationFallbackRate(profile.id, resolution, profile.baseCredits) * duration;

  return buildQuote({
    profileId: profile.id,
    baseCredits: perCallCredits,
    multiplier: 1,
  });
}

export function quoteFixedOperationCredits(operation: FixedOperationPricingId): CreditQuote {
  const profile = getPricingProfile(operation);

  return buildQuote({
    profileId: profile.id,
    baseCredits: profile.baseCredits,
  });
}

const SEEDREAM_LAYERIZE_1K_COST_PER_LAYER_USD = 0.03375;
const SEEDREAM_LAYERIZE_2K_COST_PER_LAYER_USD = 0.0675;
export const SEEDREAM_LAYERIZE_MAX_LAYERS = 17;
/** Maximum credits charged to a user for one Layerize task. */
export const LAYERIZE_USER_CREDIT_CAP = 32;

export function quoteLayerizeCredits(input: {
  layerCount?: number;
  mode?: DecomposeProcessingMode;
}): CreditQuote {
  const profile = getPricingProfile("image-layerize");
  const layerCount = Math.max(
    1,
    Math.min(SEEDREAM_LAYERIZE_MAX_LAYERS, input.layerCount ?? SEEDREAM_LAYERIZE_MAX_LAYERS),
  );
  const costPerLayer =
    input.mode === "quality"
      ? SEEDREAM_LAYERIZE_2K_COST_PER_LAYER_USD
      : SEEDREAM_LAYERIZE_1K_COST_PER_LAYER_USD;
  const credits = creditsFromUsdCost(costPerLayer * layerCount, profile.roundingUnit);

  return buildQuote({
    profileId: profile.id,
    baseCredits: credits,
  });
}

// Flux 2 Pro Outpaint supplier pricing (fal-ai/flux-2-pro/outpaint):
// $0.03 for the first output megapixel, then $0.015 per additional output
// megapixel, with output resolution rounded up by 1024×1024 megapixel units.
const FLUX_OUTPAINT_PIXELS_PER_MEGAPIXEL = 1024 * 1024;
const FLUX_OUTPAINT_FIRST_MEGAPIXEL_COST_USD = 0.03;
const FLUX_OUTPAINT_ADDITIONAL_MEGAPIXEL_COST_USD = 0.015;

export function quoteExpandCredits(input: {
  targetWidth: number;
  targetHeight: number;
}): CreditQuote {
  const profile = getPricingProfile("image-expand");
  const roundingUnit = profile.roundingUnit ?? 2;
  const outputPixels = Math.max(0, input.targetWidth * input.targetHeight);
  const billableOutputMegapixels = Math.max(
    1,
    Math.ceil(outputPixels / FLUX_OUTPAINT_PIXELS_PER_MEGAPIXEL),
  );
  const costUsd =
    FLUX_OUTPAINT_FIRST_MEGAPIXEL_COST_USD +
    Math.max(0, billableOutputMegapixels - 1) * FLUX_OUTPAINT_ADDITIONAL_MEGAPIXEL_COST_USD;
  const rawCredits = costUsd * COST_USD_TO_CREDITS_RATE;
  const finalCredits = Math.max(
    roundingUnit,
    Math.ceil((rawCredits - 1e-9) / roundingUnit) * roundingUnit,
  );

  return {
    finalCredits,
    profileId: profile.id,
    breakdown: {
      baseCredits: rawCredits / billableOutputMegapixels,
      multiplier: billableOutputMegapixels,
      quantity: 1,
      roundingUnit,
      roundedFrom: rawCredits,
    },
  };
}

// Upscale supplier cost (fal-ai/seedvr/upscale/image): $0.001 per output
// megapixel. The MIN_CREDITS floor dominates in almost every realistic case,
// giving users a flat 5-credit feel.
const UPSCALE_CREDITS_PER_OUTPUT_MEGAPIXEL = 0.001 * COST_USD_TO_CREDITS_RATE;
const UPSCALE_MIN_CREDITS = 5;

export function quoteUpscaleCredits(input: {
  inputWidth: number;
  inputHeight: number;
  factor: "x2" | "x4";
}): CreditQuote {
  const profile = getPricingProfile("image-upscale");
  const roundingUnit = profile.roundingUnit ?? 5;
  const multiplier = input.factor === "x4" ? 16 : 4; // factor²
  const outputMegapixels =
    Math.max(0, (input.inputWidth * input.inputHeight) / 1_000_000) * multiplier;
  const rawCredits = outputMegapixels * UPSCALE_CREDITS_PER_OUTPUT_MEGAPIXEL;
  const rounded = Math.max(
    UPSCALE_MIN_CREDITS,
    Math.ceil(rawCredits / roundingUnit) * roundingUnit,
  );

  return {
    finalCredits: rounded,
    profileId: profile.id,
    breakdown: {
      baseCredits: UPSCALE_CREDITS_PER_OUTPUT_MEGAPIXEL,
      multiplier,
      quantity: (input.inputWidth * input.inputHeight) / 1_000_000,
      roundingUnit,
      roundedFrom: rawCredits,
    },
  };
}
