import {
  type BrandContext,
  type GenerateVideo,
  generateVideoSchema,
  SEEDANCE_2_5_MODEL_IDS,
  SEEDANCE_2_5_MODELS,
  VIDEO_MODEL_LIST,
} from "@repo/shared";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";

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

import { buildVideoDescription } from "../routes/agent/tool-registry-models";
import generateRoute from "../routes/ai-images/generate";
import { MockAIService } from "../test/mocks";
import { compileGenerationContext } from "./generation-context-compiler";
import { prepareStoredGenerationTaskSubmission } from "./generation-task-resubmission";
import { submitGenerationTask } from "./generation-task-service";
import {
  assertImageGenerationParameters,
  assertMidjourneyPromptLength,
  assertVideoGenerationParameters,
} from "./generation-task-service-helpers";

beforeEach(() => vi.clearAllMocks());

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
