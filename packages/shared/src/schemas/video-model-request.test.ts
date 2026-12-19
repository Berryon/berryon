import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setActivePricingTariffs } from "../config/pricing-tariff-store";
import type { PricingTariffSnapshot } from "../config/pricing-tariffs";
import { agentGenerationOverridesSchema } from "./agent";
import {
  generateVideoSchema,
  generateVideoTaskSchema,
  storedGenerateVideoSchema,
  storedGenerateVideoTaskSchema,
} from "./ai-image";
import { editVideoSchema } from "./edit-video";
import { generationTaskRequestPayloadSchema } from "./generation-task-payload";
import {
  createNodeFlowDocument,
  nodeFlowDocumentSchema,
  nodeFlowVideoDraftSchema,
} from "./node-flow";
import { catalogTestModel, catalogTestSnapshot } from "./video-model-catalog.test-fixtures";

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";
const URLS = {
  image: "https://img.berryon.ai/reference.png",
  video: "https://img.berryon.ai/reference.mp4",
  audio: "https://img.berryon.ai/reference.mp3",
  asset: "asset://asset-private-1",
};
const catalogModel = catalogTestModel({
  durations: [4, 5, 8],
  defaultDuration: 8,
  aspectRatios: ["auto", "16:9", "9:16"],
  defaultResolution: "720p",
  rates: { "480p": 50_000, "720p": 100_000 },
});
const snapshot = (
  patch: Partial<Omit<PricingTariffSnapshot, "schemaVersion" | "updatedAt">> = {},
): PricingTariffSnapshot =>
  catalogTestSnapshot({ revision: "request-catalog", videoModels: [catalogModel], ...patch });
const baseCatalogRequest = {
  projectId: PROJECT_ID,
  prompt: "Animate the product launch",
  model: catalogModel.id,
  aspectRatio: "16:9" as const,
  resolution: "720p" as const,
};
const request = (patch: Record<string, unknown> = {}) => ({ ...baseCatalogRequest, ...patch });

beforeEach(() => {
  setActivePricingTariffs(null);
});

afterEach(() => {
  setActivePricingTariffs(null);
});

