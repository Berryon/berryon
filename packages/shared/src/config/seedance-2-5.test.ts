import { describe, expect, it } from "vitest";
import { quoteVideoMicroUsd } from "../lib/quote";
import {
  generateVideoSchema,
  generateVideoTaskSchema,
  marketingVideoGenerateSchema,
} from "../schemas/ai-image";
import { videoModelSchema } from "../schemas/generation-model";
import { VIDEO_MODEL_PRICING_MAP } from "./model-pricing-map";
import { VIDEO_MODEL_REGISTRY } from "./model-registry";
import { applyUsageMarkupMicroUsd } from "./pricing";
import { PRICING_PROFILES } from "./pricing-profiles";
import {
  buildSeedance25PricingProfileData,
  SEEDANCE_2_5_DURATIONS,
  SEEDANCE_2_5_MODEL_IDS,
  SEEDANCE_2_5_MODELS,
  SEEDANCE_2_5_RESOLUTION_RATE_SOURCES,
  SEEDANCE_2_5_WORKFLOW_VIDEO_MODELS,
  selectExplicitWorkflowVideoModels,
} from "./seedance-2-5";

const DURATIONS_4_TO_30 = Array.from({ length: 27 }, (_, index) => index + 4);
const PROJECT_ID = "00000000-0000-4000-8000-000000000001";

