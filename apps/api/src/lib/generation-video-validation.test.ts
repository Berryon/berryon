import {
  type BrandContext,
  type GenerateVideo,
  generateVideoSchema,
  type PricingTariffSnapshot,
  quoteVideoMicroUsd,
  SEEDANCE_2_5_MODEL_IDS,
  SEEDANCE_2_5_MODELS,
  setActivePricingTariffs,
  VIDEO_MODEL_LIST,
} from "@repo/shared";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const accessDatabase = vi.hoisted(() =>
  vi.fn<(...args: unknown[]) => unknown>(() => {
    throw new Error("Invalid generation must not reach task or billing database access");
  }),
);
vi.mock("../db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../db")>()),
  db: { select: accessDatabase, insert: accessDatabase, transaction: accessDatabase },
}));

// Audit persistence is intentionally allowed for rejected requests. This suite guards
// task/billing database access; security-audit.test.ts verifies the separate audit write.
vi.mock("./security-audit", () => ({ recordSecurityEvent: vi.fn(async () => undefined) }));
vi.mock("./mock-session", () => ({
  getSessionOrMock: vi.fn(async () => ({ user: { id: "user-1" } })),
}));

import { describeFlowModels } from "../routes/agent/flow-models";
import {
  resolveAgentImageModel,
  resolveAgentVideoModel,
} from "../routes/agent/generation-model-preferences";
import { buildImageDescription, buildVideoDescription } from "../routes/agent/tool-registry-models";
import { buildAgentTools } from "../routes/agent/tools";
import generateRoute from "../routes/ai-images/generate";
import videoRoute, { prepareFlowVideoGeneration } from "../routes/ai-images/video";
import { MockAIService } from "../test/mocks";
import { compileGenerationContext } from "./generation-context-compiler";
import {
  attachGenerationExecutionSpec,
  compileGenerationExecutionSpec,
} from "./generation-execution-spec";
import { assertProviderRequest } from "./generation-provider-validation";
import { prepareStoredGenerationTaskSubmission } from "./generation-task-resubmission";
import { submitGenerationTask } from "./generation-task-service";
import {
  assertImageGenerationParameters,
  assertMidjourneyPromptLength,
  assertVideoGenerationParameters,
} from "./generation-task-service-helpers";
import {
  refreshPricingTariffsIfStale,
  resetPricingTariffsLoaderForTests,
  setPricingTariffsReaderForTests,
} from "./pricing-tariffs-loader";

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  resetPricingTariffsLoaderForTests();
  vi.unstubAllEnvs();
});

const catalogModel: NonNullable<PricingTariffSnapshot["videoModels"]>[number] = {
  id: "catalog-seedance-3.0",
  name: "Seedance 3.0",
  adapter: "apimart-seedance-text-v1",
  upstreamModel: "seedance-3.0",
  durations: [4, 5, 8],
  defaultDuration: 8,
  aspectRatios: ["auto", "16:9", "9:16"],
  defaultResolution: "720p",
  rates: { "480p": 100_000, "720p": 200_000, "1080p": 400_000 },
};
const catalogId = catalogModel.id;
const catalogSnapshot: PricingTariffSnapshot = {
  schemaVersion: 1,
  revision: "000004-20261219T130000Z-catalog1",
  updatedAt: "2026-12-19T13:00:00Z",
  markupRate: 0.25,
  profiles: {},
  videoModels: [catalogModel],
};
const delistedSnapshot: PricingTariffSnapshot = {
  schemaVersion: 1,
  revision: "000005-20261219T130000Z-delisted",
  updatedAt: "2026-12-19T13:00:00Z",
  markupRate: 0.25,
  profiles: {},
  videoModels: [],
};

describe("APIMart Midjourney prompt preflight", () => {
  it("checks normalized v8.2 prompt and structured controls without applying the rule to older models", () => {
    expect(() =>
      assertMidjourneyPromptLength({ model: "midjourney-v8.2", prompt: "x".repeat(1006) }),
    ).not.toThrow();
    expect(() =>
      assertMidjourneyPromptLength({ model: "midjourney-v8.2", prompt: "x".repeat(1007) }),
    ).toThrowError(
      expect.objectContaining({
        status: 400,
        code: "MIDJOURNEY_PROMPT_TOO_LONG",
        details: { model: "midjourney-v8.2", field: "prompt", length: 1024, limit: 1023 },
      }),
    );
    expect(() =>
      assertMidjourneyPromptLength({
        model: "midjourney-v8.2",
        prompt: `${"x".repeat(1000)} --style raw`,
      }),
    ).not.toThrow();
    expect(() =>
      assertMidjourneyPromptLength({
        model: "midjourney-v8.2",
        prompt: "x".repeat(1000),
        negativePrompt: "y".repeat(30),
      }),
    ).toThrowError(expect.objectContaining({ code: "MIDJOURNEY_PROMPT_TOO_LONG" }));
    expect(() =>
      assertMidjourneyPromptLength({ model: "midjourney-v8.1", prompt: "x".repeat(1024) }),
    ).not.toThrow();
  });

  it.each(["agent", "ui"] as const)(
    "rejects %s submissions before task creation and billing",
    async (source) => {
      await expect(
        submitGenerationTask({
          type: "image_generate",
          source,
          userId: "user-1",
          projectId: null,
          aiService,
          request: {
            model: "midjourney-v8.2",
            prompt: "x".repeat(1024),
            aspectRatio: "1:1",
            imageSize: "1K",
            numberOfImages: 4,
          },
        }),
      ).rejects.toMatchObject({ code: "MIDJOURNEY_PROMPT_TOO_LONG", status: 400 });
      expect(accessDatabase).not.toHaveBeenCalled();
    },
  );

  it("rejects a short Agent prompt expanded by Brand Kit and Moodboard context", async () => {
    const compiled = compileGenerationContext({
      model: "midjourney-v8.2",
      prompt: "Portrait",
      brandContext: {
        brandName: "Luma",
        positioning: "Editorial",
        keywords: [],
        styleSummary: "",
        colors: [],
        typography: { personality: "" },
        graphicLanguage: { shapes: [], iconStyle: "", textureNotes: "", illustrationStyle: "" },
        layoutSystem: { preferredFormats: [], composition: "", density: "", logoPlacement: "" },
        voice: { tone: [], commonWords: [], forbiddenWords: [], headlineStyle: "", ctaStyle: "" },
        references: [],
        mustUse: [],
        avoid: [],
        priorityRules: [],
        agentSummary: {
          promptPrefix: "Brand ".repeat(110),
          referenceStrategy: "",
          negativePrompt: "",
          missingInfoPolicy: "",
          updatedAt: "2026-09-26T00:00:00.000Z",
        },
      } satisfies BrandContext,
      moodboardContext: {
        id: "00000000-0000-0000-0000-000000000030",
        name: "Editorial",
        styleSummary: "Soft glass ".repeat(40),
        referenceImages: [],
      },
      referenceLimit: 14,
    });
    expect(compiled.prompt).toContain("Brand Brand");
    expect(compiled.prompt).toContain("Moodboard visual direction:");
    await expect(
      submitGenerationTask({
        type: "image_generate",
        source: "agent",
        userId: "user-1",
        projectId: null,
        aiService,
        request: {
          model: "midjourney-v8.2",
          prompt: compiled.prompt,
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 4,
        },
      }),
    ).rejects.toMatchObject({ code: "MIDJOURNEY_PROMPT_TOO_LONG", status: 400 });
    expect(accessDatabase).not.toHaveBeenCalled();
  });

  it("keeps Raw-only input errors as a 400 before task creation", async () => {
    await expect(
      submitGenerationTask({
        type: "image_generate",
        source: "ui",
        userId: "user-1",
        projectId: null,
        aiService,
        request: {
          model: "midjourney-v8.2",
          prompt: "--raw",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 4,
        },
      }),
    ).rejects.toMatchObject({
      code: "GENERATION_INPUT_STAGING_FAILED",
      status: 400,
      message: "Midjourney prompt must include a description besides Raw parameters",
    });
    expect(accessDatabase).not.toHaveBeenCalled();
  });

  it("rechecks a newly eligible stored retry before quoting or reserving", async () => {
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: {
          type: "image_generate",
          providerModel: "midjourney-v8.2",
          requestPayload: {
            operation: "generate",
            payload: {
              model: "midjourney-v8.2",
              prompt: "x".repeat(1007),
              aspectRatio: "1:1",
              imageSize: "1K",
              numberOfImages: 4,
            },
          },
        },
        aiService,
      }),
    ).rejects.toMatchObject({ code: "MIDJOURNEY_PROMPT_TOO_LONG", status: 400 });
    expect(accessDatabase).not.toHaveBeenCalled();
  });
});

