import { BERRYON_CREDIT_PARITY_USD, BERRYON_TOPUP_FEE_RATE } from "./pricing";

export interface SupplierTransparencyRow {
  id: string;
  modelName: string;
  category: "image" | "video";
  spec: string;
  supplier: "APIMart" | "fal.ai";
  upstreamModelId: string;
  supplierListUsd: number;
  berryonCredits: number;
  berryonCloudEffectiveUsd: number;
  berryonBilledUsd: number;
  berryonSelfHostPlatformFeeUsd: 0;
  lovartStandardUsd: number | null;
  lovartProAnnualUsd: number | null;
  renoiseStandardUsd: number | null;
  renoiseAdvancedAnnualUsd: number | null;
  competitorAdvantageNote?: string;
}

type SupplierTransparencyRowInput = Omit<
  SupplierTransparencyRow,
  | "berryonCloudEffectiveUsd"
  | "berryonBilledUsd"
  | "berryonSelfHostPlatformFeeUsd"
  | "lovartStandardUsd"
  | "lovartProAnnualUsd"
  | "renoiseStandardUsd"
  | "renoiseAdvancedAnnualUsd"
> & {
  lovartStandardUsd?: number | null;
  lovartProAnnualUsd?: number | null;
  renoiseStandardUsd?: number | null;
  renoiseAdvancedAnnualUsd?: number | null;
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
    berryonCredits: input.berryonCredits,
    berryonCloudEffectiveUsd: Number(
      (input.supplierListUsd * (1 + BERRYON_TOPUP_FEE_RATE)).toFixed(4),
    ),
    berryonBilledUsd: Number(
      (input.berryonCredits * BERRYON_CREDIT_PARITY_USD * (1 + BERRYON_TOPUP_FEE_RATE)).toFixed(4),
    ),
    berryonSelfHostPlatformFeeUsd: 0,
    lovartStandardUsd: input.lovartStandardUsd ?? null,
    lovartProAnnualUsd: input.lovartProAnnualUsd ?? null,
    renoiseStandardUsd: input.renoiseStandardUsd ?? null,
    renoiseAdvancedAnnualUsd: input.renoiseAdvancedAnnualUsd ?? null,
    ...(input.competitorAdvantageNote !== undefined
      ? { competitorAdvantageNote: input.competitorAdvantageNote }
      : {}),
  };
}

const HEAVY_VIDEO_COMPETITOR_NOTE =
  "Lovart Pro Annual (~0.55x-0.90x heavy annual rate) or Renoise Advanced Annual (~0.46x-0.85x) can be cheaper than Berryon Cloud on heavy video with an annual commitment.";

