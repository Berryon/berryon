import {
  BERRYON_CREDIT_PARITY_USD,
  BERRYON_MIN_TOPUP_USD,
  BERRYON_TOPUP_FEE_RATE,
  BERRYON_TOPUP_FIXED_FEE_USD,
  calculateTopUpChargeUsd,
} from "@repo/shared";

export type SupplierCategory = "image" | "video";
export type UpstreamSupplier = "APIMart" | "fal.ai";

export interface SupplierTransparencyRow {
  id: string;
  model: string;
  spec: string;
  category: SupplierCategory;
  supplier: UpstreamSupplier;
  supplierListUsd: number;
  berryonCloudUsd: number;
  berryonSelfHostFeeUsd: 0;
  lovartSummary?: string;
  lovartRatio?: string;
  renoiseSummary?: string;
  renoiseRatio?: string;
  competitorCanBeatPayg?: boolean;
}

export const CLOUD_TOPUP_FEE_RATE = BERRYON_TOPUP_FEE_RATE;
export const CLOUD_TOPUP_FIXED_FEE_USD = BERRYON_TOPUP_FIXED_FEE_USD;
export const CLOUD_TOPUP_MIN_USD = BERRYON_MIN_TOPUP_USD;
export const USD_PER_CREDIT = BERRYON_CREDIT_PARITY_USD;
export const CREDITS_PER_USD = 100;
export const TOPUP_SIMULATOR_PRESETS = [20, 50, 100] as const;

export interface TopUpSimulation {
  creditValueUsd: number;
  percentageFeeUsd: number;
  fixedFeeUsd: number;
  totalChargeUsd: number;
  creditsGranted: number;
  effectiveUsdPerCredit: number;
}

export function simulateTopUp(creditValueUsd: number): TopUpSimulation {
  const safeUsd = Math.max(CLOUD_TOPUP_MIN_USD, Math.round(creditValueUsd * 100) / 100);
  const breakdown = calculateTopUpChargeUsd(safeUsd);
  const effectiveUsdPerCredit = breakdown.totalChargeUsd / breakdown.creditsGranted;

  return {
    creditValueUsd: breakdown.creditBalanceUsd,
    percentageFeeUsd: breakdown.platformFeeUsd,
    fixedFeeUsd: breakdown.fixedFeeUsd,
    totalChargeUsd: breakdown.totalChargeUsd,
    creditsGranted: breakdown.creditsGranted,
    effectiveUsdPerCredit,
  };
}

function cloudPrice(supplierListUsd: number): number {
  return Number((supplierListUsd * (1 + CLOUD_TOPUP_FEE_RATE)).toFixed(4));
}