const request: GenerateVideo = {
  projectId: "00000000-0000-4000-8000-000000000001",
  prompt: "Animate the product",
  model: "veo-3.1-fast-generate-preview",
  duration: 4,
  aspectRatio: "16:9",
};
const aiService = { canExecuteModel: vi.fn(() => true), canExecuteProvider: vi.fn(() => true) };

it("rejects retired models during agent, flow and retry preflight before billing", async () => {
  const image = {
    model: "gpt-image-1.5" as const,
    prompt: "A tea cup",
    aspectRatio: "1:1" as const,
    imageSize: "1K" as const,
    numberOfImages: 1,
    quality: "low" as const,
  };
  const video = { ...request, model: "seedance-v1.5-pro" as const };
  const error = { code: "MODEL_RETIRED", status: 400 };
  expect(describeFlowModels("video").map((model) => model.id)).not.toContain(video.model);
  expect(describeFlowModels("image").map((model) => model.id)).not.toContain(image.model);
  expect(buildVideoDescription()).not.toContain(video.model);
  expect(buildImageDescription()).not.toContain(image.model);
  for (const submit of [
    () => resolveAgentImageModel(image.model),
    () => resolveAgentVideoModel(video.model),
    () => prepareFlowVideoGeneration(video),
    () => assertImageGenerationParameters(image),
  ])
    expect(submit).toThrowError(expect.objectContaining(error));
  for (const task of [
    { type: "video_generate" as const, providerModel: video.model, requestPayload: video },
    {
      type: "image_generate" as const,
      providerModel: image.model,
      requestPayload: { operation: "generate", payload: image },
    },
  ])
    await expect(prepareStoredGenerationTaskSubmission({ task, aiService })).rejects.toMatchObject(
      error,
    );
  expect(accessDatabase).not.toHaveBeenCalled();
});

