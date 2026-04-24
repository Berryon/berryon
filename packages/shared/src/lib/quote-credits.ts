import { IMAGE_MODEL_PRICING_MAP, VIDEO_MODEL_PRICING_MAP } from "../config/model-pricing-map";
import { type PricingProfileId, getPricingProfile } from "../config/pricing-profiles";
import type {
  AIModel,
  AspectRatio,
  ImageQuality,
  ImageSize,
  VideoModel,
} from "../schemas/ai-image";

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
    const width = input.width ?? 1024;
    const height = input.height ?? 1024;
    const pixels = width * height;
    const buckets = profile.sizeQualityMatrix.buckets;
    const bucket = buckets.find((b) => pixels <= b.maxPixels) ?? buckets[buckets.length - 1];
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
}): CreditQuote {
  const binding = VIDEO_MODEL_PRICING_MAP[input.modelId];
  const profile = getPricingProfile(binding.profileId);
  const duration = input.duration ?? 5;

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

export function quoteFixedOperationCredits(operation: FixedOperationPricingId): CreditQuote {
  const profile = getPricingProfile(operation);

  return buildQuote({
    profileId: profile.id,
    baseCredits: profile.baseCredits,
  });
}

// Upscale supplier cost (fal-ai/seedvr/upscale/image): $0.001 per output megapixel.
// At $0.02079/credit with ~40% margin: 0.001 * 1.67 / 0.02079 ≈ 0.08 credits/MP.
// The MIN_CREDITS floor dominates in almost every realistic case, giving users
// a flat 5-credit feel similar to the legacy Imagen upscale pricing.
const UPSCALE_CREDITS_PER_OUTPUT_MEGAPIXEL = 0.08;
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
