import {
  type CatalogVideoModel,
  type PricingTariffSnapshot,
  setActivePricingTariffs,
} from "@repo/shared";
import { afterEach, describe, expect, it } from "vitest";
import {
  catalogEntryToVideoModelConfig,
  catalogVideoRequestHasMedia,
  getValidatedCatalogVideoModel,
  isApiAvailableVideoModel,
  pinCatalogVideoRequest,
  resolveApiCatalogVideoEntry,
  resolveApiVideoModelConfig,
  resolveCatalogVideoAspectRatio,
  resolveCatalogVideoDuration,
  resolveCatalogVideoResolution,
} from "./catalog-video-model";

const catalogModel: CatalogVideoModel = {
  id: "catalog-seedance-runtime",
  name: "Seedance Runtime",
  adapter: "apimart-seedance-text-v1",
  upstreamModel: "seedance-runtime",
  durations: [4, 6, 8],
  defaultDuration: 6,
  aspectRatios: ["16:9", "9:16"],
  defaultResolution: "720p",
  rates: { "480p": 100_000, "720p": 200_000, "1080p": 400_000 },
};

const snapshot: PricingTariffSnapshot = {
  schemaVersion: 1,
  revision: "000001-20261219T130000Z-runtime",
  updatedAt: "2026-12-19T13:00:00Z",
  profiles: {},
  videoModels: [catalogModel],
};

afterEach(() => setActivePricingTariffs(null));

describe("API catalog video model contract", () => {
  it("resolves active, paused, and delisted entries from the snapshot", () => {
    setActivePricingTariffs(snapshot);
    const resolved = resolveApiCatalogVideoEntry(catalogModel.id, snapshot);
    expect(resolved?.available).toBe(true);
    expect(resolved?.model.upstreamModel).toBe("seedance-runtime");
    expect(getValidatedCatalogVideoModel(catalogModel.id, snapshot)?.id).toBe(catalogModel.id);
    expect(isApiAvailableVideoModel(catalogModel.id, snapshot)).toBe(true);

    expect(
      resolveApiCatalogVideoEntry(catalogModel.id, {
        ...snapshot,
        pausedModels: ["apimart/seedance-runtime"],
      })?.available,
    ).toBe(false);
    expect(
      getValidatedCatalogVideoModel(catalogModel.id, {
        ...snapshot,
        pausedModels: ["apimart/seedance-runtime"],
      }),
    ).toBeNull();
    expect(
      getValidatedCatalogVideoModel(catalogModel.id, { ...snapshot, videoModels: [] }),
    ).toBeNull();
    expect(resolveApiCatalogVideoEntry("seedance-2.0", snapshot)).toBeNull();
  });

  it("pins defaults and validates duration, resolution, aspect ratio, and media", () => {
    const entry = getValidatedCatalogVideoModel(catalogModel.id, snapshot);
    if (!entry) throw new Error("Expected active catalog entry");
    expect(resolveCatalogVideoDuration(entry)).toBe(6);
    expect(resolveCatalogVideoDuration(entry, 4)).toBe(4);
    expect(resolveCatalogVideoDuration(entry, 5)).toBeNull();
    expect(resolveCatalogVideoResolution(entry)).toBe("720p");
    expect(resolveCatalogVideoResolution(entry, "1080p")).toBe("1080p");
    expect(resolveCatalogVideoResolution(entry, "768p")).toBeNull();
    expect(resolveCatalogVideoAspectRatio(entry)).toBe("16:9");
    expect(resolveCatalogVideoAspectRatio(entry, "9:16")).toBe("9:16");
    expect(resolveCatalogVideoAspectRatio(entry, "auto")).toBeNull();

    expect(pinCatalogVideoRequest(entry, { prompt: "A harbor", duration: 8 })).toEqual({
      prompt: "A harbor",
      duration: 8,
      resolution: "720p",
      aspectRatio: "16:9",
    });
    expect(() => pinCatalogVideoRequest(entry, { duration: 5 })).toThrow(/cannot resolve/);
    expect(catalogVideoRequestHasMedia({ prompt: "Text only" } as never)).toBe(false);
    expect(catalogVideoRequestHasMedia({ referenceImages: ["https://img.example/a.png"] })).toBe(
      true,
    );
    expect(catalogVideoRequestHasMedia({ videoInputMode: "first-frame" })).toBe(true);
  });

  it("derives runtime model configs separately from built-in lookups", () => {
    setActivePricingTariffs(snapshot);
    const config = resolveApiVideoModelConfig(catalogModel.id, snapshot);
    expect(config).toEqual(catalogEntryToVideoModelConfig(catalogModel));
    expect(config?.supportedDurations).toEqual([4, 6, 8]);
    expect(config?.supportedResolutions).toEqual(["480p", "720p", "1080p"]);
    expect(resolveApiVideoModelConfig("veo-3.1-fast-generate-preview", snapshot)?.id).toBe(
      "veo-3.1-fast-generate-preview",
    );
    expect(
      resolveApiVideoModelConfig(catalogModel.id, { ...snapshot, videoModels: [] }),
    ).toBeNull();
    expect(isApiAvailableVideoModel("seedance-2.0", snapshot)).toBe(true);
    expect(isApiAvailableVideoModel("catalog-missing", snapshot)).toBe(false);
  });
});
