import { usdToMicroUsd } from "../config/billing";
import { IMAGE_MODEL_PRICING_MAP, VIDEO_MODEL_PRICING_MAP } from "../config/model-pricing-map";
import { IMAGE_MODEL_REGISTRY } from "../config/model-registry";
import { applyUsageMarkupMicroUsd } from "../config/pricing";
import {
  getPricingProfile,
  PRICING_PROFILES,
  type PricingProfileId,
} from "../config/pricing-profiles";
import {
  getActivePricingTariffs,
  type PricingTariffSnapshot,
  type QuoteRuntimeOptions,
  resolveEffectiveMarkupRate,
  resolveEffectivePricingScalars,
  resolveEffectivePromoMultiplier,
} from "../config/pricing-tariffs";
import { SEEDANCE_2_5_RESOLUTION_RATE_SOURCES } from "../config/seedance-2-5";
import { catalogVideoModelRate, resolveCatalogVideoModel } from "../config/video-model-catalog";
import type {
  AIModel,
  AspectRatio,
  CatalogVideoModelId,
  ImageQuality,
  ImageSize,
  VideoModel,
  VideoResolution,
} from "../schemas/ai-image";
import { DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION } from "../schemas/ai-image";
import type { DecomposeProcessingMode } from "../schemas/decompose-image";
import { type VideoToolInput, videoEditDuration } from "../schemas/edit-video";
import { isCatalogVideoModelId } from "../schemas/video-model-catalog";
import { gifPriceMultiplier } from "./gif-output";
import {
  HAPPYWAN_DEFAULT_RESOLUTION,
  HAPPYWAN_PRIME_INPUT_USD_PER_SECOND,
  HAPPYWAN_STANDARD_USD_PER_SECOND,
} from "./happywan";
import type { KlingLongImageOptions } from "./kling-long-image";
import { klingLongImageSupplierUsd } from "./kling-long-image";
import {
  clampNanoBanana3InpaintDimensions,
  NANO_BANANA_3_DECOMPOSE_MAX_LAYERS,
  NANO_BANANA_3_EDITABLE_SVG_MULTIPLIER,
  NANO_BANANA_3_INPAINT_1K_MAX_PIXELS,
  NANO_BANANA_3_MODEL_ID,
  type NanoBanana3UpscaleResolution,
} from "./nano-banana-3";

export type FixedOperationPricingId =
  | "image-edit"
  | "image-layerize"
  | "image-bria-delayer"
  | "image-angle"
  | "image-expand"
  | "image-upscale"
  | "image-vectorize"
  | "background-remove";

export type QuoteProfileId = PricingProfileId | CatalogVideoModelId;

/** A generation quote in integer micro-USD. */
export interface PriceQuote {
  /** What the balance is charged: the supplier cost plus the usage margin. */
  microUsd: number;
  /** The supplier's public list price for the same request. */
  supplierMicroUsd: number;
  profileId: QuoteProfileId;
  breakdown: {
    baseMicroUsd: number;
    multiplier: number;
    quantity: number;
  };
}

function pickSizeQualityBucket(
  buckets: Array<{ maxPixels: number; microUsd: Record<ImageQuality, number> }>,
  maxPixels: number,
) {
  return buckets.find((bucket) => maxPixels <= bucket.maxPixels) ?? buckets[buckets.length - 1];
}

function resolveQuoteRuntime(options?: QuoteRuntimeOptions): {
  tariffs: PricingTariffSnapshot | null;
  nowMs: number;
} {
  return {
    tariffs: options?.tariffs === undefined ? getActivePricingTariffs() : options.tariffs,
    nowMs: options?.nowMs ?? Date.now(),
  };
}

