import { describe, expect, it } from "vitest";
import {
  catalogTestModel,
  catalogTestSnapshot,
} from "../schemas/video-model-catalog.test-fixtures";
import {
  canonicalTariffJson,
  getActivePricingTariffs,
  isGenerationModelPaused,
  MICRO_USD_MAX,
  MICRO_USD_MIN,
  setActivePricingTariffs,
} from "./pricing-tariff-store";

describe("pricing tariff store helpers", () => {
  it("keeps micro-USD bounds and canonical JSON stable across key order and undefined", () => {
    expect(MICRO_USD_MIN).toBe(1);
    expect(MICRO_USD_MAX).toBe(500_000_000);
    expect(canonicalTariffJson({ b: 1, a: undefined, c: [{ d: 2, b: 1 }] })).toBe(
      '{"b":1,"c":[{"b":1,"d":2}]}',
    );
  });

  it("stores catalog snapshots and matches catalog pause keys", () => {
    setActivePricingTariffs(null);
    const videoModels = [catalogTestModel()];
    const stored = catalogTestSnapshot({ videoModels });
    setActivePricingTariffs(stored);
    expect(getActivePricingTariffs()).toBe(stored);

    const tariffs = catalogTestSnapshot({
      pausedModels: ["catalog-x", "seedance-y", "apimart/*"],
    });
    expect(isGenerationModelPaused({ modelId: "catalog-x" }, tariffs)).toBe(true);
    expect(isGenerationModelPaused({ providerModel: "seedance-y" }, tariffs)).toBe(true);
    expect(isGenerationModelPaused({ provider: "apimart", providerModel: "z" }, tariffs)).toBe(
      true,
    );
    expect(isGenerationModelPaused({ modelId: "catalog-z" }, catalogTestSnapshot())).toBe(false);
    setActivePricingTariffs(null);
    expect(getActivePricingTariffs()).toBeNull();
  });
});