describe("Seedream Pro ordinary image contract", () => {
  const references = Array.from({ length: 11 }, (_, index) => `https://example.com/${index}.png`);
  const imageRequest = {
    model: "seedream-5-pro" as const,
    prompt: "A product photo",
    aspectRatio: "3:4" as const,
    imageSize: "1K" as const,
    numberOfImages: 1,
    referenceImages: references.slice(0, 10),
  };

  it.each(["1K", "2K"] as const)("keeps ten ordered references and %s unchanged", (imageSize) => {
    const input = { ...imageRequest, imageSize };
    const snapshot = structuredClone(input);
    expect(() => assertImageGenerationParameters(input)).not.toThrow();
    expect(input).toEqual(snapshot);
  });

  it.each(["ui", "agent"] as const)(
    "rejects invalid fresh %s requests before task or billing database access",
    async (source) => {
      for (const [patch, field] of [
        [{ referenceImages: references }, "referenceImages"],
        [{ numberOfImages: 2 }, "numberOfImages"],
      ] as const) {
        await expect(
          submitGenerationTask({
            type: "image_generate",
            source,
            userId: "user-1",
            projectId: null,
            aiService,
            request: { ...imageRequest, ...patch },
          }),
        ).rejects.toMatchObject({
          status: 400,
          code: "INVALID_IMAGE_PARAMETERS",
          details: { field },
        });
      }
      expect(accessDatabase).not.toHaveBeenCalled();
      expect(aiService.canExecuteProvider).not.toHaveBeenCalled();
    },
  );

  it("rejects invalid fresh keyed input after one replay lookup, before billing or provider access", async () => {
    const where = vi.fn(async () => []);
    accessDatabase.mockReturnValueOnce({ from: vi.fn(() => ({ where })) });
    await expect(
      submitGenerationTask(
        {
          type: "image_generate",
          source: "ui",
          userId: "user-1",
          projectId: null,
          aiService,
          request: { ...imageRequest, referenceImages: references },
        },
        { idempotencyKey: crypto.randomUUID() },
      ),
    ).rejects.toMatchObject({
      status: 400,
      code: "INVALID_IMAGE_PARAMETERS",
      details: { field: "referenceImages", count: 11, limit: 10 },
    });
    expect(accessDatabase).toHaveBeenCalledTimes(1);
    expect(where).toHaveBeenCalledTimes(1);
    expect(aiService.canExecuteProvider).not.toHaveBeenCalled();
  });

  it("rejects fresh HTTP input without truncating references before shared validation", async () => {
    const routeAIService = new MockAIService();
    const app = new Hono();
    app.use("*", async (c, next) => {
      c.set("aiService", routeAIService);
      await next();
    });
    app.route("/generate", generateRoute);
    const response = await app.request("/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...imageRequest,
        projectId: crypto.randomUUID(),
        referenceImages: references,
      }),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: {
        code: "INVALID_IMAGE_PARAMETERS",
        details: { field: "referenceImages", count: 11, limit: 10 },
      },
    });
    expect(accessDatabase).not.toHaveBeenCalled();
    expect(routeAIService.getGenerateCalls()).toEqual([]);
  });

  it.each(["seedream-5-pro", "seedream-4.5"] as const)(
    "replays an existing failed %s task through HTTP even when its input exceeds the corrected contract",
    async (model) => {
      const idempotencyKey = crypto.randomUUID();
      const originalRequest = {
        ...imageRequest,
        model,
        imageSize: model === "seedream-4.5" ? "2K" : "1K",
        projectId: crypto.randomUUID(),
        referenceImages: references,
        numberOfImages: 2,
      };
      const existing = {
        id: crypto.randomUUID(),
        projectId: originalRequest.projectId,
        userId: "user-1",
        source: "ui",
        type: "image_generate",
        status: "failed",
        priority: 0,
        requestPayload: { operation: "generate", payload: originalRequest },
        provider: model === "seedream-4.5" ? "fal" : "apimart",
        providerModel: model,
        providerTaskId: null,
        providerRequestId: null,
        reservedMicroUsd: 6,
        reservationStatus: "refunded",
        errorCode: "provider_rejected",
        errorMessage: "provider rejected the submission",
        attemptCount: 1,
        executionEngine: "cloudflare_workflow",
        executionPhase: null,
        stateVersion: 2,
        cancellationRequestedAt: null,
        results: null,
        startedAt: null,
        finishedAt: null,
        heartbeatAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        idempotencyKey,
      };
      accessDatabase.mockReturnValueOnce({ from: () => ({ where: async () => [existing] }) });
      const routeAIService = new MockAIService();
      const canExecuteModel = vi.spyOn(routeAIService, "canExecuteModel");
      const app = new Hono();
      app.use("*", async (c, next) => {
        c.set("aiService", routeAIService);
        await next();
      });
      app.route("/generate", generateRoute);
      const response = await app.request("/generate", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
        body: JSON.stringify(originalRequest),
      });
      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({
        success: true,
        data: {
          task: { id: existing.id, status: "failed", requestPayload: existing.requestPayload },
        },
      });
      expect(accessDatabase).toHaveBeenCalledTimes(1);
      expect(canExecuteModel).not.toHaveBeenCalled();
      expect(routeAIService.getGenerateCalls()).toEqual([]);
    },
  );

  it("counts appended Moodboard and Brand Kit references without dropping them", () => {
    const compiled = compileGenerationContext({
      prompt: imageRequest.prompt,
      referenceImages: references.slice(0, 9),
      brandContext: {
        brandName: "Luma",
        positioning: "Editorial",
        keywords: [],
        styleSummary: "",
        colors: [],
        typography: { personality: "" },
        graphicLanguage: { shapes: [], iconStyle: "", textureNotes: "", illustrationStyle: "" },
        layoutSystem: { preferredFormats: [], composition: "", density: "", logoPlacement: "" },
        voice: { tone: [], commonWords: [], forbiddenWords: [], headlineStyle: "", ctaStyle: "" },
        references: [
          {
            id: "brand",
            type: "product",
            url: references[9],
            note: "",
            useAsGenerationReference: true,
          },
        ],
        mustUse: [],
        avoid: [],
        priorityRules: [],
        agentSummary: {
          promptPrefix: "",
          referenceStrategy: "",
          negativePrompt: "",
          missingInfoPolicy: "",
          updatedAt: "2026-10-07T00:00:00.000Z",
        },
      } satisfies BrandContext,
      moodboardContext: {
        id: "00000000-0000-0000-0000-000000000030",
        name: "Editorial",
        styleSummary: "Soft glass",
        referenceImages: [references[10]],
      },
      referenceLimit: 14,
    });
    expect(compiled.referenceImages).toEqual(references);
    expect(() => assertImageGenerationParameters({ ...imageRequest, ...compiled })).toThrowError(
      expect.objectContaining({
        status: 400,
        code: "INVALID_IMAGE_PARAMETERS",
        details: { model: "seedream-5-pro", field: "referenceImages", count: 11, limit: 10 },
      }),
    );
    expect(compiled.referenceImages).toEqual(references);
  });

  it.each([
    [{ image_urls: references }, "referenceImages"],
    [{ n: 2 }, "numberOfImages"],
  ] as const)(
    "rejects stale compiled provider inputs before retry quoting or reservation (%j)",
    async (patch, field) => {
      await expect(
        prepareStoredGenerationTaskSubmission({
          task: {
            type: "image_generate",
            providerModel: "seedream-5-pro",
            requestPayload: {
              operation: "generate",
              payload: imageRequest,
              executionSpec: {
                version: 1,
                adapterKind: "apimart-image",
                endpoint: "v1/images/generations",
                input: { model: "doubao-seedream-5-0-pro", n: 1, ...patch },
              },
            },
          },
          aiService,
        }),
      ).rejects.toMatchObject({
        status: 400,
        code: "INVALID_IMAGE_PARAMETERS",
        details: { field },
      });
      expect(accessDatabase).not.toHaveBeenCalled();
      expect(aiService.canExecuteProvider).not.toHaveBeenCalled();
    },
  );

  it("keeps Seedream layer decomposition outside the ordinary image guard", async () => {
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: {
          type: "image_generate",
          providerModel: "seedream-5-pro",
          requestPayload: {
            operation: "decompose",
            payload: { model: "seedream-5-pro", imageUrl: references[0], mode: "fast" },
          },
        },
        aiService,
      }),
    ).resolves.toMatchObject({ provider: "apimart" });
  });
});