export const SUPPLIER_TRANSPARENCY_CATALOG: readonly SupplierTransparencyRow[] = [
  {
    id: "nano-banana-2-1k",
    model: "Nano Banana 2",
    spec: "1K image",
    category: "image",
    supplier: "APIMart",
    supplierListUsd: 0.015,
    berryonCloudUsd: cloudPrice(0.015),
    berryonSelfHostFeeUsd: 0,
    lovartSummary: "~$0.076",
    lovartRatio: "~5.1x",
  },
  {
    id: "nano-banana-2-2k",
    model: "Nano Banana 2",
    spec: "2K image",
    category: "image",
    supplier: "APIMart",
    supplierListUsd: 0.0175,
    berryonCloudUsd: cloudPrice(0.0175),
    berryonSelfHostFeeUsd: 0,
    lovartSummary: "~$0.076",
    lovartRatio: "~4.3x",
  },
  {
    id: "nano-banana-2-4k",
    model: "Nano Banana 2",
    spec: "4K image",
    category: "image",
    supplier: "APIMart",
    supplierListUsd: 0.0225,
    berryonCloudUsd: cloudPrice(0.0225),
    berryonSelfHostFeeUsd: 0,
    lovartSummary: "~$0.076",
    lovartRatio: "~3.4x",
  },
  {
    id: "nano-banana-pro-1k",
    model: "Nano Banana Pro",
    spec: "1K image",
    category: "image",
    supplier: "APIMart",
    supplierListUsd: 0.025,
    berryonCloudUsd: cloudPrice(0.025),
    berryonSelfHostFeeUsd: 0,
    lovartSummary: "~$0.133",
    lovartRatio: "~5.3x",
    renoiseSummary: "~$0.267",
    renoiseRatio: "~10.7x",
  },
  {
    id: "nano-banana-pro-2k",
    model: "Nano Banana Pro",
    spec: "2K image",
    category: "image",
    supplier: "APIMart",
    supplierListUsd: 0.025,
    berryonCloudUsd: cloudPrice(0.025),
    berryonSelfHostFeeUsd: 0,
    lovartSummary: "~$0.133",
    lovartRatio: "~5.3x",
    renoiseSummary: "~$0.267",
    renoiseRatio: "~10.7x",
  },
  {
    id: "nano-banana-pro-4k",
    model: "Nano Banana Pro",
    spec: "4K image",
    category: "image",
    supplier: "APIMart",
    supplierListUsd: 0.0375,
    berryonCloudUsd: cloudPrice(0.0375),
    berryonSelfHostFeeUsd: 0,
    lovartSummary: "~$0.133",
    lovartRatio: "~3.5x",
    renoiseSummary: "~$0.267",
    renoiseRatio: "~7.1x",
  },
  {
    id: "gpt-image-2-6-flare-low",
    model: "GPT Image 2.6 Flare",
    spec: "Low · 1K image",
    category: "image",
    supplier: "APIMart",
    supplierListUsd: 0.0199,
    berryonCloudUsd: cloudPrice(0.0199),
    berryonSelfHostFeeUsd: 0,
  },
  {
    id: "gpt-image-2-6-flare-med",
    model: "GPT Image 2.6 Flare",
    spec: "Medium · 1K image",
    category: "image",
    supplier: "APIMart",
    supplierListUsd: 0.0349,
    berryonCloudUsd: cloudPrice(0.0349),
    berryonSelfHostFeeUsd: 0,
  },
  {
    id: "gpt-image-2-6-flare-high",
    model: "GPT Image 2.6 Flare",
    spec: "High · 1K image",
    category: "image",
    supplier: "APIMart",
    supplierListUsd: 0.1199,
    berryonCloudUsd: cloudPrice(0.1199),
    berryonSelfHostFeeUsd: 0,
  },
  {
    id: "seedream-5-pro-1k",
    model: "Seedream 5 Pro",
    spec: "1K image",
    category: "image",
    supplier: "APIMart",
    supplierListUsd: 0.045,
    berryonCloudUsd: cloudPrice(0.045),
    berryonSelfHostFeeUsd: 0,
  },
  {
    id: "seedream-5-pro-2k",
    model: "Seedream 5 Pro",
    spec: "2K image",
    category: "image",
    supplier: "APIMart",
    supplierListUsd: 0.09,
    berryonCloudUsd: cloudPrice(0.09),
    berryonSelfHostFeeUsd: 0,
  },
  {
    id: "seedream-5-5-1k",
    model: "Seedream 5.5",
    spec: "1K image",
    category: "image",
    supplier: "APIMart",
    supplierListUsd: 0.02,
    berryonCloudUsd: cloudPrice(0.02),
    berryonSelfHostFeeUsd: 0,
  },
  {
    id: "seedream-5-5-2k",
    model: "Seedream 5.5",
    spec: "2K image",
    category: "image",
    supplier: "APIMart",
    supplierListUsd: 0.035,
    berryonCloudUsd: cloudPrice(0.035),
    berryonSelfHostFeeUsd: 0,
  },
  {
    id: "seedream-5-lite-2k",
    model: "Seedream 5 Lite",
    spec: "2K image",
    category: "image",
    supplier: "fal.ai",
    supplierListUsd: 0.035,
    berryonCloudUsd: cloudPrice(0.035),
    berryonSelfHostFeeUsd: 0,
  },
  {
    id: "midjourney-grid",
    model: "Midjourney",
    spec: "4-image grid",
    category: "image",
    supplier: "APIMart",
    supplierListUsd: 0.0688,
    berryonCloudUsd: cloudPrice(0.0688),
    berryonSelfHostFeeUsd: 0,
  },
  {
    id: "seedance-2-0-480p-5s",
    model: "Seedance 2.0",
    spec: "480p · 5s video",
    category: "video",
    supplier: "APIMart",
    supplierListUsd: 0.33,
    berryonCloudUsd: cloudPrice(0.33),
    berryonSelfHostFeeUsd: 0,
    lovartSummary: "Heavy Pro Annual",
    lovartRatio: "0.46x–0.95x",
    renoiseSummary: "Heavy Adv. Annual",
    renoiseRatio: "0.46x–0.95x",
    competitorCanBeatPayg: true,
  },
  {
    id: "seedance-2-0-720p-5s",
    model: "Seedance 2.0",
    spec: "720p · 5s video",
    category: "video",
    supplier: "APIMart",
    supplierListUsd: 0.71,
    berryonCloudUsd: cloudPrice(0.71),
    berryonSelfHostFeeUsd: 0,
    lovartSummary: "Heavy Pro Annual",
    lovartRatio: "0.46x–0.95x",
    renoiseSummary: "Heavy Adv. Annual",
    renoiseRatio: "0.46x–0.95x",
    competitorCanBeatPayg: true,
  },
  {
    id: "seedance-2-5-480p-5s",
    model: "Seedance 2.5",
    spec: "480p · 5s video",
    category: "video",
    supplier: "APIMart",
    supplierListUsd: 0.484,
    berryonCloudUsd: cloudPrice(0.484),
    berryonSelfHostFeeUsd: 0,
    lovartSummary: "Heavy Pro Annual",
    lovartRatio: "0.46x–0.95x",
    renoiseSummary: "Heavy Adv. Annual",
    renoiseRatio: "0.46x–0.95x",
    competitorCanBeatPayg: true,
  },
  {
    id: "seedance-2-5-720p-5s",
    model: "Seedance 2.5",
    spec: "720p · 5s video",
    category: "video",
    supplier: "APIMart",
    supplierListUsd: 1.08,
    berryonCloudUsd: cloudPrice(1.08),
    berryonSelfHostFeeUsd: 0,
    lovartSummary: "Heavy Pro Annual",
    lovartRatio: "0.46x–0.95x",
    renoiseSummary: "Heavy Adv. Annual",
    renoiseRatio: "0.46x–0.95x",
    competitorCanBeatPayg: true,
  },
  {
    id: "seedance-2-5-1080p-5s",
    model: "Seedance 2.5",
    spec: "1080p · 5s video",
    category: "video",
    supplier: "APIMart",
    supplierListUsd: 2.673,
    berryonCloudUsd: cloudPrice(2.673),
    berryonSelfHostFeeUsd: 0,
    lovartSummary: "Heavy Pro Annual",
    lovartRatio: "0.46x–0.95x",
    renoiseSummary: "Heavy Adv. Annual",
    renoiseRatio: "0.46x–0.95x",
    competitorCanBeatPayg: true,
  },
  {
    id: "kling-v3-pro-5s",
    model: "Kling v3 Pro",
    spec: "5s video",
    category: "video",
    supplier: "APIMart",
    supplierListUsd: 0.56,
    berryonCloudUsd: cloudPrice(0.56),
    berryonSelfHostFeeUsd: 0,
  },
  {
    id: "veo-3-1-fast-4s",
    model: "Veo 3.1 Fast",
    spec: "4s video",
    category: "video",
    supplier: "APIMart",
    supplierListUsd: 0.4,
    berryonCloudUsd: cloudPrice(0.4),
    berryonSelfHostFeeUsd: 0,
  },
  {
    id: "veo-3-1-4s",
    model: "Veo 3.1",
    spec: "4s video",
    category: "video",
    supplier: "APIMart",
    supplierListUsd: 0.8,
    berryonCloudUsd: cloudPrice(0.8),
    berryonSelfHostFeeUsd: 0,
  },
  {
    id: "magi-2-1080p-5s",
    model: "MAGI-2",
    spec: "1080p · 5s video",
    category: "video",
    supplier: "fal.ai",
    supplierListUsd: 0.4,
    berryonCloudUsd: cloudPrice(0.4),
    berryonSelfHostFeeUsd: 0,
    lovartSummary: "Heavy Pro Annual",
    lovartRatio: "0.46x–0.95x",
    renoiseSummary: "Heavy Adv. Annual",
    renoiseRatio: "0.46x–0.95x",
    competitorCanBeatPayg: true,
  },
  {
    id: "minimax-h3-768p-5s",
    model: "MiniMax H3",
    spec: "768p · 5s video",
    category: "video",
    supplier: "APIMart",
    supplierListUsd: 0.2856,
    berryonCloudUsd: cloudPrice(0.2856),
    berryonSelfHostFeeUsd: 0,
  },
] as const;

export function formatUsd(value: number): string {
  if (value >= 0.1) return `$${value.toFixed(2)}`;
  if (value >= 0.01) return `$${value.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")}`;
  return `$${value.toFixed(4)}`;
}
