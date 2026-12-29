import { applyUsageMarkupUsd } from "./pricing";
import { ANGLE_MODEL_ID, TOOL_MODEL_REGISTRY } from "./tool-model-registry";

/** Date (YYYY-MM-DD) the competitor rates below were last read from their public pricing pages. */
export const COMPETITOR_RATES_CHECKED_AT = "2026-12-09";

export interface SupplierTransparencyRow {
  id: string;
  modelName: string;
  category: "image" | "video";
  spec: string;
  supplier: "APIMart" | "fal.ai";
  upstreamModelId: string;
  /** Supplier public list price. Berryon charges this plus the usage margin. */
  supplierListUsd: number;
  /** Seconds of video one run at this price returns. Video rows only. */
  durationSeconds?: number;
  /** Images one run at this price returns when it is more than one (a Midjourney grid). */
  imagesPerRun?: number;
  /** What Berryon Cloud charges from the balance: list price plus the usage margin. */
  berryonCloudEffectiveUsd: number;
  berryonSelfHostPlatformFeeUsd: 0;
  lovartStandardUsd: number | null;
  lovartProAnnualUsd: number | null;
  competitorAdvantageNote?: string;
}

type SupplierTransparencyRowInput = Omit<
  SupplierTransparencyRow,
  | "berryonCloudEffectiveUsd"
  | "berryonSelfHostPlatformFeeUsd"
  | "lovartStandardUsd"
  | "lovartProAnnualUsd"
> & {
  lovartStandardUsd?: number | null;
  lovartProAnnualUsd?: number | null;
};

function createSupplierRow(input: SupplierTransparencyRowInput): SupplierTransparencyRow {
  return {
    id: input.id,
    modelName: input.modelName,
    category: input.category,
    spec: input.spec,
    supplier: input.supplier,
    upstreamModelId: input.upstreamModelId,
    supplierListUsd: input.supplierListUsd,
    ...(input.durationSeconds !== undefined ? { durationSeconds: input.durationSeconds } : {}),
    ...(input.imagesPerRun !== undefined ? { imagesPerRun: input.imagesPerRun } : {}),
    berryonCloudEffectiveUsd: Number(applyUsageMarkupUsd(input.supplierListUsd).toFixed(4)),
    berryonSelfHostPlatformFeeUsd: 0,
    lovartStandardUsd: input.lovartStandardUsd ?? null,
    lovartProAnnualUsd: input.lovartProAnnualUsd ?? null,
    ...(input.competitorAdvantageNote !== undefined
      ? { competitorAdvantageNote: input.competitorAdvantageNote }
      : {}),
  };
}

/**
 * Competitor prices are the cheapest monthly plan's price per credit times the credits the
 * competitor's own pricing page lists for the same request: lovart.ai/pricing (model usage
 * table), read on COMPETITOR_RATES_CHECKED_AT.
 */
const LOVART_USD_PER_CREDIT = 19 / 2_000; // Starter, monthly: $19 for 2,000 credits

function lovartUsd(credits: number): number {
  return Number((credits * LOVART_USD_PER_CREDIT).toFixed(4));
}

const HEAVY_VIDEO_COMPETITOR_NOTE =
  "Lovart Pro Annual (about 0.41x-0.56x of Berryon Cloud on Seedance) and other annual plans can be cheaper on heavy video with an annual commitment.";

