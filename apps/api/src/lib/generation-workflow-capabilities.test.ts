import {
  IMAGE_MODEL_REGISTRY,
  type PricingTariffSnapshot,
  SEEDANCE_2_5_MODEL_IDS,
  SEEDANCE_2_5_MODELS,
  SEEDANCE_2_5_WORKFLOW_VIDEO_MODELS,
  setActivePricingTariffs,
  VIDEO_MODEL_REGISTRY,
} from "@repo/shared";
import { describe, expect, it } from "vitest";
import {
  getWorkflowCapabilityProvider,
  WORKFLOW_CAPABILITY_KEYS,
} from "./generation-workflow-capabilities";

const TASK_TYPE_BY_OPERATION: Record<string, string> = {
  generate: "image_generate",
  inpaint: "image_inpaint",
  upscale: "image_upscale",
  bg_remove: "image_background_remove",
  vectorize: "image_vectorize",
  angle: "image_angle",
  expand: "image_expand",
  decompose: "image_decompose",
  video_generate: "video_generate",
  video_edit: "video_edit",
};

describe("Workflow capability registry", () => {
  it("contains one stable key for every reviewed operation/provider/model combination", () => {
    expect(WORKFLOW_CAPABILITY_KEYS).toHaveLength(61);
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("generate:apimart:flux-3.1-image");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("generate:apimart:flux-3.1-image-fast");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("generate:apimart:muse-image-2");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain(
      "angle:fal:fal-ai/qwen-image-edit-2511-multiple-angles",
    );
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("video_generate:apimart:muse-video-2");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("video_generate:fal:muse-video-2-fast");
    for (const [providerModel, provider] of [
      ["muse-video-2", "apimart"],
      ["muse-video-2-fast", "fal"],
    ] as const)
      expect(getWorkflowCapabilityProvider({ taskType: "video_generate", providerModel })).toBe(
        provider,
      );
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("video_generate:apimart:kling-v4.5-preview");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("video_generate:apimart:seedance-2.6");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("video_generate:apimart:pixverse-v7");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("video_generate:apimart:seedance-2.6-flash");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("vectorize:fal:fal-ai/recraft/vectorize");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("generate:apimart:nano-banana-3");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("inpaint:apimart:nano-banana-3");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("upscale:apimart:nano-banana-3");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("decompose:apimart:nano-banana-3");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("generate:apimart:kling-v4-long-image");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("video_generate:apimart:seedance-2-5-flash");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("video_generate:apimart:magi-2");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("video_generate:apimart:happywan");
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("video_generate:apimart:happywan-prime");
    expect(new Set(WORKFLOW_CAPABILITY_KEYS).size).toBe(WORKFLOW_CAPABILITY_KEYS.length);
  });

  it("admits the Seedance 2.5 family only by explicit workflow adapter selection", () => {
    expect(SEEDANCE_2_5_WORKFLOW_VIDEO_MODELS).toEqual([...SEEDANCE_2_5_MODEL_IDS]);
    const keys = new Set<string>(WORKFLOW_CAPABILITY_KEYS);
    for (const modelId of SEEDANCE_2_5_MODEL_IDS) {
      const spec = SEEDANCE_2_5_MODELS[modelId];
      const admitted = spec.workflow.videoGenerateAdapter === "apimart";
      expect(admitted).toBe(true);
      expect(keys.has(`video_generate:apimart:${modelId}`)).toBe(admitted);
      expect(
        getWorkflowCapabilityProvider({ taskType: "video_generate", providerModel: modelId }),
      ).toBe(admitted ? "apimart" : null);
      expect(
        getWorkflowCapabilityProvider({ taskType: "video_edit", providerModel: modelId }),
      ).toBeNull();
    }
  });

  it("routes Nano Banana 2.1 generation and reference editing to fal", () => {
    expect(WORKFLOW_CAPABILITY_KEYS).toContain("generate:fal:nano-banana-2.1");
    for (const mediaInputCount of [0, 1, 14]) {
      expect(
        getWorkflowCapabilityProvider({
          taskType: "image_generate",
          providerModel: "nano-banana-2.1",
          mediaInputCount,
        }),
      ).toBe("fal");
    }
  });

  it("routes GPT Image 2.6 generation to APIMart", () => {
    for (const providerModel of ["gpt-image-2.6-flare", "gpt-image-2.6-sunburst"]) {
      expect(WORKFLOW_CAPABILITY_KEYS).toContain(`generate:apimart:${providerModel}`);
      for (const mediaInputCount of [0, 1, 16]) {
        expect(
          getWorkflowCapabilityProvider({
            mediaInputCount,
            providerModel,
            taskType: "image_generate",
          }),
        ).toBe("apimart");
      }
    }
  });

  it("is generated from the same provider decisions used by API routing", () => {
    for (const key of WORKFLOW_CAPABILITY_KEYS) {
      const [operation, expectedProvider, ...modelParts] = key.split(":");
      const providerModel = modelParts.join(":");
      const taskType = TASK_TYPE_BY_OPERATION[operation];
      expect(taskType, key).toBeDefined();

      const mediaInputCount =
        key === "generate:apimart:nano-banana-2" || operation !== "generate" ? 1 : 0;
      expect(
        getWorkflowCapabilityProvider({
          taskType,
          providerModel,
          mediaInputCount,
        }),
        key,
      ).toBe(expectedProvider);
    }
  });
});