export const SUPPLIER_TRANSPARENCY_CATALOG: readonly SupplierTransparencyRow[] = [
  // Images
  createSupplierRow({
    id: "nano-banana-2-1k",
    modelName: "Nano Banana 2",
    category: "image",
    spec: "1K",
    supplier: "APIMart",
    upstreamModelId: "gemini-3.1-flash-image-preview",
    supplierListUsd: 0.015,
    berryonCredits: 2,
    lovartStandardUsd: 0.076,
  }),
  createSupplierRow({
    id: "nano-banana-2-2k",
    modelName: "Nano Banana 2",
    category: "image",
    spec: "2K",
    supplier: "APIMart",
    upstreamModelId: "gemini-3.1-flash-image-preview",
    supplierListUsd: 0.0175,
    berryonCredits: 2,
  }),
  createSupplierRow({
    id: "nano-banana-2-4k",
    modelName: "Nano Banana 2",
    category: "image",
    spec: "4K",
    supplier: "APIMart",
    upstreamModelId: "gemini-3.1-flash-image-preview",
    supplierListUsd: 0.0225,
    berryonCredits: 3,
  }),
  createSupplierRow({
    id: "nano-banana-pro-1k",
    modelName: "Nano Banana Pro",
    category: "image",
    spec: "1K",
    supplier: "APIMart",
    upstreamModelId: "gemini-3-pro-image-preview",
    supplierListUsd: 0.025,
    berryonCredits: 3,
    lovartStandardUsd: 0.133,
    renoiseStandardUsd: 0.267,
  }),
  createSupplierRow({
    id: "nano-banana-pro-2k",
    modelName: "Nano Banana Pro",
    category: "image",
    spec: "2K",
    supplier: "APIMart",
    upstreamModelId: "gemini-3-pro-image-preview",
    supplierListUsd: 0.025,
    berryonCredits: 3,
  }),
  createSupplierRow({
    id: "nano-banana-pro-4k",
    modelName: "Nano Banana Pro",
    category: "image",
    spec: "4K",
    supplier: "APIMart",
    upstreamModelId: "gemini-3-pro-image-preview",
    supplierListUsd: 0.0375,
    berryonCredits: 4,
  }),
  createSupplierRow({
    id: "gpt-image-2.6-flare-low-1k",
    modelName: "GPT Image 2.6 Flare",
    category: "image",
    spec: "Low 1K",
    supplier: "APIMart",
    upstreamModelId: "gpt-image-2.6-flare",
    supplierListUsd: 0.0199,
    berryonCredits: 2,
  }),
  createSupplierRow({
    id: "gpt-image-2.6-flare-med-1k",
    modelName: "GPT Image 2.6 Flare",
    category: "image",
    spec: "Med 1K",
    supplier: "APIMart",
    upstreamModelId: "gpt-image-2.6-flare",
    supplierListUsd: 0.0349,
    berryonCredits: 4,
  }),
  createSupplierRow({
    id: "gpt-image-2.6-flare-high-1k",
    modelName: "GPT Image 2.6 Flare",
    category: "image",
    spec: "High 1K",
    supplier: "APIMart",
    upstreamModelId: "gpt-image-2.6-flare",
    supplierListUsd: 0.1199,
    berryonCredits: 12,
  }),
  createSupplierRow({
    id: "seedream-5-pro-1k",
    modelName: "Seedream 5 Pro",
    category: "image",
    spec: "1K",
    supplier: "APIMart",
    upstreamModelId: "doubao-seedream-5-0-pro",
    supplierListUsd: 0.045,
    berryonCredits: 5,
  }),
  createSupplierRow({
    id: "seedream-5-pro-2k",
    modelName: "Seedream 5 Pro",
    category: "image",
    spec: "2K",
    supplier: "APIMart",
    upstreamModelId: "doubao-seedream-5-0-pro",
    supplierListUsd: 0.09,
    berryonCredits: 9,
  }),
  createSupplierRow({
    id: "seedream-5.5-1k",
    modelName: "Seedream 5.5",
    category: "image",
    spec: "1K",
    supplier: "APIMart",
    upstreamModelId: "seedream-5-5",
    supplierListUsd: 0.02,
    berryonCredits: 2,
  }),
  createSupplierRow({
    id: "seedream-5.5-2k",
    modelName: "Seedream 5.5",
    category: "image",
    spec: "2K",
    supplier: "APIMart",
    upstreamModelId: "seedream-5-5",
    supplierListUsd: 0.035,
    berryonCredits: 4,
  }),
  createSupplierRow({
    id: "seedream-5-lite-2k",
    modelName: "Seedream 5 Lite",
    category: "image",
    spec: "2K",
    supplier: "APIMart",
    upstreamModelId: "doubao-seedream-5-0-lite",
    supplierListUsd: 0.035,
    berryonCredits: 4,
  }),
  createSupplierRow({
    id: "midjourney-4-grid",
    modelName: "Midjourney",
    category: "image",
    spec: "4-image grid",
    supplier: "APIMart",
    upstreamModelId: "midjourney",
    supplierListUsd: 0.0688,
    berryonCredits: 8,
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
    berryonCredits: 33,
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
    berryonCredits: 71,
    competitorAdvantageNote: HEAVY_VIDEO_COMPETITOR_NOTE,
  }),
  createSupplierRow({
    id: "seedance-2.5-480p-5s",
    modelName: "Seedance 2.5",
    category: "video",
    spec: "480p · 5s",
    supplier: "APIMart",
    upstreamModelId: "seedance-2.5",
    supplierListUsd: 0.484,
    berryonCredits: 49,
    competitorAdvantageNote: HEAVY_VIDEO_COMPETITOR_NOTE,
  }),
  createSupplierRow({
    id: "seedance-2.5-720p-5s",
    modelName: "Seedance 2.5",
    category: "video",
    spec: "720p · 5s",
    supplier: "APIMart",
    upstreamModelId: "seedance-2.5",
    supplierListUsd: 1.08,
    berryonCredits: 108,
    competitorAdvantageNote: HEAVY_VIDEO_COMPETITOR_NOTE,
  }),
  createSupplierRow({
    id: "seedance-2.5-1080p-5s",
    modelName: "Seedance 2.5",
    category: "video",
    spec: "1080p · 5s",
    supplier: "APIMart",
    upstreamModelId: "seedance-2.5",
    supplierListUsd: 2.673,
    berryonCredits: 268,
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
    berryonCredits: 56,
  }),
  createSupplierRow({
    id: "veo-3.1-fast-4s",
    modelName: "Veo 3.1 Fast",
    category: "video",
    spec: "4s",
    supplier: "APIMart",
    upstreamModelId: "veo3.1-fast-official",
    supplierListUsd: 0.4,
    berryonCredits: 40,
  }),
  createSupplierRow({
    id: "veo-3.1-4s",
    modelName: "Veo 3.1",
    category: "video",
    spec: "4s",
    supplier: "APIMart",
    upstreamModelId: "veo3.1-quality-official",
    supplierListUsd: 0.8,
    berryonCredits: 80,
  }),
  createSupplierRow({
    id: "magi-2-1080p-5s",
    modelName: "MAGI-2",
    category: "video",
    spec: "1080p · 5s",
    supplier: "APIMart",
    upstreamModelId: "magi-2",
    supplierListUsd: 0.4,
    berryonCredits: 40,
    competitorAdvantageNote:
      "Heavy annual competitor plans (Lovart Pro Annual or Renoise Advanced Annual) can be lower per-second with an annual commitment.",
  }),
  createSupplierRow({
    id: "minimax-h3-768p-5s",
    modelName: "MiniMax H3",
    category: "video",
    spec: "768p · 5s",
    supplier: "APIMart",
    upstreamModelId: "minimax-h3",
    supplierListUsd: 0.2856,
    berryonCredits: 29,
  }),
];