describe("catalog video generation request schemas", () => {
  it("accepts active catalog text requests across supported parameters and defaults", () => {
    setActivePricingTariffs(snapshot());
    for (const duration of catalogModel.durations) {
      for (const aspectRatio of catalogModel.aspectRatios) {
        for (const resolution of ["480p", "720p"] as const) {
          for (const audioFlag of [{ generateAudio: true }, { audio: false }]) {
            const input = request({ duration, aspectRatio, resolution, ...audioFlag });
            expect(generateVideoSchema.safeParse(input).success).toBe(true);
            expect(generateVideoTaskSchema.safeParse(input).success).toBe(true);
          }
        }
      }
    }
    expect(generateVideoSchema.parse(baseCatalogRequest)).toMatchObject({
      model: catalogModel.id,
      duration: catalogModel.defaultDuration,
      aspectRatio: "16:9",
    });
  });

  it("chooses a supported default aspect ratio and entry duration for catalog models", () => {
    const portrait = catalogTestModel({
      upstreamModel: "seedance-3-portrait",
      durations: [4, 8],
      defaultDuration: 8,
      aspectRatios: ["9:16", "1:1"],
      rates: { "720p": 100_000 },
    });
    const wideSecond = catalogTestModel({
      upstreamModel: "seedance-3-wide",
      durations: [4, 8],
      defaultDuration: 4,
      aspectRatios: ["9:16", "16:9"],
      rates: { "720p": 100_000 },
    });
    setActivePricingTariffs(snapshot({ videoModels: [portrait, wideSecond] }));
    expect(
      generateVideoSchema.parse({ projectId: PROJECT_ID, prompt: "Portrait", model: portrait.id }),
    ).toMatchObject({ duration: 8, aspectRatio: "9:16" });
    expect(
      generateVideoTaskSchema.parse({
        projectId: PROJECT_ID,
        prompt: "Wide",
        model: wideSecond.id,
      }),
    ).toMatchObject({ duration: 4, aspectRatio: "16:9" });
  });

  it("rejects inactive, paused, cold-start, unknown, or malformed catalog models", () => {
    for (const schema of [generateVideoSchema, generateVideoTaskSchema]) {
      setActivePricingTariffs(null);
      expect(schema.safeParse(baseCatalogRequest).success).toBe(false);
      for (const pausedModels of [[catalogModel.id], ["apimart/*"]]) {
        setActivePricingTariffs(snapshot({ pausedModels }));
        expect(schema.safeParse(baseCatalogRequest).success).toBe(false);
      }
      setActivePricingTariffs(snapshot({ videoModels: [] }));
      expect(schema.safeParse(baseCatalogRequest).success).toBe(false);
      setActivePricingTariffs(snapshot());
      for (const model of [
        "catalog-seedance-3-missing",
        "catalog-seedance-2.5",
        "catalog-../x",
        "seedance-2.5-flash",
        "not-a-model",
      ]) {
        expect(schema.safeParse(request({ model })).success, model).toBe(false);
      }
    }
  });

  it("rejects out-of-range durations, unsupported ratios, and unsupported resolutions", () => {
    setActivePricingTariffs(snapshot());
    for (const patch of [
      { duration: 3 },
      { duration: 6 },
      { duration: 9 },
      { duration: 4.5 },
      { aspectRatio: "1:1" },
      { aspectRatio: "21:9" },
      { resolution: "1080p" },
      { resolution: "768p" },
      { resolution: "2k" },
    ]) {
      const input = request(patch);
      expect(generateVideoSchema.safeParse(input).success, JSON.stringify(patch)).toBe(false);
      expect(generateVideoTaskSchema.safeParse(input).success, JSON.stringify(patch)).toBe(false);
    }
  });

  it("rejects every attached-media field on the text-only template with its original path", () => {
    setActivePricingTariffs(snapshot());
    for (const [patch, field] of [
      [{ referenceImages: [URLS.image] }, "referenceImages"],
      [{ referenceVideos: [URLS.video] }, "referenceVideos"],
      [{ referenceAudios: [URLS.audio] }, "referenceAudios"],
      [{ referenceVideoSeconds: [5] }, "referenceVideoSeconds"],
      [{ referenceAudioSeconds: [5] }, "referenceAudioSeconds"],
      [{ startImage: URLS.image }, "startImage"],
      [{ endImage: URLS.image }, "endImage"],
      [{ videoInputMode: "first-frame" }, "videoInputMode"],
      [{ videoInputMode: "reference" }, "videoInputMode"],
    ] as const) {
      for (const schema of [generateVideoSchema, generateVideoTaskSchema]) {
        const result = schema.safeParse(request({ duration: 5, ...patch }));
        expect(result.success, `${field}:${JSON.stringify(patch)}`).toBe(false);
        if (!result.success) {
          expect(result.error.issues.some((issue) => issue.path[0] === field)).toBe(true);
        }
      }
    }
    for (const schema of [generateVideoSchema, generateVideoTaskSchema]) {
      const result = schema.safeParse(request({ duration: 5, referenceAssets: [URLS.asset] }));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues).toEqual(
          expect.arrayContaining([expect.objectContaining({ path: ["referenceAssets"] })]),
        );
        expect(result.error.issues.some((issue) => issue.path[0] === "model")).toBe(false);
      }
    }
    expect(
      generateVideoSchema.safeParse(request({ duration: 5, referenceImages: [] })).success,
    ).toBe(true);
  });

  it("keeps built-in static behavior unchanged", () => {
    setActivePricingTariffs(snapshot());
    const builtin = request({
      model: "seedance-2.0",
      duration: 5,
      referenceImages: [URLS.image],
    });
    expect(generateVideoSchema.safeParse(builtin).success).toBe(true);
    expect(
      generateVideoTaskSchema.safeParse({ ...builtin, referenceAssets: [URLS.asset] }).success,
    ).toBe(true);
    expect(
      generateVideoSchema.parse({ ...builtin, referenceAssets: [URLS.asset] }),
    ).not.toHaveProperty("referenceAssets");
    expect(generateVideoSchema.safeParse({ ...builtin, duration: 3 }).success).toBe(false);
  });

  it("limits Agent video preferences to built-ins and active catalog entries", () => {
    expect(
      agentGenerationOverridesSchema.safeParse({ videoModelIds: ["seedance-2.5"] }).success,
    ).toBe(true);
    expect(
      agentGenerationOverridesSchema.safeParse({ videoModelIds: [catalogModel.id] }).success,
    ).toBe(false);
    expect(
      agentGenerationOverridesSchema.safeParse({ videoModelId: catalogModel.id }).success,
    ).toBe(false);
    setActivePricingTariffs(snapshot());
    expect(
      agentGenerationOverridesSchema.safeParse({
        videoModelIds: ["seedance-2.5", catalogModel.id],
        videoModelId: catalogModel.id,
      }).success,
    ).toBe(true);
    setActivePricingTariffs(snapshot({ pausedModels: [catalogModel.id] }));
    expect(
      agentGenerationOverridesSchema.safeParse({ videoModelIds: [catalogModel.id] }).success,
    ).toBe(false);
    expect(
      agentGenerationOverridesSchema.safeParse({ videoModelId: catalogModel.id }).success,
    ).toBe(false);
  });
});

