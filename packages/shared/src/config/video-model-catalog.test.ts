import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { videoModelSchema } from "../schemas/generation-model";
import {
  catalogTestModel,
  catalogTestSnapshot,
} from "../schemas/video-model-catalog.test-fixtures";
import { isVideoDurationInRange, VIDEO_MODEL_REGISTRY } from "./model-registry";
import {
  findProviderForModel,
  getAvailableVideoModels,
  getProviderForModel,
  getVideoModelConfig,
  isAvailableVideoModel,
  VIDEO_MODEL_LIST,
  type VideoModelConfig,
} from "./models";
import { setActivePricingTariffs } from "./pricing-tariff-store";
import {
  activeVideoModelSchema,
  catalogVideoModelToConfig,
  getCatalogVideoModel,
  isCatalogVideoModelAvailable,
} from "./video-model-catalog";

const catalogModel = catalogTestModel();
const sparseModel = catalogTestModel({
  upstreamModel: "seedance-3-lite",
  name: "Seedance 3 Lite",
  durations: [4, 8],
  defaultDuration: 8,
  aspectRatios: ["16:9"],
  defaultResolution: "480p",
  rates: { "480p": 40_000, "1080p": 200_000 },
});
const activeSnapshot = catalogTestSnapshot({ videoModels: [catalogModel] });

beforeEach(() => {
  setActivePricingTariffs(null);
});

afterEach(() => {
  setActivePricingTariffs(null);
});