function buildQuote(params: {
  profileId: QuoteProfileId;
  baseMicroUsd: number;
  multiplier?: number;
  quantity?: number;
  microUsdOverride?: number;
  tariffs: PricingTariffSnapshot | null;
  nowMs: number;
}): PriceQuote {
  const multiplier = params.multiplier ?? 1;
  const quantity = params.quantity ?? 1;
  const baseMicroUsd = params.microUsdOverride ?? params.baseMicroUsd;
  const catalogProfile = isCatalogVideoModelId(params.profileId);
  const promoMultiplier = catalogProfile
    ? 1
    : resolveEffectivePromoMultiplier(
        params.profileId as PricingProfileId,
        params.tariffs,
        params.nowMs,
      );
  const supplierMicroUsd = Math.max(0, Math.round(baseMicroUsd * multiplier * quantity));
  return {
    microUsd: Math.round(
      applyUsageMarkupMicroUsd(
        supplierMicroUsd,
        resolveEffectiveMarkupRate(
          catalogProfile ? undefined : (params.profileId as PricingProfileId),
          params.tariffs,
        ),
      ) * promoMultiplier,
    ),
    supplierMicroUsd,
    profileId: params.profileId,
    breakdown: { baseMicroUsd, multiplier, quantity },
  };
}

export function quoteImageMicroUsd(
  input: {
    modelId: AIModel;
    imageSize?: ImageSize;
    numberOfImages?: number;
    quality?: ImageQuality;
    aspectRatio?: AspectRatio;
    width?: number;
    height?: number;
    referenceImageCount?: number;
    /** Animated GIF output: one per-image price block per GIF_PRICE_FRAME_BLOCK frames. */
    outputFormat?: "png" | "gif";
    frameCount?: number;
    /** Editable layered SVG artwork (Nano Banana 3 only). */
    editableSvg?: boolean;
    /** Kling Image 4.0 Long Image mode. Defaults to ecommerce medium when omitted. */
    longImage?: Pick<KlingLongImageOptions, "skill" | "length">;
  },
  options?: QuoteRuntimeOptions,
): PriceQuote {
  const binding = IMAGE_MODEL_PRICING_MAP[input.modelId];
  if (!binding) throw new Error(`No Cloud price for ${input.modelId}`);
  const { tariffs, nowMs } = resolveQuoteRuntime(options);
  const profile = getPricingProfile(binding.profileId, tariffs);
  const numberOfImages = input.numberOfImages ?? 1;
  const referenceImageCount = input.referenceImageCount ?? 0;
  const gifMultiplier = input.outputFormat === "gif" ? gifPriceMultiplier(input.frameCount) : 1;
  const editableSvgMultiplier =
    input.editableSvg && input.modelId === NANO_BANANA_3_MODEL_ID
      ? NANO_BANANA_3_EDITABLE_SVG_MULTIPLIER
      : 1;
  const multiplier = gifMultiplier * editableSvgMultiplier;
  if (profile.longImageUsd) {
    const skill = input.longImage?.skill ?? "ecommerce";
    const length = skill === "ecommerce" ? (input.longImage?.length ?? "medium") : undefined;
    if (!Number.isInteger(referenceImageCount) || referenceImageCount < 0) {
      throw new Error("referenceImageCount must be a non-negative integer");
    }
    return buildQuote({
      profileId: binding.profileId,
      baseMicroUsd: usdToMicroUsd(
        klingLongImageSupplierUsd({
          skill,
          length,
          imageSize: input.imageSize,
          referenceImageCount,
          rates: profile.longImageUsd,
        }),
      ),
      tariffs,
      nowMs,
    });
  }
  const maxReferenceImages = IMAGE_MODEL_REGISTRY[input.modelId]?.maxReferenceImages ?? 16;
  if (
    profile.referenceImageMicroUsd !== undefined &&
    (!Number.isInteger(referenceImageCount) ||
      referenceImageCount < 0 ||
      referenceImageCount > maxReferenceImages)
  ) {
    throw new Error(`referenceImageCount must be an integer between 0 and ${maxReferenceImages}`);
  }

  // gpt-image-2: (size bucket, quality) matrix. User's W×H rounds UP to
  // the nearest documented bucket by total pixel count.
  if (profile.sizeQualityMatrix) {
    const quality = input.quality ?? "medium";
    const pixels =
      input.aspectRatio === "auto"
        ? (profile.sizeQualityMatrix.autoMaxPixels ?? 1024 * 1024)
        : (input.width ?? 1024) * (input.height ?? 1024);
    const bucket = pickSizeQualityBucket(profile.sizeQualityMatrix.buckets, pixels);
    return buildQuote({
      profileId: binding.profileId,
      baseMicroUsd: bucket.microUsd[quality],
      multiplier,
      quantity: numberOfImages,
      microUsdOverride: binding.microUsdOverride,
      tariffs,
      nowMs,
    });
  }

  // gpt-image-1.5: (quality, aspectRatio) matrix. A missing combination falls
  // back to the 1:1 price for that quality so payload drift never bills $0.
  if (profile.qualityAspectMatrix) {
    const quality = input.quality ?? "medium";
    const ratio = input.aspectRatio ?? "1:1";
    const row = profile.qualityAspectMatrix[quality];
    const editRate = referenceImageCount > 0 ? profile.editQualityMicroUsd?.[quality] : undefined;
    const perImage = editRate ?? row?.[ratio] ?? row?.["1:1"] ?? profile.baseMicroUsd;
    return buildQuote({
      profileId: binding.profileId,
      baseMicroUsd: perImage,
      multiplier,
      quantity: numberOfImages,
      microUsdOverride: binding.microUsdOverride,
      tariffs,
      nowMs,
    });
  }

  const billableRefs = Math.max(0, referenceImageCount - (profile.freeReferenceImages ?? 0));
  const refMicroUsd = billableRefs * (profile.referenceImageMicroUsd ?? 0);
  const perImage =
    binding.microUsdOverride ??
    profile.sizeMicroUsdMatrix?.[input.imageSize ?? "1K"] ??
    profile.baseMicroUsd;
  return buildQuote({
    profileId: binding.profileId,
    baseMicroUsd: perImage + refMicroUsd,
    multiplier,
    quantity: numberOfImages,
    tariffs,
    nowMs,
  });
}