export const SUPPLIER_TRANSPARENCY_CATALOG: readonly SupplierTransparencyRow[] = [
  // Images
  createSupplierRow({
    id: "image-angle",
    modelName: TOOL_MODEL_REGISTRY[ANGLE_MODEL_ID].displayName,
    category: "image",
    spec: "1 MP",
    supplier: "fal.ai",
    upstreamModelId: ANGLE_MODEL_ID,
    supplierListUsd: 0.035,
  }),
  createSupplierRow({
    id: "nano-banana-3-1k",
    modelName: "Nano Banana 3",
    category: "image",
    spec: "1K",
    supplier: "APIMart",
    upstreamModelId: "gemini-nano-banana-3",
    supplierListUsd: 0.0336,
  }),
  createSupplierRow({
    id: "nano-banana-3-2k",
    modelName: "Nano Banana 3",
    category: "image",
    spec: "2K",
    supplier: "APIMart",
    upstreamModelId: "gemini-nano-banana-3",
    supplierListUsd: 0.0504,
  }),
  createSupplierRow({
    id: "nano-banana-3-4k",
    modelName: "Nano Banana 3",
    category: "image",
    spec: "4K",
    supplier: "APIMart",
    upstreamModelId: "gemini-nano-banana-3",
    supplierListUsd: 0.1134,
  }),
  createSupplierRow({
    id: "nano-banana-3-8k",
    modelName: "Nano Banana 3",
    category: "image",
    spec: "8K",
    supplier: "APIMart",
    upstreamModelId: "gemini-nano-banana-3",
    supplierListUsd: 0.3402,
  }),
  createSupplierRow({
    id: "nano-banana-2-1k",
    modelName: "Nano Banana 2",
    category: "image",
    spec: "1K",
    supplier: "APIMart",
    upstreamModelId: "gemini-3.1-flash-image-preview",
    supplierListUsd: 0.015,
    lovartStandardUsd: lovartUsd(8),
  }),
  createSupplierRow({
    id: "nano-banana-2-2k",
    modelName: "Nano Banana 2",
    category: "image",
    spec: "2K",
    supplier: "APIMart",
    upstreamModelId: "gemini-3.1-flash-image-preview",
    supplierListUsd: 0.0175,
    lovartStandardUsd: lovartUsd(12),
  }),
  createSupplierRow({
    id: "nano-banana-2-4k",
    modelName: "Nano Banana 2",
    category: "image",
    spec: "4K",
    supplier: "APIMart",
    upstreamModelId: "gemini-3.1-flash-image-preview",
    supplierListUsd: 0.0225,
    lovartStandardUsd: lovartUsd(18),
  }),
  createSupplierRow({
    id: "nano-banana-pro-1k",
    modelName: "Nano Banana Pro",
    category: "image",
    spec: "1K",
    supplier: "APIMart",
    upstreamModelId: "gemini-3-pro-image-preview",
    supplierListUsd: 0.025,
    lovartStandardUsd: lovartUsd(14),
  }),
  createSupplierRow({
    id: "nano-banana-pro-2k",
    modelName: "Nano Banana Pro",
    category: "image",
    spec: "2K",
    supplier: "APIMart",
    upstreamModelId: "gemini-3-pro-image-preview",
    supplierListUsd: 0.025,
    lovartStandardUsd: lovartUsd(14),
  }),
  createSupplierRow({
    id: "nano-banana-pro-4k",
    modelName: "Nano Banana Pro",
    category: "image",
    spec: "4K",
    supplier: "APIMart",
    upstreamModelId: "gemini-3-pro-image-preview",
    supplierListUsd: 0.0375,
    lovartStandardUsd: lovartUsd(24),
  }),
  createSupplierRow({
    id: "gpt-image-2.6-flare-low-1k",
    modelName: "GPT Image 2.6 Flare",
    category: "image",
    spec: "Low 1K",
    supplier: "APIMart",
    upstreamModelId: "gpt-image-2.6-flare",
    supplierListUsd: 0.0199,
    lovartStandardUsd: lovartUsd(3),
  }),
  createSupplierRow({
    id: "gpt-image-2.6-flare-med-1k",
    modelName: "GPT Image 2.6 Flare",
    category: "image",
    spec: "Med 1K",
    supplier: "APIMart",
    upstreamModelId: "gpt-image-2.6-flare",
    supplierListUsd: 0.0349,
    lovartStandardUsd: lovartUsd(6),
  }),
  createSupplierRow({
    id: "gpt-image-2.6-flare-high-1k",
    modelName: "GPT Image 2.6 Flare",
    category: "image",
    spec: "High 1K",
    supplier: "APIMart",
    upstreamModelId: "gpt-image-2.6-flare",
    supplierListUsd: 0.1199,
  }),
  createSupplierRow({
    id: "seedream-5-pro-1k",
    modelName: "Seedream 5 Pro",
    category: "image",
    spec: "1K",
    supplier: "APIMart",
    upstreamModelId: "doubao-seedream-5-0-pro",
    supplierListUsd: 0.045,
    lovartStandardUsd: lovartUsd(8),
  }),
  createSupplierRow({
    id: "seedream-5-pro-2k",
    modelName: "Seedream 5 Pro",
    category: "image",
    spec: "2K",
    supplier: "APIMart",
    upstreamModelId: "doubao-seedream-5-0-pro",
    supplierListUsd: 0.09,
    lovartStandardUsd: lovartUsd(16),
  }),
  createSupplierRow({
    id: "muse-image-2-1k",
    modelName: "Meta Muse Image 2",
    category: "image",
    spec: "1K",
    supplier: "APIMart",
    upstreamModelId: "muse-image-2-ext",
    supplierListUsd: 0.01,
  }),
  createSupplierRow({
    id: "muse-image-2-2k",
    modelName: "Meta Muse Image 2",
    category: "image",
    spec: "2K",
    supplier: "APIMart",
    upstreamModelId: "muse-image-2-ext",
    supplierListUsd: 0.01,
  }),
  createSupplierRow({
    id: "seedream-5.5-1k",
    modelName: "Seedream 5.5",
    category: "image",
    spec: "1K",
    supplier: "APIMart",
    upstreamModelId: "seedream-5-5",
    supplierListUsd: 0.02,
  }),
  createSupplierRow({
    id: "seedream-5.5-2k",
    modelName: "Seedream 5.5",
    category: "image",
    spec: "2K",
    supplier: "APIMart",
    upstreamModelId: "seedream-5-5",
    supplierListUsd: 0.035,
  }),
  createSupplierRow({
    id: "seedream-5-lite-2k",
    modelName: "Seedream 5 Lite",
    category: "image",
    spec: "2K",
    supplier: "APIMart",
    upstreamModelId: "doubao-seedream-5-0-lite",
    supplierListUsd: 0.035,
  }),
  createSupplierRow({
    id: "midjourney-4-grid",
    modelName: "Midjourney",
    category: "image",
    spec: "4-image grid",
    supplier: "APIMart",
    upstreamModelId: "midjourney",
    supplierListUsd: 0.0688,
    imagesPerRun: 4,
  }),

  // Videos
  createSupplierRow({
    id: "seedance-2.0-480p-5s",
    modelName: "Seedance 2.0",
    category: "video",
    spec: "480p · 5s",
    supplier: "APIMart",
    upstreamModelId: "seedance-2.0",
    supplierListUsd: 0.33,
    lovartStandardUsd: lovartUsd(40),
    durationSeconds: 5,
    competitorAdvantageNote: HEAVY_VIDEO_COMPETITOR_NOTE,
  }),
  createSupplierRow({
    id: "seedance-2.0-720p-5s",
    modelName: "Seedance 2.0",
    category: "video",
    spec: "720p · 5s",
    supplier: "APIMart",
    upstreamModelId: "seedance-2.0",
    supplierListUsd: 0.71,
    lovartStandardUsd: lovartUsd(90),
    durationSeconds: 5,
    competitorAdvantageNote: HEAVY_VIDEO_COMPETITOR_NOTE,
  }),
  createSupplierRow({
    id: "seedance-2.6-720p-5s",
    modelName: "Seedance 2.6",
    category: "video",
    spec: "720p · 5s",
    supplier: "APIMart",
    upstreamModelId: "seedance-2-6",
    supplierListUsd: 1.2636,
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "seedance-2.6-1080p-5s",
    modelName: "Seedance 2.6",
    category: "video",
    spec: "1080p · 5s",
    supplier: "APIMart",
    upstreamModelId: "seedance-2-6",
    supplierListUsd: 3.1104,
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "seedance-2.6-4k-5s",
    modelName: "Seedance 2.6",
    category: "video",
    spec: "4K · 5s",
    supplier: "APIMart",
    upstreamModelId: "seedance-2-6",
    supplierListUsd: 5.0544,
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "pixverse-v7-480p-5s",
    modelName: "PixVerse V7",
    category: "video",
    spec: "480p · 5s",
    supplier: "APIMart",
    upstreamModelId: "pixverse-v7",
    supplierListUsd: 0.18,
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "pixverse-v7-720p-5s",
    modelName: "PixVerse V7",
    category: "video",
    spec: "720p · 5s",
    supplier: "APIMart",
    upstreamModelId: "pixverse-v7",
    supplierListUsd: 0.355,
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "pixverse-v7-1080p-5s",
    modelName: "PixVerse V7",
    category: "video",
    spec: "1080p · 5s",
    supplier: "APIMart",
    upstreamModelId: "pixverse-v7",
    supplierListUsd: 0.71,
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "pixverse-v7-2k-5s",
    modelName: "PixVerse V7",
    category: "video",
    spec: "2k · 5s",
    supplier: "APIMart",
    upstreamModelId: "pixverse-v7",
    supplierListUsd: 1.335,
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "seedance-2.6-flash-480p-5s",
    modelName: "Seedance 2.6 Flash",
    category: "video",
    spec: "480p · 5s",
    supplier: "APIMart",
    upstreamModelId: "seedance-2-6-flash",
    supplierListUsd: 0.2496,
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "seedance-2.6-flash-720p-5s",
    modelName: "Seedance 2.6 Flash",
    category: "video",
    spec: "720p · 5s",
    supplier: "APIMart",
    upstreamModelId: "seedance-2-6-flash",
    supplierListUsd: 0.5076,
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "seedance-2.6-flash-1080p-5s",
    modelName: "Seedance 2.6 Flash",
    category: "video",
    spec: "1080p · 5s",
    supplier: "APIMart",
    upstreamModelId: "seedance-2-6-flash",
    supplierListUsd: 1.0204,
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "seedance-2.5-480p-5s",
    modelName: "Seedance 2.5",
    category: "video",
    spec: "480p · 5s",
    supplier: "APIMart",
    upstreamModelId: "seedance-2.5",
    supplierListUsd: 0.6005,
    lovartStandardUsd: lovartUsd(80),
    durationSeconds: 5,
    competitorAdvantageNote: HEAVY_VIDEO_COMPETITOR_NOTE,
  }),
  createSupplierRow({
    id: "seedance-2.5-720p-5s",
    modelName: "Seedance 2.5",
    category: "video",
    spec: "720p · 5s",
    supplier: "APIMart",
    upstreamModelId: "seedance-2.5",
    supplierListUsd: 1.35,
    lovartStandardUsd: lovartUsd(175),
    durationSeconds: 5,
    competitorAdvantageNote: HEAVY_VIDEO_COMPETITOR_NOTE,
  }),
  createSupplierRow({
    id: "seedance-2.5-1080p-5s",
    modelName: "Seedance 2.5",
    category: "video",
    spec: "1080p · 5s",
    supplier: "APIMart",
    upstreamModelId: "seedance-2.5",
    supplierListUsd: 3.34125,
    lovartStandardUsd: lovartUsd(425),
    durationSeconds: 5,
    competitorAdvantageNote: HEAVY_VIDEO_COMPETITOR_NOTE,
  }),
  createSupplierRow({
    id: "kling-v3-pro-5s",
    modelName: "Kling v3 Pro",
    category: "video",
    spec: "5s",
    supplier: "APIMart",
    upstreamModelId: "kling-v3",
    supplierListUsd: 0.56,
    lovartStandardUsd: lovartUsd(60),
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "veo-3.1-fast-4s",
    modelName: "Veo 3.1 Fast",
    category: "video",
    spec: "4s",
    supplier: "APIMart",
    upstreamModelId: "veo3.1-fast-official",
    supplierListUsd: 0.4,
    lovartStandardUsd: lovartUsd(40),
    durationSeconds: 4,
  }),
  createSupplierRow({
    id: "veo-3.1-4s",
    modelName: "Veo 3.1",
    category: "video",
    spec: "4s",
    supplier: "APIMart",
    upstreamModelId: "veo3.1-quality-official",
    supplierListUsd: 0.8,
    lovartStandardUsd: lovartUsd(104),
    durationSeconds: 4,
  }),
  createSupplierRow({
    id: "magi-2-1080p-5s",
    modelName: "MAGI-2",
    category: "video",
    spec: "1080p · 5s",
    supplier: "APIMart",
    upstreamModelId: "magi-2",
    supplierListUsd: 0.4,
    durationSeconds: 5,
    competitorAdvantageNote:
      "Heavy annual competitor plans (Lovart Pro Annual) can be lower per-second with an annual commitment.",
  }),
  createSupplierRow({
    id: "muse-video-2-720p-5s",
    modelName: "Meta Muse Video 2",
    category: "video",
    spec: "720p · 5s",
    supplier: "APIMart",
    upstreamModelId: "muse-video-2-ext",
    supplierListUsd: 0.075,
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "minimax-h3-768p-5s",
    modelName: "MiniMax H3",
    category: "video",
    spec: "768p · 5s",
    supplier: "APIMart",
    upstreamModelId: "minimax-h3",
    supplierListUsd: 0.4,
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "happywan-720p-5s",
    modelName: "HappyWan",
    category: "video",
    spec: "720p · 5s",
    supplier: "APIMart",
    upstreamModelId: "happywan",
    supplierListUsd: 0.5,
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "happywan-1080p-5s",
    modelName: "HappyWan",
    category: "video",
    spec: "1080p · 5s",
    supplier: "APIMart",
    upstreamModelId: "happywan",
    supplierListUsd: 1.0,
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "happywan-prime-720p-5s",
    modelName: "HappyWan Prime",
    category: "video",
    spec: "720p · 5s",
    supplier: "APIMart",
    upstreamModelId: "happywan-prime",
    supplierListUsd: 0.7,
    durationSeconds: 5,
  }),
  createSupplierRow({
    id: "happywan-prime-1080p-5s",
    modelName: "HappyWan Prime",
    category: "video",
    spec: "1080p · 5s",
    supplier: "APIMart",
    upstreamModelId: "happywan-prime",
    supplierListUsd: 1.4,
    durationSeconds: 5,
  }),
];