describe("catalog video model lookup and availability", () => {
  it("reads only from the passed or active validated snapshot", () => {
    expect(getCatalogVideoModel(catalogModel.id)).toBeUndefined();
    setActivePricingTariffs(activeSnapshot);
    expect(getCatalogVideoModel(catalogModel.id)).toEqual(catalogModel);
    expect(getCatalogVideoModel(catalogModel.id, null)).toBeUndefined();
    expect(getCatalogVideoModel(catalogModel.id, catalogTestSnapshot())).toBeUndefined();
    expect(
      getCatalogVideoModel(catalogModel.id, catalogTestSnapshot({ videoModels: [catalogModel] })),
    ).toEqual(catalogModel);
    expect(getCatalogVideoModel("seedance-2.5")).toBeUndefined();
    expect(getCatalogVideoModel("catalog-seedance-2.5")).toBeUndefined();
    expect(isCatalogVideoModelAvailable(catalogModel.id)).toBe(true);
    expect(isCatalogVideoModelAvailable("catalog-seedance-2.5")).toBe(false);
  });

  it("treats paused IDs, upstream models, provider wildcards, and delisted entries as unavailable", () => {
    setActivePricingTariffs(activeSnapshot);
    for (const pausedModels of [
      [catalogModel.id],
      [catalogModel.upstreamModel],
      ["apimart/*"],
      [`apimart/${catalogModel.upstreamModel}`],
      [`apimart/${catalogModel.id}`],
    ]) {
      const paused = catalogTestSnapshot({ videoModels: [catalogModel], pausedModels });
      expect(isCatalogVideoModelAvailable(catalogModel.id, paused)).toBe(false);
      setActivePricingTariffs(paused);
      expect(isCatalogVideoModelAvailable(catalogModel.id)).toBe(false);
      expect(getVideoModelConfig(catalogModel.id)).toMatchObject({
        id: catalogModel.id,
        name: catalogModel.name,
        supportedDurations: [],
        supportedResolutions: [],
        supportedAspectRatios: [],
      });
    }
    setActivePricingTariffs(activeSnapshot);
    expect(isCatalogVideoModelAvailable(catalogModel.id)).toBe(true);
    setActivePricingTariffs(catalogTestSnapshot());
    expect(isCatalogVideoModelAvailable(catalogModel.id)).toBe(false);
  });

  it("derives compact configs from rates, durations, and aspect ratios", () => {
    expect(catalogVideoModelToConfig(catalogModel)).toEqual({
      id: "catalog-seedance-3-mini",
      name: "Seedance 3 Mini",
      provider: "apimart",
      supportedDurations: [4, 5, 6, 8],
      defaultDuration: 5,
      supportedAspectRatios: ["auto", "16:9", "9:16"],
      supportedResolutions: ["480p", "720p", "1080p"],
      supportsAudio: true,
      maxReferenceImages: 0,
    });
    expect(catalogVideoModelToConfig(sparseModel)).toMatchObject({
      supportedResolutions: ["480p", "1080p"],
      defaultDuration: 8,
    });
  });

  it("returns active dynamic configs, safe placeholders, and undefined for unknown strings", () => {
    const staticBaseline = JSON.stringify(VIDEO_MODEL_LIST);
    for (const id of [catalogModel.id, "catalog-seedance-2.5"]) {
      expect(getVideoModelConfig(id)).toMatchObject({ id, name: id, supportedDurations: [] });
    }
    setActivePricingTariffs(activeSnapshot);
    expect(getVideoModelConfig(catalogModel.id)).toEqual(catalogVideoModelToConfig(catalogModel));
    const builtInConfig: VideoModelConfig = getVideoModelConfig("veo-3.1-fast-generate-preview");
    expect(builtInConfig).toEqual(VIDEO_MODEL_REGISTRY["veo-3.1-fast-generate-preview"]);
    setActivePricingTariffs(catalogTestSnapshot());
    expect(isAvailableVideoModel(catalogModel.id)).toBe(false);
    expect(getVideoModelConfig(catalogModel.id)).toMatchObject({
      id: catalogModel.id,
      name: catalogModel.id,
      supportedDurations: [],
      supportedResolutions: [],
      supportedAspectRatios: [],
    });
    const rawId: string = "not-a-model";
    expect(getVideoModelConfig(rawId)).toBeUndefined();
    for (const id of ["catalog-../x", "__proto__", "constructor"]) {
      expect(getVideoModelConfig(id as never), id).toBeUndefined();
    }
    expect(JSON.stringify(VIDEO_MODEL_LIST)).toBe(staticBaseline);
  });

  it("lists built-ins plus active non-paused catalog models without polluting static tables", () => {
    const staticIds = VIDEO_MODEL_LIST.map((model) => model.id);
    const staticKeys = Object.keys(VIDEO_MODEL_REGISTRY);
    const staticSchemaOptions = [...videoModelSchema.options];
    expect(getAvailableVideoModels().map((model) => model.id)).toEqual(staticIds);

    setActivePricingTariffs(
      catalogTestSnapshot({
        videoModels: [catalogModel, sparseModel],
        pausedModels: [sparseModel.id],
      }),
    );
    const available = getAvailableVideoModels();
    expect(available.map((model) => model.id)).toEqual([...staticIds, catalogModel.id]);
    expect(available.find((model) => model.id === catalogModel.id)).toEqual(
      catalogVideoModelToConfig(catalogModel),
    );
    for (const [id, expected] of [
      ["veo-3.1-fast-generate-preview", true],
      [catalogModel.id, true],
      [sparseModel.id, false],
      ["catalog-missing", false],
      ["__proto__", false],
      ["constructor", false],
    ] as const) {
      expect(isAvailableVideoModel(id), id).toBe(expected);
    }
    expect(VIDEO_MODEL_LIST.map((model) => model.id)).toEqual(staticIds);
    expect(Object.keys(VIDEO_MODEL_REGISTRY)).toEqual(staticKeys);
    expect([...videoModelSchema.options]).toEqual(staticSchemaOptions);
    expect(VIDEO_MODEL_LIST.some((model) => model.id.startsWith("catalog-"))).toBe(false);
  });

  it("routes only available models and refuses inactive catalog routing", () => {
    expect(findProviderForModel("seedance-2.5")).toBe("apimart");
    expect(findProviderForModel("nano-banana-3")).toBe("apimart");
    expect(findProviderForModel("__proto__")).toBeUndefined();
    expect(findProviderForModel(catalogModel.id)).toBeUndefined();
    expect(findProviderForModel("catalog-seedance-2.5")).toBeUndefined();
    expect(() => getProviderForModel(catalogModel.id)).toThrow(/Unknown model ID/);

    setActivePricingTariffs(activeSnapshot);
    expect(findProviderForModel(catalogModel.id)).toBe("apimart");
    expect(getProviderForModel(catalogModel.id)).toBe("apimart");
    setActivePricingTariffs(
      catalogTestSnapshot({ videoModels: [catalogModel], pausedModels: ["apimart/*"] }),
    );
    expect(findProviderForModel(catalogModel.id)).toBeUndefined();
    expect(() => getProviderForModel(catalogModel.id)).toThrow();
  });

  it("checks exact catalog duration entries and keeps static range semantics", () => {
    expect(isVideoDurationInRange("seedance-2.0", 4)).toBe(true);
    expect(isVideoDurationInRange("seedance-2.0", 15)).toBe(true);
    expect(isVideoDurationInRange("seedance-2.0", 3)).toBe(false);
    expect(isVideoDurationInRange("veo-3.1-fast-generate-preview", 5)).toBe(true);
    expect(isVideoDurationInRange("veo-3.1-fast-generate-preview", 9)).toBe(false);
    expect(isVideoDurationInRange("unknown-model", 5)).toBe(false);
    expect(isVideoDurationInRange(catalogModel.id, 5)).toBe(false);

    setActivePricingTariffs(catalogTestSnapshot({ videoModels: [catalogModel, sparseModel] }));
    for (const duration of [4, 8]) {
      expect(isVideoDurationInRange(sparseModel.id, duration), String(duration)).toBe(true);
    }
    for (const duration of [3, 5, 6, 7, 9, 4.5]) {
      expect(isVideoDurationInRange(sparseModel.id, duration), String(duration)).toBe(false);
    }
    setActivePricingTariffs(
      catalogTestSnapshot({ videoModels: [catalogModel], pausedModels: [catalogModel.id] }),
    );
    expect(isVideoDurationInRange(catalogModel.id, 5)).toBe(false);
  });

  it("exposes an active video model schema limited to built-ins and live entries", () => {
    for (const [id, expected] of [
      ["seedance-2.5", true],
      ["nano-banana-2", false],
      [catalogModel.id, false],
      ["catalog-seedance-2.5", false],
    ] as const) {
      expect(activeVideoModelSchema.safeParse(id).success, id).toBe(expected);
    }
    setActivePricingTariffs(activeSnapshot);
    expect(activeVideoModelSchema.safeParse(catalogModel.id).success).toBe(true);
    expect(activeVideoModelSchema.safeParse("catalog-seedance-3-missing").success).toBe(false);
    setActivePricingTariffs(
      catalogTestSnapshot({ videoModels: [catalogModel], pausedModels: [catalogModel.id] }),
    );
    expect(activeVideoModelSchema.safeParse(catalogModel.id).success).toBe(false);
  });
});