const generationDefaults: Partial<Record<PricingProfileId, VideoResolution>> = {
  "video-minimax-h3": "2k",
  "video-happywan": HAPPYWAN_DEFAULT_RESOLUTION,
  "video-happywan-prime": HAPPYWAN_DEFAULT_RESOLUTION,
  "video-kling-45": "1080p",
  "video-happy-horse": "1080p",
  "video-grok-imagine-1-5": "480p",
};

export function countVideoReferenceImages(input: {
  referenceImages?: readonly unknown[];
  referenceAssets?: readonly unknown[];
  startImage?: unknown;
  endImage?: unknown;
}): number {
  return (
    (input.referenceImages?.length ?? 0) +
    (input.referenceAssets?.length ?? 0) +
    (input.startImage ? 1 : 0) +
    (input.endImage ? 1 : 0)
  );
}

function quoteCatalogVideoMicroUsd(
  input: {
    modelId: CatalogVideoModelId;
    duration?: number;
    resolution?: VideoResolution;
    referenceImageCount?: number;
    referenceVideoSeconds?: readonly number[];
  },
  options?: QuoteRuntimeOptions,
): PriceQuote {
  const { tariffs, nowMs } = resolveQuoteRuntime(options);
  const resolved = resolveCatalogVideoModel(input.modelId, tariffs);
  if (!resolved) throw new Error(`No Cloud price for ${input.modelId}`);
  if (!resolved.available) {
    throw new Error(`Catalog video model ${input.modelId} is not available`);
  }
  const model = resolved.model;
  const resolution = input.resolution ?? model.defaultResolution;
  const rate = catalogVideoModelRate(model, resolution);
  if (rate === undefined) {
    throw new Error(`Unsupported resolution ${resolution} for ${input.modelId}`);
  }
  const duration = input.duration ?? model.defaultDuration;
  if (!Number.isInteger(duration) || !model.durations.includes(duration)) {
    throw new Error(`Unsupported duration ${duration} for ${input.modelId}`);
  }
  const referenceImageCount = input.referenceImageCount ?? 0;
  if (!Number.isInteger(referenceImageCount) || referenceImageCount < 0) {
    throw new Error("referenceImageCount must be a non-negative integer");
  }
  if (referenceImageCount > 0) {
    throw new Error(`Catalog video model ${input.modelId} accepts no reference images`);
  }
  if ((input.referenceVideoSeconds?.length ?? 0) > 0) {
    throw new Error(`Catalog video model ${input.modelId} accepts no reference video`);
  }
  return buildQuote({
    profileId: input.modelId,
    baseMicroUsd: rate,
    multiplier: 1,
    quantity: duration,
    tariffs,
    nowMs,
  });
}