describe("persisted catalog video schemas", () => {
  it("keeps stored drafts, Flow documents, and historical payloads readable after cold start", () => {
    for (const schema of [storedGenerateVideoSchema, storedGenerateVideoTaskSchema]) {
      expect(schema.safeParse({ ...baseCatalogRequest, duration: 5 }).success).toBe(true);
      for (const model of ["catalog-seedance-2.5", "catalog-kling-video-3"]) {
        expect(schema.safeParse(request({ model, duration: 5 })).success, model).toBe(true);
      }
    }
    const draft = {
      model: catalogModel.id,
      mode: "text" as const,
      duration: 5,
      aspectRatio: "16:9" as const,
      resolution: "720p" as const,
    };
    expect(nodeFlowVideoDraftSchema.parse(draft).model).toBe(catalogModel.id);
    const flowDocument = {
      ...createNodeFlowDocument(),
      nodes: [
        {
          id: "video",
          type: "video",
          position: { x: 0, y: 0 },
          title: "",
          media: null,
          draft: { prompt: "", count: 1, video: draft },
          origin: null,
        },
      ],
    };
    expect(nodeFlowDocumentSchema.parse(flowDocument).nodes[0]?.draft.video?.model).toBe(
      catalogModel.id,
    );
    const historicalPayload = { ...baseCatalogRequest, duration: 5 };
    expect(generationTaskRequestPayloadSchema.safeParse(historicalPayload).success).toBe(true);
    expect(
      generationTaskRequestPayloadSchema.safeParse({
        operation: "video_generate",
        payload: historicalPayload,
      }).success,
    ).toBe(true);
  });

  it("rejects malformed catalog ids and disallows editing with catalog models", () => {
    for (const schema of [storedGenerateVideoSchema, storedGenerateVideoTaskSchema]) {
      for (const model of ["catalog-../x", "catalog-", "catalog-Seedance-3", "catalog-__proto__"]) {
        expect(schema.safeParse(request({ model })).success, model).toBe(false);
      }
    }
    expect(
      nodeFlowVideoDraftSchema.safeParse({
        model: "catalog-../x",
        mode: "text",
        duration: 5,
        aspectRatio: "16:9",
      }).success,
    ).toBe(false);
    expect(
      editVideoSchema.safeParse({
        projectId: PROJECT_ID,
        prompt: "Edit the clip",
        videoUrl: URLS.video,
        inputDuration: 5,
        inputWidth: 1920,
        inputHeight: 1080,
        model: catalogModel.id,
      }).success,
    ).toBe(false);
  });
});
