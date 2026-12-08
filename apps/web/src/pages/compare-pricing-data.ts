import {
  BERRYON_TOPUP_FEE_RATE,
  SUPPLIER_TRANSPARENCY_CATALOG,
  type SupplierTransparencyRow,
} from "@repo/shared";
import {
  type ComparePricingLocale,
  comparePricingCopy,
} from "../../marketing/data/locales/compare-pricing";

export type CompareCategory = SupplierTransparencyRow["category"];
export type CompareProvider = "berryon" | "lovart" | "renoise";
export type CompareUnit = "image" | "grid" | "second";

export interface CompareRow {
  provider: CompareProvider;
  /** Price of one unit (image, grid or second of video) in USD. */
  unitUsd: number;
  /** Bar length, 0–100, relative to the most expensive row in the same group. */
  widthPct: number;
}

export interface CompareGroup {
  id: string;
  category: CompareCategory;
  model: string;
  spec: string;
  unit: CompareUnit;
  /** Ordered by price, lowest first. */
  rows: readonly CompareRow[];
}

function formatSpec(row: SupplierTransparencyRow, locale: ComparePricingLocale): string {
  const copy = comparePricingCopy[locale];
  if (row.category === "image") return copy.specLabels[row.spec] ?? row.spec;
  return row.spec.replace(/(\d+)s\b/g, (_, count: string) => copy.seconds(count));
}

function unitOf(row: SupplierTransparencyRow): CompareUnit {
  if (row.category === "video") return "second";
  return (row.imagesPerRun ?? 1) > 1 ? "grid" : "image";
}

/** Units one run returns: seconds for video, one image or one grid otherwise. */
function unitsPerRun(row: SupplierTransparencyRow): number {
  if (row.category !== "video") return 1;
  if (!row.durationSeconds) throw new Error(`Video row ${row.id} has no durationSeconds`);
  return row.durationSeconds;
}

function toGroup(row: SupplierTransparencyRow, locale: ComparePricingLocale): CompareGroup {
  const units = unitsPerRun(row);
  const prices: Omit<CompareRow, "widthPct">[] = [
    { provider: "berryon", unitUsd: (row.supplierListUsd * (1 + BERRYON_TOPUP_FEE_RATE)) / units },
  ];
  if (row.lovartStandardUsd !== null) {
    prices.push({ provider: "lovart", unitUsd: row.lovartStandardUsd / units });
  }
  if (row.renoiseStandardUsd !== null) {
    prices.push({ provider: "renoise", unitUsd: row.renoiseStandardUsd / units });
  }
  const max = Math.max(...prices.map((price) => price.unitUsd));
  return {
    id: row.id,
    category: row.category,
    model: row.modelName,
    spec: formatSpec(row, locale),
    unit: unitOf(row),
    rows: prices
      .map((price) => ({
        ...price,
        widthPct: Math.max(3, Math.round((price.unitUsd / max) * 1000) / 10),
      }))
      .sort((a, b) => a.unitUsd - b.unitUsd),
  };
}

/**
 * One group per catalog row. Groups with published competitor rates come first in
 * each category; the rest keep catalog order. Every number comes from the catalog.
 */
export function getComparePricingGroups(locale: ComparePricingLocale): readonly CompareGroup[] {
  const groups = SUPPLIER_TRANSPARENCY_CATALOG.map((row) => toGroup(row, locale));
  return groups
    .map((group, index) => ({ group, index }))
    .sort((a, b) => b.group.rows.length - a.group.rows.length || a.index - b.index)
    .map(({ group }) => group);
}

/** "$0.026", "$0.228", "$1.14": three decimals under a dollar so small prices stay readable. */
export function formatUnitUsd(value: number): string {
  return `$${value.toFixed(value >= 1 ? 2 : 3)}`;
}
