import type { AIModel, ImageSize, VideoModel } from "../schemas/ai-image";
import { IMAGE_MODEL_PRICING_MAP, VIDEO_MODEL_PRICING_MAP } from "../config/model-pricing-map";
import { getPricingProfile, type PricingProfileId } from "../config/pricing-profiles";

export type FixedOperationPricingId = "image-edit" | "image-upscale";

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
}): CreditQuote {
  const binding = IMAGE_MODEL_PRICING_MAP[input.modelId];
  const profile = getPricingProfile(binding.profileId);
  const imageSize = input.imageSize ?? "1K";
  const numberOfImages = input.numberOfImages ?? 1;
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
