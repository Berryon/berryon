import { IMAGE_MODEL_PRICING_MAP, VIDEO_MODEL_PRICING_MAP } from "../config/model-pricing-map";
import { type PricingProfileId, getPricingProfile } from "../config/pricing-profiles";
import type {
  AIModel,
  AspectRatio,
  ImageQuality,
  ImageSize,
  VideoModel,
  VideoResolution,
} from "../schemas/ai-image";
import { DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION } from "../schemas/ai-image";

export type FixedOperationPricingId = "image-edit" | "image-upscale" | "background-remove";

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
}): CreditQuote {
  const binding = IMAGE_MODEL_PRICING_MAP[input.modelId];
  const profile = getPricingProfile(binding.profileId);
  const numberOfImages = input.numberOfImages ?? 1;

  // gpt-image-2: (size bucket, quality) matrix. User's W×H rounds UP to
  // the nearest fal-documented bucket by total pixel count.
  if (profile.sizeQualityMatrix) {
    const quality = input.quality ?? "medium";
    const buckets = profile.sizeQualityMatrix.buckets;
    const bucket =
      input.aspectRatio === "auto"
        ? buckets[buckets.length - 1]
        : (buckets.find((b) => (input.width ?? 1024) * (input.height ?? 1024) <= b.maxPixels) ??
          buckets[buckets.length - 1]);
    const perImageCredits = bucket.credits[quality];
    return buildQuote({
      profileId: binding.profileId,
      baseCredits: perImageCredits,
      multiplier: 1,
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
      multiplier: 1,
      quantity: numberOfImages,
      creditsOverride: binding.creditsOverride,
    });
  }

  // Per-size credits table (image-basic / image-premium). Falls back to
  // baseCredits when the requested size isn't in the matrix.
  if (profile.sizeCreditsMatrix) {
    const imageSize = input.imageSize ?? "1K";
    const perImageCredits = profile.sizeCreditsMatrix[imageSize] ?? profile.baseCredits;
    return buildQuote({
      profileId: binding.profileId,
      baseCredits: perImageCredits,
      multiplier: 1,
      quantity: numberOfImages,
      creditsOverride: binding.creditsOverride,
    });
  }

  // Legacy size-multiplier path (unused after re-pricing but kept for
  // backward compatibility if any profile still uses it).
  const imageSize = input.imageSize ?? "1K";
  const multiplier = profile.sizeMultipliers?.[imageSize] ?? 1;

  return buildQuote({
    profileId: binding.profileId,
    baseCredits: profile.baseCredits,
    multiplier,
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
    const resolution = input.resolution ?? DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION;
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

  // Legacy duration-multiplier path.
  const multiplier = profile.durationMultipliers?.[duration] ?? 1;
  return buildQuote({
    profileId: binding.profileId,
    baseCredits: profile.baseCredits,
    multiplier,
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
      "480p": 14,
      "720p": 14,
      "1080p": 28,
    };
    return rates[resolution];
  }

  if (profileId === "video-edit-happy-horse") {
    const rates: Record<VideoResolution, number> = {
      "480p": 28,
      "720p": 28,
      "1080p": 56,
    };
    return rates[resolution];
  }

  if (profileId === "video-seedance-2") {
    const rates: Record<VideoResolution, number> = {
      "480p": 14,
      "720p": 32,
      "1080p": 70,
    };
    return rates[resolution];
  }

  if (profileId === "video-seedance-2-fast") {
    const rates: Record<VideoResolution, number> = {
      "480p": 12,
      "720p": 26,
      "1080p": 26,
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

// Upscale supplier cost (fal-ai/seedvr/upscale/image): $0.001 per output
// megapixel. At the cost-side anchor of 1 credit ≡ $0.01 fal cost, this is
// 0.1 credits / MP — but the MIN_CREDITS floor dominates in almost every
// realistic case, giving users a flat 5-credit feel.
const UPSCALE_CREDITS_PER_OUTPUT_MEGAPIXEL = 0.1;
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
