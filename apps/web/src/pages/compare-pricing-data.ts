import {
  BERRYON_CREDIT_PARITY_USD,
  BERRYON_MIN_TOPUP_USD,
  BERRYON_TOPUP_FEE_RATE,
  BERRYON_TOPUP_FIXED_FEE_USD,
  calculateTopUpChargeUsd,
  SUPPLIER_TRANSPARENCY_CATALOG as SHARED_SUPPLIER_TRANSPARENCY_CATALOG,
  type SupplierTransparencyRow as SharedSupplierTransparencyRow,
} from "@repo/shared";
import type { ComparePricingLocale } from "../../marketing/data/locales/compare-pricing";

export type SupplierCategory = SharedSupplierTransparencyRow["category"];
export type UpstreamSupplier = SharedSupplierTransparencyRow["supplier"];

export interface SupplierTransparencyRow {
  id: string;
  model: string;
  spec: string;
  category: SupplierCategory;
  supplier: UpstreamSupplier;
  upstreamModelId: string;
  supplierListUsd: number;
  berryonCredits: number;
  berryonCloudUsd: number;
  berryonBilledUsd: number;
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
export const CREDITS_PER_USD = Math.round(1 / BERRYON_CREDIT_PARITY_USD);
export const TOPUP_SIMULATOR_PRESETS = [20, 50, 100] as const;

export const AVAILABLE_UPSTREAM_SUPPLIERS: readonly UpstreamSupplier[] = [
  ...new Set(SHARED_SUPPLIER_TRANSPARENCY_CATALOG.map((row) => row.supplier)),
];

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

const IMAGE_SPEC_LABELS: Record<string, Record<ComparePricingLocale, string>> = {
  "1K": { en: "1K image", "zh-CN": "1K 图片" },
  "2K": { en: "2K image", "zh-CN": "2K 图片" },
  "4K": { en: "4K image", "zh-CN": "4K 图片" },
  "Low 1K": { en: "Low · 1K image", "zh-CN": "低画质 · 1K 图片" },
  "Med 1K": { en: "Medium · 1K image", "zh-CN": "标准画质 · 1K 图片" },
  "High 1K": { en: "High · 1K image", "zh-CN": "高画质 · 1K 图片" },
  "4-image grid": { en: "4-image grid", "zh-CN": "4 张拼图" },
};

function formatCatalogSpec(
  row: SharedSupplierTransparencyRow,
  locale: ComparePricingLocale,
): string {
  if (row.category === "image") {
    return IMAGE_SPEC_LABELS[row.spec]?.[locale] ?? row.spec;
  }
  if (locale === "zh-CN") {
    return `${row.spec.replace(/(\d+)s\b/g, "$1 秒")}视频`;
  }
  return `${row.spec} video`;
}

function formatCompetitorRate(value: number): string {
  return `~$${value.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}`;
}

function toDisplayRow(
  row: SharedSupplierTransparencyRow,
  locale: ComparePricingLocale,
): SupplierTransparencyRow {
  const isHeavyVideo = Boolean(row.competitorAdvantageNote);
  let lovartSummary: string | undefined;
  let lovartRatio: string | undefined;
  if (row.lovartStandardUsd !== null) {
    lovartSummary = formatCompetitorRate(row.lovartStandardUsd);
    lovartRatio = `~${(row.lovartStandardUsd / row.supplierListUsd).toFixed(1)}x`;
  } else if (isHeavyVideo) {
    lovartSummary = locale === "zh-CN" ? "重度 Pro 年付" : "Heavy Pro Annual";
    lovartRatio = "0.46x–0.95x";
  }

  let renoiseSummary: string | undefined;
  let renoiseRatio: string | undefined;
  if (row.renoiseStandardUsd !== null) {
    renoiseSummary = formatCompetitorRate(row.renoiseStandardUsd);
    renoiseRatio = `~${(row.renoiseStandardUsd / row.supplierListUsd).toFixed(1)}x`;
  } else if (isHeavyVideo) {
    renoiseSummary = locale === "zh-CN" ? "重度 Adv. 年付" : "Heavy Adv. Annual";
    renoiseRatio = "0.46x–0.95x";
  }

  return {
    id: row.id,
    model: row.modelName,
    spec: formatCatalogSpec(row, locale),
    category: row.category,
    supplier: row.supplier,
    upstreamModelId: row.upstreamModelId,
    supplierListUsd: row.supplierListUsd,
    berryonCredits: row.berryonCredits,
    berryonCloudUsd: row.berryonCloudEffectiveUsd,
    berryonBilledUsd: row.berryonBilledUsd,
    berryonSelfHostFeeUsd: row.berryonSelfHostPlatformFeeUsd,
    ...(lovartSummary ? { lovartSummary, lovartRatio } : {}),
    ...(renoiseSummary ? { renoiseSummary, renoiseRatio } : {}),
    ...(isHeavyVideo ? { competitorCanBeatPayg: true } : {}),
  };
}

export function getComparePricingRows(
  locale: ComparePricingLocale,
): readonly SupplierTransparencyRow[] {
  return SHARED_SUPPLIER_TRANSPARENCY_CATALOG.map((row) => toDisplayRow(row, locale));
}

export const SUPPLIER_TRANSPARENCY_CATALOG: readonly SupplierTransparencyRow[] =
  getComparePricingRows("en");

export function formatUsd(value: number): string {
  if (value >= 0.1) return `$${value.toFixed(2)}`;
  if (value >= 0.01) return `$${value.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")}`;
  return `$${value.toFixed(4)}`;
}