describe("video generation model contract", () => {
  it.each([
    [{ duration: 5 }, "duration"],
    [{ duration: 0 }, "duration"],
    [{ duration: 4.5 }, "duration"],
    [{ aspectRatio: "1:1" }, "aspectRatio"],
    [{ model: "seedance-2.0-fast", resolution: "1080p" }, "resolution"],
    [
      { referenceImages: ["https://example.com/1.png", "https://example.com/2.png"] },
      "referenceImages",
    ],
    [{ model: "kling-v3-pro", videoInputMode: "start-end" }, "videoInputMode"],
    [{ model: "seedance-2.0-fast", videoInputMode: "start-end" }, "startImage"],
    [
      {
        model: "seedance-2.0-fast",
        startImage: "https://example.com/1.png",
        endImage: "https://example.com/2.png",
        referenceImages: ["https://example.com/3.png"],
      },
      "referenceImages",
    ],
    [
      {
        startImage: "https://example.com/1.png",
        referenceImages: ["https://example.com/2.png"],
      },
      "referenceImages",
    ],
  ] as const)("rejects incompatible parameters %j", (patch, field) => {
    expect(() =>
      assertVideoGenerationParameters({ ...request, ...patch } as GenerateVideo),
    ).toThrow(
      expect.objectContaining({
        status: 400,
        code: "INVALID_VIDEO_PARAMETERS",
        details: expect.objectContaining({ field }),
      }),
    );
  });

  it("rejects MiniMax frame and reference mixes and Grok start/end frames", () => {
    expect(() =>
      assertVideoGenerationParameters({
        ...request,
        model: "minimax-h3",
        duration: 5,
        startImage: "https://example.com/start.png",
        referenceImages: ["https://example.com/ref.png"],
      }),
    ).toThrow(
      expect.objectContaining({ details: expect.objectContaining({ field: "referenceImages" }) }),
    );
    expect(() =>
      assertVideoGenerationParameters({
        ...request,
        model: "grok-imagine-video-1.5",
        duration: 8,
        videoInputMode: "start-end",
        startImage: "https://example.com/start.png",
        endImage: "https://example.com/end.png",
      }),
    ).toThrow(
      expect.objectContaining({ details: expect.objectContaining({ field: "videoInputMode" }) }),
    );
  });

  it("enforces per-model duration ranges before discrete membership", () => {
    const base = {
      projectId: request.projectId,
      prompt: "Animate the product",
      aspectRatio: "16:9" as const,
    };
    expect(
      generateVideoSchema.safeParse({ ...base, model: "grok-imagine-video-1.5", duration: 1 })
        .success,
    ).toBe(true);
    expect(
      generateVideoSchema.safeParse({ ...base, model: "minimax-h3", duration: 3 }).success,
    ).toBe(false);
    expect(
      generateVideoSchema.safeParse({ ...base, model: "minimax-h3", duration: 4 }).success,
    ).toBe(true);
    expect(
      generateVideoSchema.safeParse({ ...base, model: "seedance-2.5", duration: 30 }).success,
    ).toBe(true);
    expect(
      generateVideoSchema.safeParse({ ...base, model: "seedance-2-5-flash", duration: 4 }).success,
    ).toBe(true);
    expect(
      generateVideoSchema.safeParse({ ...base, model: "seedance-2-5-flash", duration: 30 }).success,
    ).toBe(true);
    expect(
      generateVideoSchema.safeParse({ ...base, model: "seedance-2-5-flash", duration: 3 }).success,
    ).toBe(false);
    expect(
      generateVideoSchema.safeParse({ ...base, model: "seedance-2-5-flash", duration: -1 }).success,
    ).toBe(false);
    expect(
      generateVideoSchema.safeParse({ ...base, model: "kling-v3-pro", duration: 16 }).success,
    ).toBe(false);
    expect(
      generateVideoSchema.safeParse({ ...base, model: "kling-v3-pro", duration: 1 }).success,
    ).toBe(false);
    expect(
      generateVideoSchema.safeParse({
        ...base,
        model: "veo-3.1-fast-generate-preview",
        duration: 3,
      }).success,
    ).toBe(false);
  });

  it("keeps Seedance 2.5 Flash on 480p/720p text-to-video", () => {
    const flash = {
      ...request,
      model: "seedance-2-5-flash" as const,
      duration: 5,
      resolution: "720p" as const,
    };
    expect(() => assertVideoGenerationParameters(flash)).not.toThrow();
    expect(() => assertVideoGenerationParameters({ ...flash, resolution: "480p" })).not.toThrow();
    expect(() => assertVideoGenerationParameters({ ...flash, resolution: "1080p" })).toThrow(
      expect.objectContaining({ details: expect.objectContaining({ field: "resolution" }) }),
    );
    expect(() =>
      assertVideoGenerationParameters({
        ...flash,
        referenceImages: ["https://example.com/photo.jpg"],
      }),
    ).toThrow(
      expect.objectContaining({ details: expect.objectContaining({ field: "referenceImages" }) }),
    );
  });

  it("accepts MAGI-2 modes and rejects edit, 21:9 image-to-video, and reference caps", () => {
    const base = {
      ...request,
      model: "magi-2" as const,
      duration: 5,
      resolution: "1080p" as const,
    };
    expect(() => assertVideoGenerationParameters(base)).not.toThrow();
    expect(() =>
      assertVideoGenerationParameters({
        ...base,
        aspectRatio: "21:9",
        videoInputMode: "first-frame",
        startImage: "https://img.example/start.png",
      }),
    ).toThrow(
      expect.objectContaining({ details: expect.objectContaining({ field: "aspectRatio" }) }),
    );
    expect(() =>
      assertVideoGenerationParameters({
        ...base,
        videoInputMode: "reference",
        referenceImages: Array.from({ length: 11 }, () => "https://img.example/a.png"),
      }),
    ).toThrow(
      expect.objectContaining({ details: expect.objectContaining({ field: "referenceImages" }) }),
    );
    expect(() =>
      assertVideoGenerationParameters({
        ...base,
        videoInputMode: "reference",
        referenceVideos: ["https://img.example/a.mp4"],
        referenceVideoSeconds: [40],
      }),
    ).toThrow(
      expect.objectContaining({
        details: expect.objectContaining({ field: "referenceVideoSeconds" }),
      }),
    );
    expect(() =>
      assertVideoGenerationParameters({
        ...request,
        referenceVideos: ["https://img.example/a.mp4"],
      }),
    ).toThrow(
      expect.objectContaining({ details: expect.objectContaining({ field: "referenceVideos" }) }),
    );
  });

  it("accepts every registered duration unchanged and advertises the same contract", () => {
    const description = buildVideoDescription();
    for (const model of VIDEO_MODEL_LIST) {
      expect(description).toContain(
        `${model.id}: durations ${model.supportedDurations.join("/")} seconds`,
      );
      for (const duration of model.supportedDurations) {
        const input = { ...request, model: model.id, duration };
        const snapshot = structuredClone(input);
        expect(() => assertVideoGenerationParameters(input)).not.toThrow();
        expect(input).toEqual(snapshot);
      }
    }
  });

  it.each(["agent", "ui", "marketing_tool"] as const)(
    "rejects %s submissions before task creation, billing or dispatch",
    async (source) => {
      await expect(
        submitGenerationTask({
          type: "video_generate",
          source,
          userId: "user-1",
          projectId: request.projectId,
          aiService,
          request: { ...request, duration: 5 },
        }),
      ).rejects.toMatchObject({
        code: "INVALID_VIDEO_PARAMETERS",
        details: { field: "duration", supported: [4, 6, 8] },
      });
      expect(accessDatabase).not.toHaveBeenCalled();
      expect(aiService.canExecuteProvider).not.toHaveBeenCalled();
    },
  );

  it("rejects invalid stored video retries before quoting or reserving again", async () => {
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: {
          type: "video_generate",
          providerModel: request.model,
          requestPayload: { ...request, duration: 5 },
        },
        aiService,
      }),
    ).rejects.toMatchObject({ code: "INVALID_VIDEO_PARAMETERS", details: { field: "duration" } });
    expect(accessDatabase).not.toHaveBeenCalled();
    expect(aiService.canExecuteProvider).not.toHaveBeenCalled();
  });
});