export function quoteVideoMicroUsd(
  input: {
    modelId: VideoModel;
    duration?: number;
    resolution?: VideoResolution;
    referenceImageCount?: number;
    /** Input video clip durations in seconds for HappyWan and Muse Video 2. */
    referenceVideoSeconds?: readonly number[];
  },
  options?: QuoteRuntimeOptions,
): PriceQuote {
  if (isCatalogVideoModelId(input.modelId)) {
    return quoteCatalogVideoMicroUsd(
      {
        ...input,
        modelId: input.modelId,
      },
      options,
    );
  }
  const binding = VIDEO_MODEL_PRICING_MAP[input.modelId];
  if (!binding) throw new Error(`No Cloud price for ${input.modelId}`);
  const { tariffs, nowMs } = resolveQuoteRuntime(options);
  const base = PRICING_PROFILES[binding.profileId];
  const scalars = resolveEffectivePricingScalars(binding.profileId, tariffs);
  const duration = input.duration ?? 5;

  if (base.id === "video-muse-video-2" || base.id === "video-muse-video-2-fast") {
    const seconds = input.referenceVideoSeconds ?? [];
    if (seconds.some((s) => !Number.isFinite(s) || s <= 0))
      throw new Error("Invalid Muse Video 2 input duration");
    return buildQuote({
      profileId: binding.profileId,
      baseMicroUsd: scalars.baseMicroUsd,
      multiplier: 1,
      quantity: duration + seconds.reduce((sum, s) => sum + s, 0),
      tariffs,
      nowMs,
    });
  }

  if (base.resolutionDurationMicroUsdMatrix) {
    const resolution = input.resolution ?? generationDefaults[base.id] ?? "720p";
    const outputMicroUsd = videoDurationMicroUsd(base.id, resolution, duration, tariffs);
    const inputVideoSeconds = (input.referenceVideoSeconds ?? []).reduce(
      (sum, value) => sum + (Number.isFinite(value) && value > 0 ? value : 0),
      0,
    );
    const inputVideoMicroUsd =
      inputVideoSeconds > 0 && (base.id === "video-happywan" || base.id === "video-happywan-prime")
        ? Math.round(
            getHappyWanInputPerSecondMicroUsd(base.id, resolution, tariffs) *
              Math.ceil(inputVideoSeconds),
          )
        : 0;
    const referenceImageCount = input.referenceImageCount ?? 0;
    if (!Number.isInteger(referenceImageCount) || referenceImageCount < 0) {
      throw new Error("referenceImageCount must be a non-negative integer");
    }
    const billableRefImages = Math.max(0, referenceImageCount - (scalars.freeReferenceImages ?? 0));
    const refImageMicroUsd = billableRefImages * (scalars.referenceImageMicroUsd ?? 0);
    return buildQuote({
      profileId: binding.profileId,
      baseMicroUsd: outputMicroUsd + inputVideoMicroUsd + refImageMicroUsd,
      microUsdOverride: binding.microUsdOverride,
      tariffs,
      nowMs,
    });
  }

  // Per-duration table. Falls back to the per-second base × duration so
  // custom durations are still charged.
  if (base.durationMicroUsdMatrix) {
    const override = tariffs?.profiles[base.id]?.perSecondMicroUsd;
    const listed = override === undefined ? base.durationMicroUsdMatrix[duration] : undefined;
    return buildQuote({
      profileId: binding.profileId,
      baseMicroUsd: listed ?? scalars.baseMicroUsd * duration,
      microUsdOverride: binding.microUsdOverride,
      tariffs,
      nowMs,
    });
  }

  return buildQuote({
    profileId: binding.profileId,
    baseMicroUsd: scalars.baseMicroUsd,
    microUsdOverride: binding.microUsdOverride,
    tariffs,
    nowMs,
  });
}

const RESOLUTION_RATE_SOURCES: Partial<
  Record<PricingProfileId, Partial<Record<VideoResolution, VideoResolution>>>