describe("Seedance 2.5 protocol family definition", () => {
  it("keeps the ordered legal IDs and the existing video schema list", () => {
    expect(SEEDANCE_2_5_MODEL_IDS).toEqual(["seedance-2.5", "seedance-2-5-flash"]);
    expect(SEEDANCE_2_5_DURATIONS).toEqual(DURATIONS_4_TO_30);
    expect(Object.keys(SEEDANCE_2_5_MODELS)).toEqual([...SEEDANCE_2_5_MODEL_IDS]);
    expect(videoModelSchema.options).toEqual([
      "veo-3.1-generate-preview",
      "veo-3.1-fast-generate-preview",
      "kling-v4.5-preview",
      "kling-v3-pro",
      "seedance-v1.5-pro",
      "seedance-2.0",
      "seedance-2.5",
      "seedance-2-5-flash",
      "seedance-2.0-fast",
      "happy-horse",
      "minimax-h3",
      "grok-imagine-video-1.5",
      "magi-2",
      "happywan",
      "happywan-prime",
      "muse-video-2",
    ]);
    for (const modelId of SEEDANCE_2_5_MODEL_IDS) {
      expect(videoModelSchema.safeParse(modelId).success).toBe(true);
    }
    for (const invalidModel of ["seedance-2.5-flash", "seedance-2.5-fast", "seedance-2-5"]) {
      expect(videoModelSchema.safeParse(invalidModel).success).toBe(false);
    }
  });

  it("projects the shared protocol and capabilities into the video registry", () => {
    expect(VIDEO_MODEL_REGISTRY["seedance-2.5"]).toEqual({
      id: "seedance-2.5",
      name: "Seedance 2.5",
      provider: "apimart",
      supportedDurations: DURATIONS_4_TO_30,
      supportedAspectRatios: ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
      supportedResolutions: ["480p", "720p", "1080p"],
      supportsAudio: true,
      maxReferenceImages: 0,
    });
    expect(VIDEO_MODEL_REGISTRY["seedance-2-5-flash"]).toEqual({
      id: "seedance-2-5-flash",
      name: "Seedance 2.5 Flash",
      provider: "apimart",
      supportedDurations: DURATIONS_4_TO_30,
      supportedAspectRatios: ["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
      supportedResolutions: ["480p", "720p"],
      supportsAudio: true,
      maxReferenceImages: 0,
    });
    expect(SEEDANCE_2_5_MODELS["seedance-2.5"].apimart).toEqual({
      model: "seedance-2.5",
      aspectRatioField: "size",
      audioField: "generate_audio",
      defaultResolution: "720p",
    });
    expect(SEEDANCE_2_5_MODELS["seedance-2-5-flash"].apimart).toEqual({
      model: "seedance-2-5-flash",
      aspectRatioField: "size",
      autoAspectRatioValue: "adaptive",
      audioField: "generate_audio",
      defaultResolution: "720p",
    });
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

describe("Seedance 2.5 family pricing and quotes", () => {
  const expectedRates: Record<(typeof SEEDANCE_2_5_MODEL_IDS)[number], Record<string, number>> = {
    "seedance-2.5": { "480p": 120_100, "720p": 270_000, "1080p": 668_250 },
    "seedance-2-5-flash": { "480p": 63_120, "720p": 141_920 },
  };

  it("keeps exact profile tiers, ids, and bindings", () => {
    expect(PRICING_PROFILES["video-seedance-2-5"].baseMicroUsd).toBe(270_000);
    expect(PRICING_PROFILES["video-seedance-2-5-flash"].baseMicroUsd).toBe(141_920);
    expect(SEEDANCE_2_5_RESOLUTION_RATE_SOURCES).toEqual({
      "video-seedance-2-5": { "768p": "720p", "2k": "1080p" },
    });
    for (const modelId of SEEDANCE_2_5_MODEL_IDS) {
      const spec = SEEDANCE_2_5_MODELS[modelId];
      const profile = PRICING_PROFILES[spec.pricing.profileId];
      expect(profile.id).toBe(spec.pricing.profileId);
      expect(profile).toEqual(buildSeedance25PricingProfileData(modelId));
      expect(VIDEO_MODEL_PRICING_MAP[modelId]).toEqual({ profileId: spec.pricing.profileId });
      expect(Object.keys(profile.resolutionDurationMicroUsdMatrix ?? {})).toEqual([
        ...spec.capabilities.supportedResolutions,
      ]);
    }
  });

  it("quotes every duration and supported resolution with its exact per-second rate", () => {
    for (const modelId of SEEDANCE_2_5_MODEL_IDS) {
      const spec = SEEDANCE_2_5_MODELS[modelId];
      const rates = expectedRates[modelId];
      for (const resolution of spec.capabilities.supportedResolutions) {
        const perSecond = rates[resolution];
        expect(perSecond).toBeDefined();
        for (const duration of DURATIONS_4_TO_30) {
          const quote = quoteVideoMicroUsd({ modelId, resolution, duration });
          const supplier = perSecond * duration;
          expect(quote.profileId).toBe(spec.pricing.profileId);
          expect(quote.supplierMicroUsd).toBe(supplier);
          expect(quote.microUsd).toBe(applyUsageMarkupMicroUsd(supplier));
        }
      }
      for (const duration of [4, 5, 30]) {
        expect(quoteVideoMicroUsd({ modelId, duration })).toEqual(
          quoteVideoMicroUsd({ modelId, duration, resolution: "720p" }),
        );
      }
    }
  });

  it("keeps the 768p and 2k list-rate aliases on Seedance 2.5", () => {
    expect(
      quoteVideoMicroUsd({ modelId: "seedance-2.5", resolution: "768p", duration: 5 })
        .supplierMicroUsd,
    ).toBe(1_350_000);
    expect(
      quoteVideoMicroUsd({ modelId: "seedance-2.5", resolution: "2k", duration: 5 })
        .supplierMicroUsd,
    ).toBe(3_341_250);
  });
});

describe("Seedance 2.5 family request schemas", () => {
  const baseRequest = {
    prompt: "A product launch film",
    aspectRatio: "16:9",
    resolution: "480p",
  };

  it("accepts every supported duration and rejects invalid durations for both models", () => {
    for (const modelId of SEEDANCE_2_5_MODEL_IDS) {
      for (const duration of DURATIONS_4_TO_30) {
        expect(
          generateVideoSchema.safeParse({
            ...baseRequest,
            projectId: PROJECT_ID,
            model: modelId,
            duration,
          }).success,
        ).toBe(true);
        expect(
          generateVideoTaskSchema.safeParse({
            ...baseRequest,
            projectId: PROJECT_ID,
            model: modelId,
            duration,
          }).success,
        ).toBe(true);
        expect(
          marketingVideoGenerateSchema.safeParse({ ...baseRequest, model: modelId, duration })
            .success,
        ).toBe(true);
      }
      for (const duration of [3, 31, 0, -1, 4.5]) {
        expect(
          generateVideoSchema.safeParse({
            ...baseRequest,
            projectId: PROJECT_ID,
            model: modelId,
            duration,
          }).success,
        ).toBe(false);
        expect(
          generateVideoTaskSchema.safeParse({
            ...baseRequest,
            projectId: PROJECT_ID,
            model: modelId,
            duration,
          }).success,
        ).toBe(false);
        expect(
          marketingVideoGenerateSchema.safeParse({ ...baseRequest, model: modelId, duration })
            .success,
        ).toBe(false);
      }
    }
  });

  it("keeps the audio flags, aspect ratios, resolutions, and reference limits aligned", () => {
    for (const modelId of SEEDANCE_2_5_MODEL_IDS) {
      const model = VIDEO_MODEL_REGISTRY[modelId];
      for (const aspectRatio of model.supportedAspectRatios) {
        expect(
          marketingVideoGenerateSchema.safeParse({
            ...baseRequest,
            model: modelId,
            duration: 5,
            aspectRatio,
            resolution: model.supportedResolutions?.[0],
            generateAudio: false,
          }).success,
        ).toBe(true);
      }
      for (const resolution of model.supportedResolutions ?? []) {
        expect(
          marketingVideoGenerateSchema.safeParse({
            ...baseRequest,
            model: modelId,
            duration: 5,
            resolution,
            generateAudio: true,
          }).success,
        ).toBe(true);
      }
      for (const patch of [
        { referenceImages: ["https://example.com/photo.png"] },
        { referenceVideos: ["https://example.com/clip.mp4"] },
        { referenceAudios: ["https://example.com/sound.mp3"] },
        { startImage: "https://example.com/start.png" },
        { endImage: "https://example.com/end.png" },
      ]) {
        expect(
          marketingVideoGenerateSchema.safeParse({
            ...baseRequest,
            model: modelId,
            duration: 5,
            ...patch,
          }).success,
        ).toBe(false);
      }
    }
    expect(
      marketingVideoGenerateSchema.safeParse({
        ...baseRequest,
        model: "seedance-2.5",
        duration: 5,
        aspectRatio: "auto",
      }).success,
    ).toBe(true);
    expect(
      marketingVideoGenerateSchema.safeParse({
        ...baseRequest,
        model: "seedance-2.5",
        duration: 5,
        resolution: "1080p",
      }).success,
    ).toBe(true);
  });
});
