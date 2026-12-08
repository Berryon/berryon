import {
  type AIModel,
  type AspectRatio,
  BERRYON_TOPUP_FEE_RATE,
  getDefaultGptImage2Dimensions,
  type ImageQuality,
  type ImageSize,
  MAGI_2_MODEL_ID,
  quoteFixedOperationMicroUsd,
  quoteImageMicroUsd,
  quoteLayerizeMicroUsd,
  quoteUpscaleMicroUsd,
  quoteVideoMicroUsd,
  SUPPLIER_TRANSPARENCY_CATALOG,
  type VideoModel,
  type VideoResolution,
} from "@repo/shared";
import { formatQuoteUsd } from "./format-usd";
import { estimateMarketingToolMicroUsd } from "./marketing-tools-api";

/**
 * Public copy quotes prices from the same functions the checkout and the
 * generators use, so a page can never disagree with what a run is charged.
 */

/** One image at the tool-page defaults (1K, medium quality), formatted as USD. */
export function imageRunPrice(modelId: string, aspectRatio = "1:1"): string {
  const microUsd = estimateMarketingToolMicroUsd(undefined, { modelId, aspectRatio });
  if (microUsd === null)
    throw new Error(`No marketing image quote for ${modelId} at ${aspectRatio}`);
  return formatQuoteUsd(microUsd);
}

/** Background removal, a flat price per image. */
export function backgroundRemovalPrice(): string {
  return formatQuoteUsd(quoteFixedOperationMicroUsd("background-remove").microUsd);
}

/** Upscaling is billed per megapixel of output. */
export function upscalePerOutputMegapixelPrice(): string {
  return formatQuoteUsd(quoteFixedOperationMicroUsd("image-upscale").microUsd);
}

/** A 2× upscale of a 1-megapixel photo (1000 × 1000). Larger photos cost more. */
export function upscaleOneMegapixelPrice(): string {
  return formatQuoteUsd(
    quoteUpscaleMicroUsd({ inputWidth: 1000, inputHeight: 1000, factor: "x2" }).microUsd,
  );
}

const COMMON_RATIOS: readonly AspectRatio[] = ["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16"];

/**
 * One 1K image at the given quality, as "$0.05" or "$0.05 to $0.06" when the
 * price depends on the aspect ratio across the common ratios.
 */
export function imageQualityPriceRange(
  modelId: AIModel,
  quality: ImageQuality,
  ratios: readonly AspectRatio[] = COMMON_RATIOS,
): string {
  const prices = ratios.map(
    (aspectRatio) =>
      quoteImageMicroUsd({
        modelId,
        aspectRatio,
        imageSize: "1K",
        numberOfImages: 1,
        quality,
        ...(getDefaultGptImage2Dimensions(aspectRatio) ?? {}),
      }).microUsd,
  );
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  return low === high ? formatQuoteUsd(low) : `${formatQuoteUsd(low)} to ${formatQuoteUsd(high)}`;
}

/** One image of a model at a fixed output size, as USD. */
export function imageSizePrice(
  modelId: AIModel,
  imageSize: ImageSize,
  aspectRatio: AspectRatio = "1:1",
): string {
  return formatQuoteUsd(
    quoteImageMicroUsd({ modelId, aspectRatio, imageSize, numberOfImages: 1 }).microUsd,
  );
}

/** One video clip, formatted as USD. */
export function videoRunPrice(
  modelId: VideoModel,
  duration: number,
  resolution?: VideoResolution,
): string {
  return formatQuoteUsd(quoteVideoMicroUsd({ modelId, duration, resolution }).microUsd);
}

/** MAGI-2 bills per output second; this checks the clip lengths copy quotes against that rate. */
function magi2PerSecondPrice(): string {
  const microUsd = quoteVideoMicroUsd({
    modelId: MAGI_2_MODEL_ID,
    duration: 5,
    resolution: "1080p",
  }).microUsd;
  if (
    microUsd !==
    quoteVideoMicroUsd({ modelId: MAGI_2_MODEL_ID, duration: 30, resolution: "1080p" }).microUsd / 6
  ) {
    throw new Error("MAGI-2 is no longer a flat per-second price; update the marketing copy");
  }
  return formatQuoteUsd(microUsd / 5);
}

/** Prices that more than one page and locale quote. Computed once from the shared quotes. */
export const MARKETING_PRICES = {
  removeBackground: backgroundRemovalPrice(),
  upscaleOneMegapixel: upscaleOneMegapixelPrice(),
  upscalePerMegapixel: upscalePerOutputMegapixelPrice(),
  logo: imageRunPrice("gpt-image-2.6-flare"),
  logoAlt: imageRunPrice("nano-banana-2.1"),
  characterSheet: imageRunPrice("gpt-image-2.6-flare", "4:5"),
  gptImage2Low: imageQualityPriceRange("gpt-image-2", "low"),
  gptImage2Medium: imageQualityPriceRange("gpt-image-2", "medium"),
  gptImage2High: imageQualityPriceRange("gpt-image-2", "high"),
  seedream5Lite: imageSizePrice("seedream-5-lite", "2K"),
  seedream5Pro1K: imageSizePrice("seedream-5-pro", "1K"),
  seedream5Pro2K: imageSizePrice("seedream-5-pro", "2K"),
  seedream55Price1K: imageSizePrice("seedream-5.5", "1K"),
  seedream55Price2K: imageSizePrice("seedream-5.5", "2K"),
  klingImage: imageSizePrice("kling-v4-image", "2K"),
  /** What a Layerize run reserves up front: the 17-layer maximum. */
  layerizePerLayer: formatQuoteUsd(quoteLayerizeMicroUsd({ layerCount: 1 }).microUsd),
  layerizeReserve: formatQuoteUsd(quoteLayerizeMicroUsd({}).microUsd),
  briaDelayer: formatQuoteUsd(quoteFixedOperationMicroUsd("image-bria-delayer").microUsd),
  seedance25FlashDefaultClip: videoRunPrice("seedance-2-5-flash", 5, "720p"),
  ideogramLow: imageQualityPriceRange("ideogram-4.5", "low"),
  ideogramMedium: imageQualityPriceRange("ideogram-4.5", "medium"),
  ideogramHigh: imageQualityPriceRange("ideogram-4.5", "high"),
  flux3Image: imageSizePrice("flux-3-image", "1K"),
  magi2PerSecond: magi2PerSecondPrice(),
  magi2Clip5s: videoRunPrice(MAGI_2_MODEL_ID, 5, "1080p"),
  magi2Clip30s: videoRunPrice(MAGI_2_MODEL_ID, 30, "1080p"),
} as const;

/**
 * How many times higher the published standard rates of Lovart and Renoise are than
 * Berryon's billed price (supplier list price plus the 5.5% top-up fee, without the
 * $0.40 per top-up), over the Nano Banana rows that have a published competitor rate.
 */
export function nanoBananaAdvantageRange(): string {
  const ratios: number[] = [];
  for (const row of SUPPLIER_TRANSPARENCY_CATALOG) {
    if (!row.modelName.startsWith("Nano Banana")) continue;
    const billed = row.supplierListUsd * (1 + BERRYON_TOPUP_FEE_RATE);
    for (const rate of [row.lovartStandardUsd, row.renoiseStandardUsd]) {
      if (rate !== null) ratios.push(rate / billed);
    }
  }
  if (ratios.length === 0) throw new Error("No Nano Banana competitor rates in the catalog");
  return `${Math.min(...ratios).toFixed(1)}x–${Math.max(...ratios).toFixed(1)}x`;
}