> = {
  "video-happy-horse": { "480p": "720p", "768p": "720p", "2k": "1080p", "4k": "1080p" },
  "video-edit-happy-horse": { "480p": "720p", "768p": "720p", "2k": "1080p", "4k": "1080p" },
  "video-seedance-2": { "768p": "720p", "2k": "1080p", "4k": "1080p" },
  "video-seedance-2-6": { "480p": "720p", "768p": "720p", "2k": "1080p" },
  "video-pixverse-v7": { "768p": "720p", "4k": "2k" },
  "video-seedance-2-6-flash": { "768p": "720p", "2k": "1080p", "4k": "1080p" },
  ...SEEDANCE_2_5_RESOLUTION_RATE_SOURCES,
  "video-seedance-2-fast": { "768p": "720p", "1080p": "720p", "2k": "720p", "4k": "720p" },
  "video-minimax-h3": { "480p": "2k", "720p": "2k", "1080p": "2k", "4k": "2k" },
  "video-grok-imagine-1-5": { "768p": "720p", "2k": "1080p", "4k": "1080p" },
  "video-happywan": { "768p": "720p", "2k": "1080p", "4k": "1080p" },
  "video-happywan-prime": { "768p": "720p", "2k": "1080p", "4k": "1080p" },
};

function resolutionListMicroUsd(profileId: PricingProfileId, resolution: VideoResolution) {
  const aliases = RESOLUTION_RATE_SOURCES[profileId];
  if (!aliases) return undefined;
  const matrix = PRICING_PROFILES[profileId].resolutionDurationMicroUsdMatrix;
  const row = matrix?.[aliases[resolution] ?? resolution];
  if (!row) return undefined;
  for (const duration in row) {
    if (Object.hasOwn(row, duration)) return row[Number(duration)] / Number(duration);
  }
}

function getHappyWanInputPerSecondMicroUsd(
  profileId: "video-happywan" | "video-happywan-prime",
  resolution: VideoResolution,
  tariffs?: PricingTariffSnapshot | null,
): number {
  const tier = resolution === "480p" || resolution === "720p" ? resolution : "1080p";
  const override = tariffs?.profiles[profileId]?.inputResolutionPerSecondMicroUsd?.[tier];
  if (override !== undefined) return override;
  const rate =
    profileId === "video-happywan-prime"
      ? HAPPYWAN_PRIME_INPUT_USD_PER_SECOND[tier]
      : HAPPYWAN_STANDARD_USD_PER_SECOND[tier];
  return usdToMicroUsd(rate);
}

function videoDurationMicroUsd(
  profileId: PricingProfileId,
  resolution: VideoResolution,
  duration: number,
  tariffs?: PricingTariffSnapshot | null,
): number {
  const override = tariffs?.profiles[profileId]?.resolutionPerSecondMicroUsd?.[resolution];
  if (override !== undefined) return override * duration;
  const listed =
    PRICING_PROFILES[profileId].resolutionDurationMicroUsdMatrix?.[resolution]?.[duration];
  if (listed !== undefined) return listed;
  const baseMicroUsd = resolveEffectivePricingScalars(profileId, tariffs).baseMicroUsd;
  return (resolutionListMicroUsd(profileId, resolution) ?? baseMicroUsd) * duration;
}

export function quoteVideoToolMicroUsd(input: VideoToolInput, options?: QuoteRuntimeOptions) {
  const { tariffs, nowMs } = resolveQuoteRuntime(options);
  if (input.tool !== "upscale") {
    const profileId = "video-happywan";
    const output = videoDurationMicroUsd(
      profileId,
      input.resolution,
      videoEditDuration(input),
      tariffs,
    );
    const source =
      getHappyWanInputPerSecondMicroUsd(profileId, input.resolution, tariffs) * input.inputDuration;
    return buildQuote({ profileId, baseMicroUsd: Math.round(output + source), tariffs, nowMs });
  }
  const profile = getPricingProfile("video-upscale", tariffs);
  return buildQuote({
    profileId: profile.id,
    baseMicroUsd: profile.baseMicroUsd,
    multiplier: input.factor ** 2,
    quantity: (input.inputWidth * input.inputHeight * input.frames) / 1_000_000,
    tariffs,
    nowMs,
  });
}

export function quoteVideoEditMicroUsd(
  input: {
    duration?: number;
    resolution?: VideoResolution;
  },
  options?: QuoteRuntimeOptions,
): PriceQuote {
  const { tariffs, nowMs } = resolveQuoteRuntime(options);
  const duration = input.duration ?? 5;
  const resolution = input.resolution ?? DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION;
  const perCall = videoDurationMicroUsd("video-edit-happy-horse", resolution, duration, tariffs);
  return buildQuote({ profileId: "video-edit-happy-horse", baseMicroUsd: perCall, tariffs, nowMs });
}

