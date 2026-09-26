import { type BrandContext, type GenerateVideo, VIDEO_MODEL_LIST } from "@repo/shared";
import { describe, expect, it, vi } from "vitest";

const accessDatabase = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("Invalid video must not reach database access");
  }),
);
vi.mock("../db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../db")>()),
  db: { select: accessDatabase, insert: accessDatabase, transaction: accessDatabase },
}));

// Audit persistence is intentionally allowed for rejected requests. This suite guards
// task/billing database access; security-audit.test.ts verifies the separate audit write.
vi.mock("./security-audit", () => ({ recordSecurityEvent: vi.fn(async () => undefined) }));

import { buildVideoDescription } from "../routes/agent/tool-registry-models";
import { compileGenerationContext } from "./generation-context-compiler";
import { prepareStoredGenerationTaskSubmission } from "./generation-task-resubmission";
import { submitGenerationTask } from "./generation-task-service";
import {
  assertMidjourneyPromptLength,
  assertVideoGenerationParameters,
} from "./generation-task-service-helpers";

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
        effectiveTier: "pro",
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
        effectiveTier: "pro",
      }),
    ).rejects.toMatchObject({ code: "INVALID_VIDEO_PARAMETERS", details: { field: "duration" } });
    expect(accessDatabase).not.toHaveBeenCalled();
    expect(aiService.canExecuteProvider).not.toHaveBeenCalled();
  });
});
