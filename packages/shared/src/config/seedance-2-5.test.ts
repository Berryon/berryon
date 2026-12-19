import { describe, expect, it } from "vitest";
import { generateVideoTaskSchema, marketingVideoGenerateSchema } from "../schemas/ai-image";
import { videoModelSchema } from "../schemas/generation-model";
import { VIDEO_MODEL_PRICING_MAP } from "./model-pricing-map";
import { VIDEO_MODEL_REGISTRY } from "./model-registry";
import { PRICING_PROFILES } from "./pricing-profiles";
import {
  SEEDANCE_2_5_DURATIONS,
  SEEDANCE_2_5_MODEL_IDS,
  SEEDANCE_2_5_MODELS,
  SEEDANCE_2_5_RESOLUTION_RATE_SOURCES,
  SEEDANCE_2_5_WORKFLOW_VIDEO_MODELS,
  selectExplicitWorkflowVideoModels,
} from "./seedance-2-5";

const DURATIONS_4_TO_30 = Array.from({ length: 27 }, (_, index) => index + 4);
const PROJECT_ID = "00000000-0000-4000-8000-000000000001";
const EXPECTED_MODELS = {
  "seedance-2.5": {
    name: "Seedance 2.5",
    aspects: ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
    resolutions: ["480p", "720p", "1080p"],
    autoAspectRatioValue: undefined,
    profileId: "video-seedance-2-5",
    perSecondMicroUsd: { "480p": 120_100, "720p": 270_000, "1080p": 668_250 },
  },
  "seedance-2-5-flash": {
    name: "Seedance 2.5 Flash",
    aspects: ["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
    resolutions: ["480p", "720p"],
    autoAspectRatioValue: "adaptive",
    profileId: "video-seedance-2-5-flash",
    perSecondMicroUsd: { "480p": 63_120, "720p": 141_920 },
  },
} as const;

describe("Seedance 2.5 single protocol definition", () => {
  it("derives IDs in definition order and projects them through the video schema and registry", () => {
    expect(SEEDANCE_2_5_MODEL_IDS).toEqual(["seedance-2.5", "seedance-2-5-flash"]);
    expect(SEEDANCE_2_5_DURATIONS).toEqual(DURATIONS_4_TO_30);
    expect(Object.keys(SEEDANCE_2_5_MODELS)).toEqual([...SEEDANCE_2_5_MODEL_IDS]);
    for (const modelId of SEEDANCE_2_5_MODEL_IDS) {
      expect(videoModelSchema.safeParse(modelId).success).toBe(true);
      const expected = EXPECTED_MODELS[modelId];
      expect(VIDEO_MODEL_REGISTRY[modelId]).toEqual({
        id: modelId,
        name: expected.name,
        provider: "apimart",
        supportedDurations: DURATIONS_4_TO_30,
        supportedAspectRatios: expected.aspects,
        supportedResolutions: expected.resolutions,
        supportsAudio: true,
        maxReferenceImages: 0,
      });
      expect(SEEDANCE_2_5_MODELS[modelId].apimart).toEqual({
        model: modelId,
        aspectRatioField: "size",
        audioField: "generate_audio",
        defaultResolution: "720p",
        ...(expected.autoAspectRatioValue
          ? { autoAspectRatioValue: expected.autoAspectRatioValue }
          : {}),
      });
    }
    for (const invalidModel of ["seedance-2.5-flash", "seedance-2.5-fast", "seedance-2-5"]) {
      expect(videoModelSchema.safeParse(invalidModel).success).toBe(false);
    }
  });

  it("admits workflows only when the definition explicitly selects the adapter", () => {
    expect(SEEDANCE_2_5_WORKFLOW_VIDEO_MODELS).toEqual([...SEEDANCE_2_5_MODEL_IDS]);
    for (const modelId of SEEDANCE_2_5_MODEL_IDS) {
      expect(SEEDANCE_2_5_MODELS[modelId].workflow.videoGenerateAdapter).toBe("apimart");
    }
    const unselected = {
      ...SEEDANCE_2_5_MODELS["seedance-2.5"],
      id: "seedance-2.5" as const,
      workflow: { videoGenerateAdapter: null },
    };
    const selected = {
      ...SEEDANCE_2_5_MODELS["seedance-2-5-flash"],
      id: "seedance-2-5-flash" as const,
      workflow: { videoGenerateAdapter: "apimart" as const },
    };
    expect(unselected.provider).toBe("apimart");
    expect(selectExplicitWorkflowVideoModels([unselected, selected], "apimart")).toEqual([
      "seedance-2-5-flash",
    ]);
  });
});

describe("Seedance 2.5 derived pricing profiles", () => {
  it("keeps exact profile ids, base rates, matrices, bindings, and aliases", () => {
    expect(SEEDANCE_2_5_RESOLUTION_RATE_SOURCES).toEqual({
      "video-seedance-2-5": { "768p": "720p", "2k": "1080p" },
    });
    for (const modelId of SEEDANCE_2_5_MODEL_IDS) {
      const expected = EXPECTED_MODELS[modelId];
      const profile = PRICING_PROFILES[expected.profileId];
      expect(profile.id).toBe(expected.profileId);
      expect(profile.baseMicroUsd).toBe(expected.perSecondMicroUsd["720p"]);
      expect(Object.keys(profile.resolutionDurationMicroUsdMatrix ?? {})).toEqual([
        ...expected.resolutions,
      ]);
      expect(profile.resolutionDurationMicroUsdMatrix).toEqual(
        Object.fromEntries(
          Object.entries(expected.perSecondMicroUsd).map(([resolution, perSecond]) => [
            resolution,
            Object.fromEntries(
              DURATIONS_4_TO_30.map((duration) => [duration, perSecond * duration]),
            ),
          ]),
        ),
      );
      expect(VIDEO_MODEL_PRICING_MAP[modelId]).toEqual({ profileId: expected.profileId });
    }
  });
});

describe("Seedance 2.5 derived request schemas", () => {
  const baseRequest = {
    prompt: "A product launch film",
    aspectRatio: "16:9",
    resolution: "480p",
  };
  const taskAccepts = (model: string, duration: number) =>
    generateVideoTaskSchema.safeParse({
      ...baseRequest,
      projectId: PROJECT_ID,
      model,
      duration,
    }).success;
  const marketingAccepts = (model: string, duration: number, patch = {}) =>
    marketingVideoGenerateSchema.safeParse({
      ...baseRequest,
      model,
      duration,
      ...patch,
    }).success;

  it("accepts every supported duration and rejects invalid durations across task and marketing schemas", () => {
    for (const modelId of SEEDANCE_2_5_MODEL_IDS) {
      for (const duration of DURATIONS_4_TO_30) {
        expect(taskAccepts(modelId, duration)).toBe(true);
        expect(marketingAccepts(modelId, duration)).toBe(true);
      }
      for (const duration of [3, 31, 0, -1, 4.5]) {
        expect(taskAccepts(modelId, duration)).toBe(false);
        expect(marketingAccepts(modelId, duration)).toBe(false);
      }
    }
  });

  it("keeps marketing audio flags, ratios, resolutions, and text-only media limits aligned", () => {
    for (const modelId of SEEDANCE_2_5_MODEL_IDS) {
      const expected = EXPECTED_MODELS[modelId];
      for (const generateAudio of [true, false]) {
        for (const aspectRatio of expected.aspects) {
          for (const resolution of expected.resolutions) {
            expect(marketingAccepts(modelId, 5, { aspectRatio, resolution, generateAudio })).toBe(
              true,
            );
          }
        }
      }
      for (const patch of [
        { referenceImages: ["https://example.com/photo.png"] },
        { referenceVideos: ["https://example.com/clip.mp4"] },
        { referenceAudios: ["https://example.com/sound.mp3"] },
        { startImage: "https://example.com/start.png" },
        { endImage: "https://example.com/end.png" },
      ]) {
        expect(marketingAccepts(modelId, 5, patch)).toBe(false);
      }
    }
    expect(marketingAccepts("seedance-2.5", 5, { aspectRatio: "auto" })).toBe(true);
  });
});