export function quoteFixedOperationMicroUsd(
  operation: FixedOperationPricingId,
  options?: QuoteRuntimeOptions,
): PriceQuote {
  const { tariffs, nowMs } = resolveQuoteRuntime(options);
  const profile = getPricingProfile(operation, tariffs);
  return buildQuote({ profileId: profile.id, baseMicroUsd: profile.baseMicroUsd, tariffs, nowMs });
}

const SEEDREAM_LAYERIZE_1K_LIST_USD_PER_LAYER = 0.03375;
const SEEDREAM_LAYERIZE_2K_LIST_USD_PER_LAYER = 0.0675;
export const SEEDREAM_LAYERIZE_MAX_LAYERS = 17;

export function settleLayerizeFromReservation(
  reservedMicroUsd: number,
  layerCount: number,
  providerModel: string,
): number {
  const maximum =
    providerModel === NANO_BANANA_3_MODEL_ID
      ? NANO_BANANA_3_DECOMPOSE_MAX_LAYERS
      : SEEDREAM_LAYERIZE_MAX_LAYERS;
  const count = Math.min(maximum, Math.max(1, Math.trunc(layerCount)));
  return Math.round((reservedMicroUsd * count) / maximum);
}

/**
 * Layerize bills per returned layer. Submission reserves the price of the
 * 17-layer maximum; finalization settles to the returned layer count.
 */
export function quoteLayerizeMicroUsd(
  input: {
    layerCount?: number;
    mode?: DecomposeProcessingMode;
  },
  options?: QuoteRuntimeOptions,
): PriceQuote {
  const { tariffs, nowMs } = resolveQuoteRuntime(options);
  const profile = getPricingProfile("image-layerize", tariffs);
  const layerCount = Math.max(
    1,
    Math.min(SEEDREAM_LAYERIZE_MAX_LAYERS, input.layerCount ?? SEEDREAM_LAYERIZE_MAX_LAYERS),
  );
  const tier = input.mode === "quality" ? "2K" : "1K";
  const perLayer =
    profile.sizeMicroUsdMatrix?.[tier] ??
    usdToMicroUsd(
      input.mode === "quality"
        ? SEEDREAM_LAYERIZE_2K_LIST_USD_PER_LAYER
        : SEEDREAM_LAYERIZE_1K_LIST_USD_PER_LAYER,
    );

  return buildQuote({
    profileId: profile.id,
    baseMicroUsd: perLayer,
    quantity: layerCount,
    tariffs,
    nowMs,
  });
}

// Flux 2 Pro Outpaint list price (fal-ai/flux-2-pro/outpaint): $0.03 for the
// first output megapixel, then $0.015 per additional output megapixel, with
// output resolution rounded up by 1024×1024 megapixel units.
const FLUX_OUTPAINT_PIXELS_PER_MEGAPIXEL = 1024 * 1024;
const FLUX_OUTPAINT_ADDITIONAL_MEGAPIXEL_USD = 0.015;

export function quoteExpandMicroUsd(
  input: {
    targetWidth: number;
    targetHeight: number;
  },
  options?: QuoteRuntimeOptions,
): PriceQuote {
  const { tariffs, nowMs } = resolveQuoteRuntime(options);
  const profile = getPricingProfile("image-expand", tariffs);
  const outputPixels = Math.max(0, input.targetWidth * input.targetHeight);
  const billableOutputMegapixels = Math.max(
    1,
    Math.ceil(outputPixels / FLUX_OUTPAINT_PIXELS_PER_MEGAPIXEL),
  );
  const rawSupplierMicroUsd =
    profile.baseMicroUsd +
    (billableOutputMegapixels - 1) * usdToMicroUsd(FLUX_OUTPAINT_ADDITIONAL_MEGAPIXEL_USD);
  return buildQuote({
    profileId: profile.id,
    baseMicroUsd: rawSupplierMicroUsd / billableOutputMegapixels,
    multiplier: billableOutputMegapixels,
    tariffs,
    nowMs,
  });
}

