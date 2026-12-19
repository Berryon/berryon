import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { applyUsageMarkupMicroUsd } from "../config/pricing";
import type { PricingTariffSnapshot } from "../config/pricing-tariffs";
import { setActivePricingTariffs } from "../config/pricing-tariffs";
import type { CatalogVideoModel } from "../schemas/video-model-catalog";
import {
  CATALOG_TEST_NOW_ISO,
  catalogTestModel,
  catalogTestSnapshot,
} from "../schemas/video-model-catalog.test-fixtures";
import { quoteVideoMicroUsd } from "./quote";

const NOW_MS = Date.parse(CATALOG_TEST_NOW_ISO);
const catalogModel = catalogTestModel({
  durations: [4, 5, 8, 12],
  defaultDuration: 8,
  aspectRatios: ["auto", "16:9", "9:16"],
  rates: { "480p": 50_000, "720p": 100_000, "1080p": 250_000 },
});
const sparseModel: CatalogVideoModel = catalogTestModel({
  upstreamModel: "seedance-3-sparse",
  name: "Seedance 3 Sparse",
  durations: [4, 8],
  defaultDuration: 4,
  aspectRatios: ["16:9"],
  defaultResolution: "480p",
  rates: { "480p": 40_000, "1080p": 200_000 },
});
const snapshot = (
  patch: Partial<Omit<PricingTariffSnapshot, "schemaVersion" | "updatedAt">> = {},
): PricingTariffSnapshot =>
  catalogTestSnapshot({
    revision: "quote-catalog",
    videoModels: [catalogModel, sparseModel],
    ...patch,
  });
const quote = (
  modelId: CatalogVideoModel["id"],
  patch: Partial<Parameters<typeof quoteVideoMicroUsd>[0]> = {},
  tariffs: PricingTariffSnapshot | null = snapshot(),
) => quoteVideoMicroUsd({ modelId, ...patch }, { tariffs, nowMs: NOW_MS });

beforeEach(() => {
  setActivePricingTariffs(null);
});

afterEach(() => {
  setActivePricingTariffs(null);
});

describe("catalog video quotes", () => {
  it("prices every rate tier with integer per-second micro-USD and global markup", () => {
    for (const [resolution, rate] of [
      ["480p", 50_000],
      ["720p", 100_000],
      ["1080p", 250_000],
    ] as const) {
      for (const duration of catalogModel.durations) {
        const result = quote(catalogModel.id, { resolution, duration });
        expect(result).toMatchObject({
          profileId: catalogModel.id,
          supplierMicroUsd: rate * duration,
          microUsd: applyUsageMarkupMicroUsd(rate * duration),
          breakdown: { baseMicroUsd: rate, multiplier: 1, quantity: duration },
        });
        expect(Number.isSafeInteger(result.microUsd)).toBe(true);
      }
    }
    expect(
      quote(catalogModel.id, { resolution: "720p", duration: 5 }, snapshot({ markupRate: 0.5 })),
    ).toMatchObject({ supplierMicroUsd: 500_000, microUsd: 750_000 });
    expect(
      quote(catalogModel.id, { resolution: "720p", duration: 5 }, snapshot({ markupRate: 0 }))
        .microUsd,
    ).toBe(500_000);
  });

  it("uses dynamic defaults and explicit snapshots without leaking static prices", () => {
    expect(quote(catalogModel.id)).toMatchObject({
      supplierMicroUsd: 100_000 * 8,
      profileId: catalogModel.id,
    });
    expect(quote(sparseModel.id)).toMatchObject({
      supplierMicroUsd: 40_000 * 4,
      breakdown: { baseMicroUsd: 40_000, multiplier: 1, quantity: 4 },
    });

    const active = snapshot({ markupRate: 0.25, videoModels: [catalogModel] });
    setActivePricingTariffs(active);
    expect(
      quoteVideoMicroUsd(
        { modelId: catalogModel.id, resolution: "720p", duration: 5 },
        { nowMs: NOW_MS },
      ),
    ).toMatchObject({
      supplierMicroUsd: 500_000,
      microUsd: applyUsageMarkupMicroUsd(500_000, 0.25),
    });

    const old = snapshot({
      revision: "old",
      markupRate: 0.1,
      videoModels: [{ ...catalogModel, rates: { "720p": 80_000 } }],
    });
    expect(quote(catalogModel.id, { resolution: "720p", duration: 5 }, old)).toMatchObject({
      supplierMicroUsd: 400_000,
      microUsd: applyUsageMarkupMicroUsd(400_000, 0.1),
    });

    const updated = {
      ...catalogModel,
      durations: [6, 10],
      defaultDuration: 10,
      defaultResolution: "1080p" as const,
      rates: { "1080p": 300_000 },
    };
    setActivePricingTariffs(snapshot({ videoModels: [updated] }));
    expect(quoteVideoMicroUsd({ modelId: updated.id }, { nowMs: NOW_MS })).toMatchObject({
      supplierMicroUsd: 3_000_000,
      breakdown: { baseMicroUsd: 300_000, quantity: 10 },
    });
    expect(
      quoteVideoMicroUsd(
        { modelId: catalogModel.id, resolution: "720p", duration: 5 },
        { tariffs: snapshot(), nowMs: NOW_MS },
      ).supplierMicroUsd,
    ).toBe(500_000);

    setActivePricingTariffs(snapshot({ videoModels: [] }));
    expect(() => quoteVideoMicroUsd({ modelId: catalogModel.id }, { nowMs: NOW_MS })).toThrow();
    expect(() => quote(catalogModel.id, {}, null)).toThrow();
  });

  it("rejects paused, missing, provider-wildcard-paused, invalid, and attached-media requests", () => {
    expect(() => quote(catalogModel.id, {}, snapshot({ videoModels: [] }))).toThrow();
    expect(() =>
      quote("catalog-seedance-3-missing" as CatalogVideoModel["id"], {}, snapshot()),
    ).toThrow();
    for (const pausedModels of [
      [catalogModel.id],
      [catalogModel.upstreamModel],
      [`apimart/${catalogModel.upstreamModel}`],
      [`apimart/${catalogModel.id}`],
      ["apimart/*"],
    ]) {
      expect(() => quote(catalogModel.id, {}, snapshot({ pausedModels }))).toThrow();
    }
    setActivePricingTariffs(snapshot({ pausedModels: [catalogModel.id] }));
    expect(() => quoteVideoMicroUsd({ modelId: catalogModel.id }, { nowMs: NOW_MS })).toThrow();

    for (const resolution of ["768p", "2k"] as const) {
      expect(() => quote(catalogModel.id, { resolution, duration: 5 })).toThrow();
    }
    expect(() => quote(sparseModel.id, { resolution: "480p", duration: 5 })).toThrow();
    expect(() => quote(sparseModel.id, { resolution: "720p", duration: 4 })).toThrow();
    for (const duration of [3, 6, 31, 4.5]) {
      expect(() => quote(catalogModel.id, { resolution: "720p", duration })).toThrow();
    }
    expect(() => quote(catalogModel.id, { referenceImageCount: 1 })).toThrow();
    expect(() => quote(catalogModel.id, { referenceImageCount: -1 })).toThrow();
    expect(() => quote(catalogModel.id, { referenceImageCount: 0.5 })).toThrow();
    expect(() => quote(catalogModel.id, { referenceVideoSeconds: [5] })).toThrow();
    expect(quote(catalogModel.id, { referenceImageCount: 0 }).supplierMicroUsd).toBe(800_000);
    expect(quote(catalogModel.id, { referenceVideoSeconds: [] }).supplierMicroUsd).toBe(800_000);
  });
});