it("covers every selectable image/video model, with and without reference media", () => {
  for (const providerModel of Object.keys(IMAGE_MODEL_REGISTRY)) {
    for (const mediaInputCount of [0, 1]) {
      expect(
        getWorkflowCapabilityProvider({
          taskType: "image_generate",
          providerModel,
          mediaInputCount,
        }),
        providerModel,
      ).not.toBeNull();
    }
  }
  for (const model of Object.values(VIDEO_MODEL_REGISTRY)) {
    expect(
      getWorkflowCapabilityProvider({ taskType: "video_generate", providerModel: model.id }),
      model.id,
    ).toBe(model.provider);
    if (model.supportsVideoEdit)
      expect(
        getWorkflowCapabilityProvider({ taskType: "video_edit", providerModel: model.id }),
        model.id,
      ).toBe("apimart");
  }
  expect(
    getWorkflowCapabilityProvider({ taskType: "video_edit", providerModel: "magi-2" }),
  ).toBeNull();
});

it("admits only active unpaused catalog entries for text-to-video generation", () => {
  const catalogModel: NonNullable<PricingTariffSnapshot["videoModels"]>[number] = {
    id: "catalog-seedance-3.0",
    name: "Seedance 3.0",
    adapter: "apimart-seedance-text-v1",
    upstreamModel: "seedance-3.0",
    durations: [4, 5, 8],
    defaultDuration: 8,
    aspectRatios: ["auto", "16:9"],
    defaultResolution: "720p",
    rates: { "720p": 200_000 },
  };
  const snapshot = (
    patch: Partial<Pick<PricingTariffSnapshot, "pausedModels" | "videoModels">> = {},
  ): PricingTariffSnapshot => ({
    schemaVersion: 1,
    revision: "000004-20261219T130000Z-catalog1",
    updatedAt: "2026-12-19T13:00:00Z",
    profiles: {},
    videoModels: [catalogModel],
    ...patch,
  });
  try {
    setActivePricingTariffs(snapshot());
    expect(
      getWorkflowCapabilityProvider({
        taskType: "video_generate",
        providerModel: catalogModel.id,
      }),
    ).toBe("apimart");
    expect(
      getWorkflowCapabilityProvider({
        taskType: "video_generate",
        providerModel: catalogModel.id,
        mediaInputCount: 1,
      }),
    ).toBeNull();
    expect(
      getWorkflowCapabilityProvider({
        taskType: "video_edit",
        providerModel: catalogModel.id,
      }),
    ).toBeNull();
    expect(
      getWorkflowCapabilityProvider({
        taskType: "image_generate",
        providerModel: catalogModel.id,
      }),
    ).toBeNull();

    setActivePricingTariffs(snapshot({ pausedModels: ["apimart/seedance-3.0"] }));
    expect(
      getWorkflowCapabilityProvider({
        taskType: "video_generate",
        providerModel: catalogModel.id,
      }),
    ).toBeNull();
    setActivePricingTariffs(snapshot({ videoModels: [] }));
    expect(
      getWorkflowCapabilityProvider({
        taskType: "video_generate",
        providerModel: catalogModel.id,
      }),
    ).toBeNull();
  } finally {
    setActivePricingTariffs(null);
  }
});
