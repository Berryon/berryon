import type { PricingTariffSnapshot } from "../config/pricing-tariffs";
import type { CatalogVideoModel } from "./video-model-catalog";

export const CATALOG_TEST_NOW_ISO = "2026-12-18T12:00:00.000Z";

export function catalogTestModel(overrides: Partial<CatalogVideoModel> = {}): CatalogVideoModel {
  const upstreamModel = overrides.upstreamModel ?? "seedance-3-mini";
  const model: CatalogVideoModel = {
    id: `catalog-${upstreamModel}` as CatalogVideoModel["id"],
    name: "Seedance 3 Mini",
    adapter: "apimart-seedance-text-v1",
    upstreamModel,
    durations: [4, 5, 6, 8],
    defaultDuration: 5,
    aspectRatios: ["auto", "16:9", "9:16"],
    defaultResolution: "720p",
    rates: { "480p": 50_000, "720p": 100_000, "1080p": 250_000 },
    ...overrides,
  };
  if (overrides.id !== undefined && overrides.upstreamModel === undefined) {
    model.upstreamModel = overrides.id.replace(/^catalog-/, "");
  } else if (overrides.id === undefined) {
    model.id = `catalog-${model.upstreamModel}` as CatalogVideoModel["id"];
  }
  return model;
}

export function catalogTestSnapshot(
  patch: Partial<Omit<PricingTariffSnapshot, "schemaVersion" | "updatedAt">> = {},
): PricingTariffSnapshot {
  return {
    schemaVersion: 1,
    revision: "catalog-test",
    updatedAt: CATALOG_TEST_NOW_ISO,
    profiles: {},
    ...patch,
  };
}