it("limits Seedream to ten images on FAL and retains the APIMart 5 Lite limit", () => {
  const input = {
    model: "seedream-5-lite" as const,
    imageSize: "2K" as const,
    numberOfImages: 1,
    referenceImages: Array.from({ length: 11 }, (_, i) => `https://example.com/${i}.jpg`),
  };
  expect(() => assertImageGenerationParameters(input, null, "fal")).toThrow(/10 reference/);
  expect(() => assertImageGenerationParameters(input, null, "apimart")).not.toThrow();
  expect(() => assertImageGenerationParameters({ ...input, model: "seedream-4.5" })).toThrow(
    /10 reference/,
  );
});

describe("Seedance 2.5 family request validation", () => {
  const base = {
    projectId: "00000000-0000-4000-8000-000000000001",
    prompt: "Animate the product launch",
    duration: 5,
    aspectRatio: "16:9" as const,
    resolution: "480p" as const,
  };

  it.each(SEEDANCE_2_5_MODEL_IDS)(
    "accepts every supported duration, resolution, and aspect ratio for %s",
    (modelId) => {
      const spec = SEEDANCE_2_5_MODELS[modelId];
      for (const duration of spec.capabilities.supportedDurations) {
        for (const resolution of spec.capabilities.supportedResolutions) {
          const request = { ...base, model: modelId, duration, resolution };
          expect(generateVideoSchema.safeParse(request).success).toBe(true);
          expect(() => assertVideoGenerationParameters(request)).not.toThrow();
        }
      }
      for (const aspectRatio of spec.capabilities.supportedAspectRatios) {
        const request = { ...base, model: modelId, aspectRatio };
        expect(generateVideoSchema.safeParse(request).success).toBe(true);
        expect(() => assertVideoGenerationParameters(request)).not.toThrow();
      }
    },
  );

  it.each(SEEDANCE_2_5_MODEL_IDS)(
    "rejects invalid durations, resolutions, ratios, audio, and media for %s",
    (modelId) => {
      for (const duration of [3, 31, 0, -1, 4.5]) {
        const request = { ...base, model: modelId, duration };
        expect(generateVideoSchema.safeParse(request).success).toBe(false);
        expect(() => assertVideoGenerationParameters(request)).toThrow(
          expect.objectContaining({ details: expect.objectContaining({ field: "duration" }) }),
        );
      }
      const invalidResolution = modelId === "seedance-2.5" ? "768p" : "1080p";
      expect(() =>
        assertVideoGenerationParameters({
          ...base,
          model: modelId,
          resolution: invalidResolution,
        }),
      ).toThrow(
        expect.objectContaining({ details: expect.objectContaining({ field: "resolution" }) }),
      );
      if (modelId === "seedance-2.5") {
        expect(() =>
          assertVideoGenerationParameters({ ...base, model: modelId, aspectRatio: "auto" }),
        ).toThrow(
          expect.objectContaining({ details: expect.objectContaining({ field: "aspectRatio" }) }),
        );
      }
      for (const generateAudio of [true, false]) {
        expect(() =>
          assertVideoGenerationParameters({ ...base, model: modelId, generateAudio }),
        ).not.toThrow();
      }
      expect(() =>
        assertVideoGenerationParameters({ ...base, model: modelId, audio: false }),
      ).not.toThrow();
      expect(() =>
        assertVideoGenerationParameters({
          ...base,
          model: modelId,
          referenceImages: ["https://img.example/ref.png"],
        }),
      ).toThrow(
        expect.objectContaining({ details: expect.objectContaining({ field: "referenceImages" }) }),
      );
      expect(() =>
        assertVideoGenerationParameters({
          ...base,
          model: modelId,
          referenceVideos: ["https://img.example/clip.mp4"],
        }),
      ).toThrow(
        expect.objectContaining({ details: expect.objectContaining({ field: "referenceVideos" }) }),
      );
      expect(() =>
        assertVideoGenerationParameters({
          ...base,
          model: modelId,
          startImage: "https://img.example/start.png",
        }),
      ).toThrow(
        expect.objectContaining({ details: expect.objectContaining({ field: "videoInputMode" }) }),
      );
    },
  );
});