// Upscale list price (fal-ai/seedvr/upscale/image): $0.001 per output megapixel.
export function quoteUpscaleMicroUsd(
  input: {
    inputWidth: number;
    inputHeight: number;
    factor: "x2" | "x4";
  },
  options?: QuoteRuntimeOptions,
): PriceQuote {
  const { tariffs, nowMs } = resolveQuoteRuntime(options);
  const profile = getPricingProfile("image-upscale", tariffs);
  const multiplier = input.factor === "x4" ? 16 : 4; // factor²
  const inputMegapixels = Math.max(0, (input.inputWidth * input.inputHeight) / 1_000_000);

  return buildQuote({
    profileId: profile.id,
    baseMicroUsd: profile.baseMicroUsd,
    multiplier,
    quantity: inputMegapixels,
    tariffs,
    nowMs,
  });
}

const NANO_BANANA_3_DECOMPOSE_REASONING_ALLOWANCE_USD = 0.0036;

/**
 * Nano Banana 3 masked inpaint quote: clamps input dimensions into NB3's valid
 * pixel budget, selects 1K (<= 1024x1024) or 2K tier, and bills 1 output plus
 * the base image, mask image, and up to 13 extra reference images (15 inputs max).
 */
export function quoteNanoBanana3InpaintMicroUsd(
  input: {
    inputWidth: number;
    inputHeight: number;
    extraReferenceCount?: number;
  },
  options?: QuoteRuntimeOptions,
): PriceQuote {
  const { tariffs, nowMs } = resolveQuoteRuntime(options);
  const clamped = clampNanoBanana3InpaintDimensions(input.inputWidth, input.inputHeight);
  const tier = clamped.width * clamped.height <= NANO_BANANA_3_INPAINT_1K_MAX_PIXELS ? "1K" : "2K";
  const extraReferences = Math.max(0, Math.min(13, Math.trunc(input.extraReferenceCount ?? 0)));
  const profile = getPricingProfile("image-nano3", tariffs);
  const tierOutputMicroUsd = profile.sizeMicroUsdMatrix?.[tier] ?? profile.baseMicroUsd;
  const baseMicroUsd =
    tierOutputMicroUsd + (2 + extraReferences) * (profile.referenceImageMicroUsd ?? 0);
  return buildQuote({
    profileId: profile.id,
    baseMicroUsd,
    quantity: 1,
    tariffs,
    nowMs,
  });
}

/**
 * Nano Banana 3 layer decomposition quote: bills per returned layer (clamped to 1..7)
 * at 1K for fast mode or 2K for quality/default mode, including the NB3 high-reasoning
 * and input-token allowance per layer.
 */
export function quoteNanoBanana3DecomposeMicroUsd(
  input: {
    layerCount?: number;
    mode?: DecomposeProcessingMode;
  },
  options?: QuoteRuntimeOptions,
): PriceQuote {
  const { tariffs, nowMs } = resolveQuoteRuntime(options);
  const tier = input.mode === "fast" ? "1K" : "2K";
  const rawCount = input.layerCount ?? NANO_BANANA_3_DECOMPOSE_MAX_LAYERS;
  const count = Math.max(1, Math.min(NANO_BANANA_3_DECOMPOSE_MAX_LAYERS, Math.trunc(rawCount)));
  const profile = getPricingProfile("image-nano3", tariffs);
  const tierOutputMicroUsd = profile.sizeMicroUsdMatrix?.[tier] ?? profile.baseMicroUsd;
  const perLayerMicroUsd =
    tierOutputMicroUsd + usdToMicroUsd(NANO_BANANA_3_DECOMPOSE_REASONING_ALLOWANCE_USD);
  return buildQuote({
    profileId: "image-nano3",
    baseMicroUsd: perLayerMicroUsd,
    quantity: count,
    tariffs,
    nowMs,
  });
}

/**
 * Nano Banana 3 upscale quote: bills 1 output at targetResolution (2K/4K/8K)
 * plus 1 input reference image.
 */
export function quoteNanoBanana3UpscaleMicroUsd(
  input: {
    targetResolution: NanoBanana3UpscaleResolution;
  },
  options?: QuoteRuntimeOptions,
): PriceQuote {
  return quoteImageMicroUsd(
    {
      modelId: NANO_BANANA_3_MODEL_ID,
      imageSize: input.targetResolution,
      numberOfImages: 1,
      referenceImageCount: 1,
    },
    options,
  );
}
