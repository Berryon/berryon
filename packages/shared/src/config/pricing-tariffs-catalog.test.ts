import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MAX_CATALOG_VIDEO_MODELS } from "../schemas/video-model-catalog";
import {
  CATALOG_TEST_NOW_ISO,
  catalogTestModel,
} from "../schemas/video-model-catalog.test-fixtures";
import {
  canonicalTariffJson,
  getActivePricingTariffs,
  getPricingTariffStoreVersion,
  pricingTariffSnapshotSchema,
  setActivePricingTariffs,
} from "./pricing-tariffs";

const NOW_ISO = CATALOG_TEST_NOW_ISO;
const catalogModel = catalogTestModel({
  durations: [4, 5, 6],
  rates: { "480p": 50_000, "720p": 100_000 },
});
const secondModel = catalogTestModel({
  upstreamModel: "seedance-3-lite",
  name: "Seedance 3 Lite",
  durations: [4, 8],
  defaultDuration: 8,
  aspectRatios: ["16:9"],
  defaultResolution: "480p",
  rates: { "480p": 40_000 },
});

beforeEach(() => {
  setActivePricingTariffs(null);
});

afterEach(() => {
  setActivePricingTariffs(null);
});

describe("pricing tariff snapshot videoModels extension", () => {
  it("leaves legacy JSON, parsed shape, and canonical hash unchanged when omitted", () => {
    const legacyJson = {
      schemaVersion: 1,
      revision: "legacy-rev",
      updatedAt: NOW_ISO,
      markupRate: 0.25,
      profiles: { "video-fast": { perSecondMicroUsd: 180_000 } },
      pausedModels: ["nano-banana-3"],
    };
    const parsed = pricingTariffSnapshotSchema.parse(legacyJson);
    expect("videoModels" in parsed).toBe(false);
    expect(parsed).toEqual(legacyJson);
    expect(canonicalTariffJson(parsed)).toBe(canonicalTariffJson(legacyJson));
    expect(JSON.stringify(parsed)).toBe(JSON.stringify(legacyJson));
  });

  it("accepts one atomic snapshot with multiple validated video models", () => {
    const parsed = pricingTariffSnapshotSchema.parse({
      schemaVersion: 1,
      revision: "with-catalog",
      updatedAt: NOW_ISO,
      videoModels: [catalogModel, secondModel],
    });
    expect(parsed.videoModels).toEqual([catalogModel, secondModel]);
    setActivePricingTariffs(parsed);
    expect(getActivePricingTariffs()?.videoModels).toHaveLength(2);
    const version = getPricingTariffStoreVersion();
    setActivePricingTariffs(parsed);
    expect(getPricingTariffStoreVersion()).toBe(version);
    setActivePricingTariffs({ ...parsed, revision: "with-catalog-2" });
    expect(getPricingTariffStoreVersion()).toBe(version + 1);
  });

  it("rejects invalid, duplicate, oversized, or unknown video model entries", () => {
    const base = { schemaVersion: 1, revision: "bad-catalog", updatedAt: NOW_ISO };
    const oversized = Array.from({ length: MAX_CATALOG_VIDEO_MODELS + 1 }, (_, index) => ({
      ...catalogModel,
      id: `catalog-seedance-3-${index}`,
      upstreamModel: `seedance-3-${index}`,
    }));
    for (const patch of [
      { videoModels: "catalog" },
      { videoModels: [catalogModel, catalogModel] },
      { videoModels: [catalogModel, { ...catalogModel, upstreamModel: "seedance-3-lite" }] },
      { videoModels: [catalogModel, { ...secondModel, id: catalogModel.id }] },
      { videoModels: [{ ...catalogModel, rates: {} }] },
      { videoModels: [{ ...catalogModel, adapter: "other" }] },
      { videoModels: [{ ...catalogModel, url: "https://example.com" }] },
      { videoModels: oversized },
      { videoModels: [catalogModel], extra: true },
    ]) {
      expect(
        pricingTariffSnapshotSchema.safeParse({ ...base, ...patch }).success,
        JSON.stringify(patch).slice(0, 200),
      ).toBe(false);
    }
  });
});
