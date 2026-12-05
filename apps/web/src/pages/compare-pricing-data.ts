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

export type BenchmarkBarTone = "selfHost" | "cloud" | "competitor" | "heavyAnnual" | "reference";

export interface BenchmarkBar {
  id: string;
  label: string;
  /** Primary USD value used for proportional bar width (upper bound for ranges). */
  valueUsd: number;
  /** Display text for the right-aligned cost. */
  valueLabel: string;
  /** Secondary detail (credits, ratio, spec). */
  detail?: string;
  tone: BenchmarkBarTone;
  /** 0–100, normalized per card. */
  widthPct: number;
}

export interface ComparePricingBenchmark {
  id: string;
  category: SupplierCategory;
  title: string;
  /** Headline ratio, e.g. "Up to 4.7x–6.0x lower". */
  ratioTag: string;
  bars: readonly BenchmarkBar[];
  /** Honest trade-off note shown on cards where heavy annual bundles can win. */
  tradeoffNote?: string;
}

const HEAVY_ANNUAL_MIN_RATIO = 0.46;
const HEAVY_ANNUAL_MAX_RATIO = 0.95;
const HEAVY_ANNUAL_RATIO_LABEL = "0.46x–0.95x";

const BENCHMARK_COPY: Record<
  ComparePricingLocale,
  {
    selfHost: string;
    cloud: string;
    lovart: string;
    renoise: string;
    heavyAnnual: string;
    credits: (count: number) => string;
    listSuffix: string;
    ofList: string;
    lower: (range: string) => string;
    selfHostFee: string;
    payOnly: string;
    heavyNote: string;
    tier: Record<"Low 1K" | "Med 1K" | "High 1K", string>;
    titles: Record<string, string>;
    lovartSuffix: string;
    renoiseSuffix: string;
  }
> = {
  en: {
    selfHost: "Berryon Self-Host (BYOK)",
    cloud: "Berryon Cloud (PAYG)",
    lovart: "Lovart",
    renoise: "Renoise",
    heavyAnnual: "Heavy Annual bundle (full quota)",
    credits: (count) => `${count} ${count === 1 ? "credit" : "credits"}`,
    listSuffix: "supplier list",
    ofList: "of list",
    lower: (range) => `Up to ${range} lower`,
    selfHostFee: "$0 platform fee",
    payOnly: "Pay only for what you render",
    heavyNote:
      "Honest trade-off: Heavy Annual Lovart Pro / Renoise Adv. plans can reach 0.46x–0.95x of list when the full monthly quota is burned.",
    tier: { "Low 1K": "Low 1K list", "Med 1K": "Medium 1K list", "High 1K": "High 1K list" },
    titles: {
      "nano-banana-pro": "Nano Banana Pro · 1K Image",
      "nano-banana-2": "Nano Banana 2 · 1K Image",
      "gpt-image": "GPT Image 2.6 Flare · Medium 1K",
      seedance: "Seedance 2.5 · 720p 5s Video",
      magi: "MAGI-2 · 1080p 5s Video",
      "kling-veo": "Kling v3 Pro (5s) & Veo 3.1 Fast (4s)",
    },
    lovartSuffix: "published rate",
    renoiseSuffix: "published rate",
  },
  "zh-CN": {
    selfHost: "Berryon 自托管（BYOK）",
    cloud: "Berryon Cloud（按量）",
    lovart: "Lovart",
    renoise: "Renoise",
    heavyAnnual: "重度年付套餐（用满额度）",
    credits: (count) => `${count} 积分`,
    listSuffix: "上游公开价",
    ofList: "上游价",
    lower: (range) => `最高低 ${range}`,
    selfHostFee: "$0 平台费",
    payOnly: "按实际生成量付费",
    heavyNote:
      "坦诚说明：重度年付的 Lovart Pro / Renoise Adv. 套餐在每月额度用满时，可低至上游公开价的 0.46x–0.95x。",
    tier: {
      "Low 1K": "低画质 1K 公开价",
      "Med 1K": "标准画质 1K 公开价",
      "High 1K": "高画质 1K 公开价",
    },
    titles: {
      "nano-banana-pro": "Nano Banana Pro · 1K 图片",
      "nano-banana-2": "Nano Banana 2 · 1K 图片",
      "gpt-image": "GPT Image 2.6 Flare · 标准画质 1K",
      seedance: "Seedance 2.5 · 720p 5 秒视频",
      magi: "MAGI-2 · 1080p 5 秒视频",
      "kling-veo": "Kling v3 Pro（5 秒）与 Veo 3.1 Fast（4 秒）",
    },
    lovartSuffix: "已核实单价",
    renoiseSuffix: "已核实单价",
  },
};