describe("catalog video model runtime contract", () => {
  const baseCatalogRequest = {
    projectId: request.projectId,
    prompt: "Animate the product launch",
    model: catalogId,
    duration: 8,
    aspectRatio: "16:9" as const,
  };

  it("loads the tariff catalog before route Zod validation", async () => {
    const reader = vi
      .fn()
      .mockResolvedValue({ status: "ok", text: JSON.stringify(catalogSnapshot), etag: '"c1"' });
    setPricingTariffsReaderForTests(reader);
    const app = new Hono();
    app.route("/video", videoRoute);

    const res = await app.request("/video", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...baseCatalogRequest, duration: 6 }),
    });

    expect(res.status).toBe(400);
    expect(reader).toHaveBeenCalledTimes(1);
    await refreshPricingTariffsIfStale();
    expect(
      generateVideoSchema.safeParse({
        projectId: request.projectId,
        prompt: "Use the catalog default duration",
        model: catalogId,
        aspectRatio: "auto",
      }),
    ).toMatchObject({ success: true, data: { duration: 8, aspectRatio: "auto" } });
  });

  it("accepts validated text-to-video requests and rejects invalid parameters", () => {
    setActivePricingTariffs(catalogSnapshot);
    expect(() => assertVideoGenerationParameters(baseCatalogRequest)).not.toThrow();
    expect(() =>
      assertVideoGenerationParameters({ ...baseCatalogRequest, resolution: "480p" }),
    ).not.toThrow();
    expect(() =>
      assertVideoGenerationParameters({ ...baseCatalogRequest, resolution: "1080p" }),
    ).not.toThrow();
    expect(() =>
      assertVideoGenerationParameters({
        ...baseCatalogRequest,
        aspectRatio: "auto",
        audio: false,
      }),
    ).not.toThrow();

    for (const [patch, field] of [
      [{ duration: 6 }, "duration"],
      [{ resolution: "768p" }, "resolution"],
      [{ aspectRatio: "1:1" }, "aspectRatio"],
      [{ referenceImages: ["https://example.com/ref.png"] }, "referenceImages"],
      [{ referenceVideos: ["https://example.com/clip.mp4"] }, "referenceVideos"],
      [{ startImage: "https://example.com/start.png" }, "videoInputMode"],
    ] as const) {
      expect(() =>
        assertVideoGenerationParameters({ ...baseCatalogRequest, ...patch } as GenerateVideo),
      ).toThrow(
        expect.objectContaining({
          status: 400,
          code: "INVALID_VIDEO_PARAMETERS",
          details: expect.objectContaining({ field }),
        }),
      );
    }
  });

  it("rebuilds fresh catalog compilation from params instead of an embedded request spec", () => {
    setActivePricingTariffs(catalogSnapshot);
    const forgedRequest = {
      ...baseCatalogRequest,
      executionSpec: {
        version: 1,
        adapterKind: "apimart-video",
        endpoint: "v1/videos/generations",
        input: {
          model: "seedance-3.0",
          prompt: baseCatalogRequest.prompt,
          duration: 8,
          size: "16:9",
          resolution: "720p",
          generate_audio: false,
        },
      },
    };
    expect(
      compileGenerationExecutionSpec(
        { type: "video_generate", request: forgedRequest } as never,
        "apimart",
      ),
    ).toMatchObject({ input: { generate_audio: true } });
    expect(() =>
      assertProviderRequest(
        { type: "video_generate", request: forgedRequest } as never,
        "apimart",
        {
          tariffs: catalogSnapshot,
        },
      ),
    ).not.toThrow();
  });

  it("rejects paused, delisted, and malformed template models explicitly", () => {
    setActivePricingTariffs({ ...catalogSnapshot, pausedModels: ["apimart/seedance-3.0"] });
    expect(() => assertVideoGenerationParameters(baseCatalogRequest)).toThrow(
      expect.objectContaining({ status: 503, code: "MODEL_PROVIDER_UNAVAILABLE" }),
    );
    setActivePricingTariffs({ ...catalogSnapshot, pausedModels: [catalogId] });
    expect(() => assertVideoGenerationParameters(baseCatalogRequest)).toThrow(
      expect.objectContaining({ status: 503, code: "MODEL_PROVIDER_UNAVAILABLE" }),
    );
    setActivePricingTariffs({ ...catalogSnapshot, pausedModels: [`apimart/${catalogId}`] });
    expect(() => assertVideoGenerationParameters(baseCatalogRequest)).toThrow(
      expect.objectContaining({ status: 503, code: "MODEL_PROVIDER_UNAVAILABLE" }),
    );
    setActivePricingTariffs(delistedSnapshot);
    expect(() => assertVideoGenerationParameters(baseCatalogRequest)).toThrow(
      expect.objectContaining({
        status: 400,
        code: "INVALID_VIDEO_PARAMETERS",
        details: expect.objectContaining({ field: "model" }),
      }),
    );
    setActivePricingTariffs({
      ...catalogSnapshot,
      videoModels: [{ ...catalogModel, adapter: "other-adapter" as never }],
    });
    expect(() => assertVideoGenerationParameters(baseCatalogRequest)).toThrow(
      expect.objectContaining({
        status: 400,
        code: "INVALID_VIDEO_PARAMETERS",
        details: expect.objectContaining({ field: "model" }),
      }),
    );
  });

  it("cold-loads before fresh submission validation and retry quoting", async () => {
    resetPricingTariffsLoaderForTests();
    const reader = vi
      .fn()
      .mockResolvedValue({ status: "ok", text: JSON.stringify(catalogSnapshot), etag: '"c2"' });
    setPricingTariffsReaderForTests(reader);
    const availability = {
      canExecuteModel: vi.fn(() => true),
      canExecuteProvider: vi.fn(() => true),
    };

    await expect(
      submitGenerationTask({
        type: "video_generate",
        source: "ui",
        userId: "user-1",
        projectId: request.projectId,
        aiService: availability,
        request: {
          ...baseCatalogRequest,
          referenceImages: ["https://example.com/ref.png"],
        },
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: "INVALID_VIDEO_PARAMETERS",
      details: { field: "referenceImages" },
    });
    expect(reader).toHaveBeenCalledTimes(1);
    expect(availability.canExecuteModel).not.toHaveBeenCalled();
    expect(accessDatabase).not.toHaveBeenCalled();

    const requestPayload = {
      projectId: request.projectId,
      prompt: "Retry this catalog job",
      model: catalogId,
      duration: 8,
      aspectRatio: "16:9" as const,
      resolution: "720p" as const,
    };
    const executionSpec = compileGenerationExecutionSpec(
      { type: "video_generate", request: requestPayload },
      "apimart",
      { tariffs: catalogSnapshot },
    );
    if (!executionSpec) throw new Error("Expected compiled spec");
    const pinnedPayload = attachGenerationExecutionSpec(requestPayload, executionSpec);
    const snapshot = structuredClone(pinnedPayload);

    await expect(
      prepareStoredGenerationTaskSubmission({
        task: { type: "video_generate", providerModel: catalogId, requestPayload },
        aiService: availability,
      }),
    ).rejects.toMatchObject({ status: 409, code: "GENERATION_RETRY_INPUT_CHANGED" });
    expect(availability.canExecuteModel).not.toHaveBeenCalled();

    const prepared = await prepareStoredGenerationTaskSubmission({
      task: { type: "video_generate", providerModel: catalogId, requestPayload: pinnedPayload },
      aiService: availability,
    });
    expect(prepared).toMatchObject({
      provider: "apimart",
      microUsdToReserve: quoteVideoMicroUsd({
        modelId: catalogId,
        duration: 8,
        resolution: "720p",
      }).microUsd,
    });
    expect(pinnedPayload).toEqual(snapshot);

    setActivePricingTariffs(delistedSnapshot);
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: { type: "video_generate", providerModel: catalogId, requestPayload: pinnedPayload },
        aiService: availability,
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: "INVALID_VIDEO_PARAMETERS",
      details: { field: "model" },
    });
    setActivePricingTariffs({ ...catalogSnapshot, pausedModels: ["apimart/seedance-3.0"] });
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: { type: "video_generate", providerModel: catalogId, requestPayload: pinnedPayload },
        aiService: availability,
      }),
    ).rejects.toMatchObject({ status: 503, code: "MODEL_PROVIDER_UNAVAILABLE" });
  });

  it("rejects a retry whose stored default resolution differs from the current catalog quote", async () => {
    const oldModel = {
      ...catalogModel,
      defaultResolution: "1080p" as const,
      rates: { "480p": 100_000, "720p": 200_000, "1080p": 400_000 },
    };
    const currentModel = { ...oldModel, defaultResolution: "480p" as const };
    const oldSnapshot = {
      ...catalogSnapshot,
      revision: "000006-20261219T130000Z-old-default",
      videoModels: [oldModel],
    };
    const currentSnapshot = {
      ...catalogSnapshot,
      revision: "000007-20261219T130000Z-new-default",
      videoModels: [currentModel],
    };
    const retryRequest = {
      projectId: request.projectId,
      prompt: "Animate the product launch",
      model: oldModel.id,
      duration: 8,
      aspectRatio: "16:9" as const,
    };
    const oldSpec = compileGenerationExecutionSpec(
      { type: "video_generate", request: retryRequest },
      "apimart",
      { tariffs: oldSnapshot },
    );
    expect(oldSpec?.input).toMatchObject({ resolution: "1080p" });
    setActivePricingTariffs(currentSnapshot);
    const aiService = { canExecuteModel: vi.fn(() => true) };
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: {
          type: "video_generate",
          providerModel: oldModel.id,
          requestPayload: attachGenerationExecutionSpec(retryRequest, oldSpec),
        },
        aiService,
      }),
    ).rejects.toMatchObject({ status: 409, code: "GENERATION_RETRY_INPUT_CHANGED" });
    expect(aiService.canExecuteModel).not.toHaveBeenCalled();
  });

  it("retries an explicit catalog resolution by re-pinning and recompiling the same price request", async () => {
    const oldModel = {
      ...catalogModel,
      defaultResolution: "1080p" as const,
      rates: { "480p": 100_000, "720p": 200_000, "1080p": 400_000 },
    };
    const currentModel = { ...oldModel, defaultResolution: "480p" as const };
    const oldSnapshot = {
      ...catalogSnapshot,
      revision: "000008-20261219T130000Z-old-explicit",
      videoModels: [oldModel],
    };
    const currentSnapshot = {
      ...catalogSnapshot,
      revision: "000009-20261219T130000Z-new-explicit",
      videoModels: [currentModel],
    };
    const retryRequest = {
      projectId: request.projectId,
      prompt: "Animate the product launch",
      model: oldModel.id,
      duration: 8,
      aspectRatio: "16:9" as const,
      resolution: "1080p" as const,
    };
    const oldSpec = compileGenerationExecutionSpec(
      { type: "video_generate", request: retryRequest },
      "apimart",
      { tariffs: oldSnapshot },
    );
    setActivePricingTariffs(currentSnapshot);
    const prepared = await prepareStoredGenerationTaskSubmission({
      task: {
        type: "video_generate",
        providerModel: oldModel.id,
        requestPayload: attachGenerationExecutionSpec(retryRequest, oldSpec),
      },
      aiService: { canExecuteModel: () => true },
    });
    expect(prepared).toMatchObject({
      provider: "apimart",
      microUsdToReserve: quoteVideoMicroUsd(
        { modelId: currentModel.id, duration: 8, resolution: "1080p" },
        { tariffs: currentSnapshot },
      ).microUsd,
    });
    expect(prepared).not.toHaveProperty("requestPayload");
  });

  it.each([
    [
      "provider adapter",
      { adapterKind: "fal-video" as const, endpoint: "meta/muse-video-2/text-to-video" },
    ],
    ["endpoint", { endpoint: "v1/images/generations" }],
    ["upstream model", { input: { model: "seedance-3.1" } }],
    ["params", { input: { duration: 5 } }],
    ["media", { input: { image_urls: ["https://example.com/ref.png"] } }],
  ] as const)("rejects a stored catalog retry spec with a mismatched %s", async (_label, patch) => {
    const retryRequest = {
      projectId: request.projectId,
      prompt: "Animate the product launch",
      model: catalogId,
      duration: 8,
      aspectRatio: "16:9" as const,
      resolution: "720p" as const,
    };
    const oldSpec = compileGenerationExecutionSpec(
      { type: "video_generate", request: retryRequest },
      "apimart",
      { tariffs: catalogSnapshot },
    );
    if (!oldSpec) throw new Error("Expected compiled spec");
    const badSpec = {
      ...oldSpec,
      ...("adapterKind" in patch ? { adapterKind: patch.adapterKind } : {}),
      ...("endpoint" in patch ? { endpoint: patch.endpoint } : {}),
      ...("input" in patch ? { input: { ...oldSpec.input, ...patch.input } } : {}),
    };
    setActivePricingTariffs(catalogSnapshot);
    const aiService = { canExecuteModel: vi.fn(() => true) };
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: {
          type: "video_generate",
          providerModel: catalogId,
          requestPayload: attachGenerationExecutionSpec(retryRequest, badSpec),
        },
        aiService,
      }),
    ).rejects.toMatchObject({ status: 409, code: "GENERATION_RETRY_INPUT_CHANGED" });
    expect(aiService.canExecuteModel).not.toHaveBeenCalled();
  });

  it("rejects malformed stored catalog specs before quoting", async () => {
    setActivePricingTariffs(catalogSnapshot);
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: {
          type: "video_generate",
          providerModel: catalogId,
          requestPayload: {
            projectId: request.projectId,
            prompt: "Animate the product launch",
            model: catalogId,
            duration: 8,
            aspectRatio: "16:9",
            resolution: "720p",
            executionSpec: { version: 1, adapterKind: "unknown", endpoint: "x" },
          },
        },
        aiService: { canExecuteModel: () => true },
      }),
    ).rejects.toMatchObject({ status: 409, code: "GENERATION_RETRY_INPUT_CHANGED" });
  });

  it("rejects a legacy flat catalog retry whose old spec flips omitted audio", async () => {
    const retryRequest = {
      projectId: request.projectId,
      prompt: "Animate the product launch",
      model: catalogId,
      duration: 8,
      aspectRatio: "16:9" as const,
      resolution: "720p" as const,
    };
    const oldSpec = compileGenerationExecutionSpec(
      { type: "video_generate", request: retryRequest },
      "apimart",
      { tariffs: catalogSnapshot },
    );
    if (!oldSpec) throw new Error("Expected compiled spec");
    setActivePricingTariffs(catalogSnapshot);
    const aiService = { canExecuteModel: vi.fn(() => true) };
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: {
          type: "video_generate",
          providerModel: catalogId,
          requestPayload: {
            ...retryRequest,
            executionSpec: { ...oldSpec, input: { ...oldSpec.input, generate_audio: false } },
          },
        },
        aiService,
      }),
    ).rejects.toMatchObject({ status: 409, code: "GENERATION_RETRY_INPUT_CHANGED" });
    expect(aiService.canExecuteModel).not.toHaveBeenCalled();
  });

  it("rejects missing catalog execution specs and mismatched identities before quoting", async () => {
    setActivePricingTariffs(catalogSnapshot);
    const retryRequest = {
      projectId: request.projectId,
      prompt: "Animate the product launch",
      model: catalogId,
      duration: 8,
      aspectRatio: "16:9" as const,
      resolution: "720p" as const,
    };
    const aiService = { canExecuteModel: vi.fn(() => true) };
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: { type: "video_generate", providerModel: catalogId, requestPayload: retryRequest },
        aiService,
      }),
    ).rejects.toMatchObject({ status: 409, code: "GENERATION_RETRY_INPUT_CHANGED" });
    expect(aiService.canExecuteModel).not.toHaveBeenCalled();

    const executionSpec = compileGenerationExecutionSpec(
      { type: "video_generate", request: retryRequest },
      "apimart",
      { tariffs: catalogSnapshot },
    );
    if (!executionSpec) throw new Error("Expected compiled spec");
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: {
          type: "video_generate",
          providerModel: "catalog-seedance-3.1",
          requestPayload: attachGenerationExecutionSpec(retryRequest, executionSpec),
        },
        aiService,
      }),
    ).rejects.toMatchObject({ status: 409, code: "GENERATION_RETRY_INPUT_CHANGED" });
    expect(aiService.canExecuteModel).not.toHaveBeenCalled();

    await expect(
      prepareStoredGenerationTaskSubmission({
        task: {
          type: "video_generate",
          providerModel: catalogId,
          requestPayload: {
            projectId: request.projectId,
            prompt: "Animate the product launch",
            model: "seedance-2.0",
            duration: 5,
            aspectRatio: "16:9",
            resolution: "720p",
          },
        },
        aiService,
      }),
    ).rejects.toMatchObject({ status: 409, code: "GENERATION_RETRY_INPUT_CHANGED" });
    expect(aiService.canExecuteModel).not.toHaveBeenCalled();
  });

  it("keeps paused built-in video prechecks out of self-host BYOK mode", () => {
    const builtin = {
      prompt: "A quiet harbor",
      model: "seedance-2.0",
      duration: 5,
      aspectRatio: "16:9",
      resolution: "720p",
    } as const;
    setActivePricingTariffs({ ...catalogSnapshot, pausedModels: ["apimart/seedance-2.0"] });
    try {
      vi.stubEnv("SELF_HOST_MODE", "true");
      expect(() => assertVideoGenerationParameters(builtin)).not.toThrow();
      vi.stubEnv("SELF_HOST_MODE", "false");
      expect(() => assertVideoGenerationParameters(builtin)).toThrow(
        expect.objectContaining({ status: 503, code: "MODEL_PROVIDER_UNAVAILABLE" }),
      );
    } finally {
      setActivePricingTariffs(null);
    }
  });

  it("defaults catalog aspect ratio to 16:9 when supported and otherwise the first entry", () => {
    const baseModel = { ...catalogModel, rates: { "720p": 200_000 } };
    setActivePricingTariffs({
      ...catalogSnapshot,
      videoModels: [{ ...baseModel, aspectRatios: ["9:16", "16:9", "auto"] }],
    });
    const withDefault = compileGenerationExecutionSpec(
      {
        type: "video_generate",
        request: {
          prompt: "Portrait default",
          model: catalogId,
          duration: 8,
          aspectRatio: "16:9",
        } as never,
      },
      "apimart",
    );
    expect(withDefault?.input.size).toBe("16:9");
    setActivePricingTariffs({
      ...catalogSnapshot,
      revision: "000010-20261219T130000Z-no-16-9",
      videoModels: [{ ...baseModel, aspectRatios: ["9:16", "1:1"] }],
    });
    const withoutDefault = compileGenerationExecutionSpec(
      {
        type: "video_generate",
        request: {
          prompt: "Portrait default",
          model: catalogId,
          duration: 8,
        } as never,
      },
      "apimart",
    );
    expect(withoutDefault?.input.size).toBe("9:16");
  });

  it("exposes catalog models in Agent descriptions and runtime selection", async () => {
    setActivePricingTariffs(catalogSnapshot);
    const description = buildVideoDescription();
    expect(description).toContain(catalogId);
    expect(description).toContain("Seedance 3.0");
    expect(description).toContain("durations 4/5/8 seconds");
    expect(description).toContain("text-to-video only");
    const tools = await buildAgentTools();
    expect(tools.find((tool) => tool.name === "generate_video")?.description).toContain(catalogId);

    expect(resolveAgentVideoModel(catalogId)).toBe(catalogId);
    expect(resolveAgentVideoModel(undefined, { videoModelIds: [catalogId] })).toBe(catalogId);
    expect(() => resolveAgentVideoModel("catalog-missing-model")).toThrow(
      expect.objectContaining({ status: 400, code: "INVALID_GENERATION_MODEL" }),
    );
    expect(() => resolveAgentVideoModel("seedance-2.0", { videoModelIds: [catalogId] })).toThrow(
      expect.objectContaining({ status: 400, code: "MODEL_SELECTION_CONFLICT" }),
    );

    setActivePricingTariffs(delistedSnapshot);
    expect(buildVideoDescription()).not.toContain(catalogId);
    expect(() => resolveAgentVideoModel(catalogId)).toThrow(
      expect.objectContaining({ status: 400, code: "INVALID_GENERATION_MODEL" }),
    );
    expect(() => resolveAgentVideoModel(undefined, { videoModelIds: [catalogId] })).toThrow(
      expect.objectContaining({ status: 400, code: "INVALID_GENERATION_MODEL" }),
    );
  });
});

it("validates PixVerse auto before task creation even when the request bypasses the public schema", () => {
  const input = { model: "pixverse-v7", prompt: "go", aspectRatio: "auto", duration: 5 } as const;
  expect(() => assertVideoGenerationParameters(input)).toThrow(/auto/);
  expect(() =>
    assertVideoGenerationParameters({
      ...input,
      videoInputMode: "reference",
      referenceImages: ["https://example.com/a.png"],
    }),
  ).not.toThrow();
});

it.each(["pixverse-v7", "seedance-2.6"] as const)(
  "keeps moodboard images out of %s first frames",
  (model) => {
    const referenceImages = ["https://example.com/frame.png"];
    const prepare = prepareFlowVideoGeneration({
      projectId: "00000000-0000-4000-8000-000000000001",
      model,
      prompt: "go",
      aspectRatio: "16:9",
      duration: 5,
      videoInputMode: "first-frame",
      referenceImages,
    });
    expect(
      prepare({
        id: "board",
        name: "Board",
        styleSummary: "soft",
        referenceImages: ["https://example.com/extra.png"],
      }).request.referenceImages,
    ).toEqual(referenceImages);
  },
);
