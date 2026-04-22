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

  // Pixel-bucket branch: per-image credits = ceil(qualityBase × bucketMult).
  // Used by gpt-image-2. Safe fallback to 1024×1024 if caller omits dims.
  if (profile.pixelBucketPricing) {
    const quality = input.quality ?? "medium";
    const width = input.width ?? 1024;
    const height = input.height ?? 1024;
    const base = profile.pixelBucketPricing.qualityBase[quality];
    const bucket =
      profile.pixelBucketPricing.buckets.find((b) => width * height <= b.maxPixels) ??
      profile.pixelBucketPricing.buckets[profile.pixelBucketPricing.buckets.length - 1];
    const perImageCredits = Math.ceil(base * bucket.multiplier);
    return buildQuote({
      profileId: binding.profileId,
      baseCredits: perImageCredits,
      multiplier: 1,
      quantity: numberOfImages,
      creditsOverride: binding.creditsOverride,
    });
  }

  // Matrix branch: per-image credits come from a (quality, aspectRatio)
  // lookup. Used by gpt-image-1.5 where cost depends on both. Falls back
  // to 5 credits (the profile roundingUnit floor) if the combination is
  // unexpectedly missing — protects against billing at 0 when stored
  // payloads drift.
  if (profile.qualityAspectMatrix) {
    const quality = input.quality ?? "medium";
    const ratio = input.aspectRatio ?? "1:1";
    const perImageCredits = profile.qualityAspectMatrix[quality]?.[ratio] ?? 5;
    return buildQuote({
      profileId: binding.profileId,
      baseCredits: perImageCredits,
      multiplier: 1,
      quantity: numberOfImages,
      creditsOverride: binding.creditsOverride,
    });
  }

  // Existing size-multiplier path — unchanged.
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