function trimRatio(value: number): string {
  return `${value.toFixed(1)}x`;
}

function findCatalogRow(id: string): SharedSupplierTransparencyRow {
  const row = SHARED_SUPPLIER_TRANSPARENCY_CATALOG.find((candidate) => candidate.id === id);
  if (!row) {
    throw new Error(`Missing supplier catalog row: ${id}`);
  }
  return row;
}

function normalizeBars(bars: readonly Omit<BenchmarkBar, "widthPct">[]): readonly BenchmarkBar[] {
  const max = Math.max(...bars.map((bar) => bar.valueUsd));
  return bars.map((bar) => ({
    ...bar,
    widthPct: Math.max(4, Math.round((bar.valueUsd / max) * 1000) / 10),
  }));
}

function selfHostBar(
  row: SharedSupplierTransparencyRow,
  copy: (typeof BENCHMARK_COPY)[ComparePricingLocale],
  label = copy.selfHost,
): Omit<BenchmarkBar, "widthPct"> {
  return {
    id: `${row.id}-self-host`,
    label,
    valueUsd: row.supplierListUsd,
    valueLabel: formatUsd(row.supplierListUsd),
    detail: `${copy.selfHostFee} · ${copy.listSuffix}`,
    tone: "selfHost",
  };
}

function cloudBar(
  row: SharedSupplierTransparencyRow,
  copy: (typeof BENCHMARK_COPY)[ComparePricingLocale],
  label = copy.cloud,
): Omit<BenchmarkBar, "widthPct"> {
  return {
    id: `${row.id}-cloud`,
    label,
    valueUsd: row.berryonBilledUsd,
    valueLabel: `~${formatUsd(row.berryonBilledUsd)}`,
    detail: copy.credits(row.berryonCredits),
    tone: "cloud",
  };
}

function competitorBars(
  row: SharedSupplierTransparencyRow,
  copy: (typeof BENCHMARK_COPY)[ComparePricingLocale],
): { bars: Omit<BenchmarkBar, "widthPct">[]; ratios: number[] } {
  const bars: Omit<BenchmarkBar, "widthPct">[] = [];
  const ratios: number[] = [];
  const entries = [
    {
      key: "renoise",
      label: copy.renoise,
      usd: row.renoiseStandardUsd,
      suffix: copy.renoiseSuffix,
    },
    { key: "lovart", label: copy.lovart, usd: row.lovartStandardUsd, suffix: copy.lovartSuffix },
  ] as const;
  for (const entry of entries) {
    if (entry.usd === null) continue;
    ratios.push(entry.usd / row.berryonBilledUsd);
    bars.push({
      id: `${row.id}-${entry.key}`,
      label: entry.label,
      valueUsd: entry.usd,
      valueLabel: formatUsd(entry.usd),
      detail: `${trimRatio(entry.usd / row.supplierListUsd)} ${copy.ofList} · ${entry.suffix}`,
      tone: "competitor",
    });
  }
  return { bars, ratios };
}

function formatRatioRange(ratios: readonly number[]): string {
  const min = Math.min(...ratios);
  const max = Math.max(...ratios);
  return min === max ? trimRatio(max) : `${trimRatio(min)}–${trimRatio(max)}`;
}

function heavyAnnualBar(
  row: SharedSupplierTransparencyRow,
  copy: (typeof BENCHMARK_COPY)[ComparePricingLocale],
): Omit<BenchmarkBar, "widthPct"> {
  const low = row.supplierListUsd * HEAVY_ANNUAL_MIN_RATIO;
  const high = row.supplierListUsd * HEAVY_ANNUAL_MAX_RATIO;
  return {
    id: `${row.id}-heavy-annual`,
    label: copy.heavyAnnual,
    valueUsd: high,
    valueLabel: `${formatUsd(low)}–${formatUsd(high)}`,
    detail: `${HEAVY_ANNUAL_RATIO_LABEL} ${copy.ofList}`,
    tone: "heavyAnnual",
  };
}

function buildImageCompetitorCard(
  id: string,
  titleKey: string,
  rowId: string,
  locale: ComparePricingLocale,
): ComparePricingBenchmark {
  const copy = BENCHMARK_COPY[locale];
  const row = findCatalogRow(rowId);
  const competitors = competitorBars(row, copy);
  return {
    id,
    category: "image",
    title: copy.titles[titleKey] ?? row.modelName,
    ratioTag: copy.lower(formatRatioRange(competitors.ratios)),
    bars: normalizeBars([selfHostBar(row, copy), cloudBar(row, copy), ...competitors.bars]),
  };
}

function buildGptImageCard(locale: ComparePricingLocale): ComparePricingBenchmark {
  const copy = BENCHMARK_COPY[locale];
  const low = findCatalogRow("gpt-image-2.6-flare-low-1k");
  const med = findCatalogRow("gpt-image-2.6-flare-med-1k");
  const high = findCatalogRow("gpt-image-2.6-flare-high-1k");
  const reference = (
    row: SharedSupplierTransparencyRow,
    tier: "Low 1K" | "Med 1K" | "High 1K",
  ): Omit<BenchmarkBar, "widthPct"> => ({
    id: `${row.id}-reference`,
    label: copy.tier[tier],
    valueUsd: row.supplierListUsd,
    valueLabel: formatUsd(row.supplierListUsd),
    detail: copy.credits(row.berryonCredits),
    tone: "reference",
  });
  return {
    id: "gpt-image-2-6-flare-med-1k",
    category: "image",
    title: copy.titles["gpt-image"] ?? med.modelName,
    ratioTag: `${formatUsd(low.supplierListUsd)} / ${formatUsd(med.supplierListUsd)}`,
    bars: normalizeBars([
      selfHostBar(med, copy),
      cloudBar(med, copy),
      reference(low, "Low 1K"),
      reference(high, "High 1K"),
    ]),
  };
}

function buildHeavyVideoCard(
  id: string,
  titleKey: string,
  rowId: string,
  locale: ComparePricingLocale,
): ComparePricingBenchmark {
  const copy = BENCHMARK_COPY[locale];
  const row = findCatalogRow(rowId);
  return {
    id,
    category: "video",
    title: copy.titles[titleKey] ?? row.modelName,
    ratioTag: `${HEAVY_ANNUAL_RATIO_LABEL} ${copy.ofList}`,
    bars: normalizeBars([selfHostBar(row, copy), cloudBar(row, copy), heavyAnnualBar(row, copy)]),
    tradeoffNote: copy.heavyNote,
  };
}

function buildKlingVeoCard(locale: ComparePricingLocale): ComparePricingBenchmark {
  const copy = BENCHMARK_COPY[locale];
  const kling = findCatalogRow("kling-v3-pro-5s");
  const veo = findCatalogRow("veo-3.1-fast-4s");
  return {
    id: "kling-v3-pro-veo-3-1-fast",
    category: "video",
    title: copy.titles["kling-veo"] ?? `${kling.modelName} & ${veo.modelName}`,
    ratioTag: copy.payOnly,
    bars: normalizeBars([
      selfHostBar(kling, copy, `${kling.modelName} · ${copy.selfHost}`),
      cloudBar(kling, copy, `${kling.modelName} · ${copy.cloud}`),
      selfHostBar(veo, copy, `${veo.modelName} · ${copy.selfHost}`),
      cloudBar(veo, copy, `${veo.modelName} · ${copy.cloud}`),
    ]),
  };
}

/**
 * Six visual benchmark cards. Every number is derived from the shared supplier
 * transparency catalog; the only constant is the documented heavy-annual ratio band.
 */
export function getComparePricingBenchmarks(
  locale: ComparePricingLocale,
): readonly ComparePricingBenchmark[] {
  return [
    buildImageCompetitorCard("nano-banana-pro-1k", "nano-banana-pro", "nano-banana-pro-1k", locale),
    buildImageCompetitorCard("nano-banana-2-1k", "nano-banana-2", "nano-banana-2-1k", locale),
    buildGptImageCard(locale),
    buildHeavyVideoCard("seedance-2-5-720p-5s", "seedance", "seedance-2.5-720p-5s", locale),
    buildHeavyVideoCard("magi-2-1080p-5s", "magi", "magi-2-1080p-5s", locale),
    buildKlingVeoCard(locale),
  ];
}
