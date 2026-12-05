import { beforeEach, describe, expect, it, vi } from "vitest";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { readVerifiedImageDimensions } from "../../lib/media-resource-access";

const mockSubmitGenerationTask = vi.hoisted(() => vi.fn());
vi.mock("../../db", () => ({ db: {} }));
vi.mock("../../lib/generation-task-service", async () => ({
  GenerationTaskSubmissionError: (await import("../../lib/generation-task-service-helpers"))
    .GenerationTaskSubmissionError,
  submitGenerationTask: (...args: unknown[]) => mockSubmitGenerationTask(...args),
}));
vi.mock("../../lib/media-resource-access", () => ({
  assertMediaResourceAccess: vi.fn(),
  readVerifiedImageDimensions: vi.fn(),
}));

import { styleSkillRegistry } from "./skill-registry";
import { handleGenerateImage, handleGenerateVideo } from "./tool-handlers";

const stream = { writeSSE: vi.fn().mockResolvedValue(undefined) };
const baseContext = {
  runId: "00000000-0000-4000-8000-000000000001",
  userId: "user-1",
  projectId: "project-1",
  aiService: {},
  referenceImages: [],
  toolResultTexts: [],
};

describe("generation tool model preferences", () => {
  beforeEach(() => {
    mockSubmitGenerationTask.mockReset();
    mockSubmitGenerationTask.mockResolvedValue({ id: "task-1", status: "queued" });
    stream.writeSSE.mockClear();
    baseContext.toolResultTexts.length = 0;
    vi.mocked(readVerifiedImageDimensions).mockReset();
  });

  const catalog = [
    {
      id: "photo",
      url: "https://example.com/photo.png",
      label: "Pointed image",
      source: "attached" as const,
      currentTurn: true,
    },
    {
      id: "anime",
      url: "https://example.com/anime.png",
      label: "Another canvas image",
      source: "generated_result" as const,
      currentTurn: false,
    },
  ];

  it("honors explicit dimensions ahead of an effect's automatic ratio default", async () => {
    const skill = styleSkillRegistry[0]!;
    const result = await handleGenerateImage(
      {
        toolUseId: "effect-explicit-dimensions",
        name: "generate_image",
        input: {
          prompt: "Edit",
          referenceIds: ["photo"],
          preserveReferenceId: "photo",
          width: 1248,
          height: 832,
        },
      },
      stream,
      { ...baseContext, referenceCatalog: catalog, selectedSkill: skill } as any,
    );
    expect(result.status).toBe("pending");
    expect(mockSubmitGenerationTask.mock.calls[0][0].request).toMatchObject({
      width: 1248,
      height: 832,
    });
    expect(readVerifiedImageDimensions).not.toHaveBeenCalled();
  });

  it.each([["photo"], ["anime"], ["anime", "photo"]])(
    "executes the Agent's chosen references %j without inheriting an effect",
    async (...referenceIds) => {
      const result = await handleGenerateImage(
        {
          toolUseId: "edit",
          name: "generate_image",
          input: {
            prompt: "Clean the background while preserving this image's existing appearance",
            referenceIds,
            width: 1248,
            height: 832,
            aspectRatio: "3:2",
            imageSize: "1K",
          },
        },
        stream,
        { ...baseContext, referenceCatalog: catalog } as any,
      );
      expect(result.status).toBe("pending");
      const request = mockSubmitGenerationTask.mock.calls[0][0].request;
      expect(request).toMatchObject({
        width: 1248,
        height: 832,
        imageSize: "1K",
        prompt: "Clean the background while preserving this image's existing appearance",
      });
      expect(request.referenceImages).toEqual(
        referenceIds.map((id) => catalog.find((image) => image.id === id)?.url),
      );
      expect(stream.writeSSE).toHaveBeenCalledWith(
        expect.objectContaining({
          event: "action",
          data: expect.stringContaining('"aspectRatio":"1248:832"'),
        }),
      );
    },
  );

  it.each([
    { width: 1024 },
    { width: 1248, height: 832, aspectRatio: "1:8" },
    { imageSize: "4K", aspectRatio: "auto" },
    { width: 1001, height: 1000 },
    { width: 1280, height: 768, modelId: "nano-banana-pro" },
    { imageSize: "3K", modelId: "nano-banana-pro" },
    { aspectRatio: "1:8", modelId: "nano-banana-pro" },
  ])(
    "returns invalid generation parameters for correction before submission: %j",
    async (input) => {
      const result = await handleGenerateImage(
        {
          toolUseId: "bad-dimensions",
          name: "generate_image",
          input: { prompt: "Edit", ...input },
        },
        stream,
        baseContext as any,
      );
      expect(result.status).toBe("error");
      expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
      expect(baseContext.toolResultTexts.at(-1)).toMatchObject({
        text: expect.stringContaining("Error:"),
      });
    },
  );

  it.each(styleSkillRegistry)(
    "applies the shared $id recipe even if the model omits the effect ID",
    async (skill) => {
      await handleGenerateImage(
        {
          toolUseId: "effect",
          name: "generate_image",
          input: { prompt: "", referenceIds: ["source"], modelId: "nano-banana-2" },
        },
        stream,
        {
          ...baseContext,
          selectedSkill: skill,
          brandContext: {
            agentSummary: { promptPrefix: "Unrelated brand direction" },
            references: [],
          },
          moodboardContext: {
            id: "board",
            name: "Unrelated style",
            styleSummary: "Neon photo",
            referenceImages: ["https://example.com/moodboard.png"],
          },
          referenceCatalog: [
            {
              id: "source",
              url: "https://example.com/source.png",
              label: "Source",
              source: "attached",
              currentTurn: true,
            },
          ],
        } as any,
      );
      expect(mockSubmitGenerationTask).toHaveBeenCalledWith(
        expect.objectContaining({
          request: expect.objectContaining({
            prompt: skill.recipe.prompt,
            model: skill.recipe.model,
            aspectRatio: skill.recipe.aspectRatio,
            referenceImages: ["https://example.com/source.png"],
            numberOfImages: 1,
          }),
        }),
        { idempotencyKey: `agent:${baseContext.runId}:effect` },
      );
    },
  );

  it.each(
    styleSkillRegistry.filter(
      (skill) =>
        !["retro-geometric-poster-maker", "big-head-photo-maker", "ai-80s-style"].includes(
          skill.id,
        ),
    ),
  )("creates $id from text without requiring a reference image", async (skill) => {
    const result = await handleGenerateImage(
      {
        toolUseId: "text-effect",
        name: "generate_image",
        input: { prompt: "A sailboat at sunset", effectSkillId: skill.id },
      },
      stream,
      { ...baseContext, selectedSkill: skill } as any,
    );
    expect(result.status).not.toBe("error");
    const request = mockSubmitGenerationTask.mock.calls[0]?.[0].request;
    expect(request).toMatchObject({
      model: skill.recipe.model,
      aspectRatio: skill.recipe.aspectRatio === "auto" ? "1:1" : skill.recipe.aspectRatio,
      referenceImages: undefined,
      numberOfImages: 1,
    });
    expect(request.prompt).toContain("without a reference image");
    expect(request.prompt).toContain(skill.recipe.prompt);
    expect(request.prompt).toContain("A sailboat at sunset");
  });

  it("accepts multiple known references for a selected style", async () => {
    await handleGenerateImage(
      {
        toolUseId: "multi-reference-effect",
        name: "generate_image",
        input: { prompt: "Combine these subjects", referenceIds: ["one", "two"] },
      },
      stream,
      {
        ...baseContext,
        selectedSkill: styleSkillRegistry[0],
        referenceCatalog: ["one", "two"].map((id) => ({
          id,
          url: `https://example.com/${id}.png`,
          label: id,
          source: "attached",
          currentTurn: true,
        })),
      } as any,
    );
    expect(mockSubmitGenerationTask.mock.calls[0]?.[0].request.referenceImages).toEqual([
      "https://example.com/one.png",
      "https://example.com/two.png",
    ]);
  });

  it.each([
    { effectSkillId: "missing" },
    { effectSkillId: "photo-to-crayon", referenceIds: ["unknown"] },
  ])("rejects invalid effect input before any paid submission: %j", async (input) => {
    const result = await handleGenerateImage(
      { toolUseId: "invalid-effect", name: "generate_image", input: { prompt: "", ...input } },
      stream,
      baseContext as any,
    );
    expect(result.status).toBe("error");
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
  });

  it("uses an image model requested from the allowlist", async () => {
    await handleGenerateImage(
      {
        toolUseId: "toolu_image",
        name: "generate_image",
        input: {
          prompt: "Editorial product poster",
          aspectRatio: "4:5",
          modelId: "midjourney-v8.2",
        },
      },
      stream,
      {
        ...baseContext,
        generationOverrides: {
          imageModelId: "nano-banana-2",
          imageModelIds: ["gpt-image-2", "midjourney-v8.2"],
        },
      } as any,
    );

    expect(mockSubmitGenerationTask).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({
          agent: {
            runId: baseContext.runId,
            toolCallId: "toolu_image",
            toolName: "generate_image",
          },
        }),
        request: expect.objectContaining({ model: "midjourney-v8.2" }),
      }),
      expect.objectContaining({
        idempotencyKey: expect.stringContaining("agent:"),
      }),
    );
  });

  it("keeps Midjourney flags after Agent Brand Kit and moodboard guidance", async () => {
    const result = await handleGenerateImage(
      {
        toolUseId: "mj-context",
        name: "generate_image",
        input: { prompt: "Portrait --style raw --seed 42", modelId: "midjourney-v8.2" },
      },
      stream,
      {
        ...baseContext,
        generationOverrides: {
          imageModelId: "midjourney-v8.2",
          imageModelIds: ["midjourney-v8.2"],
        },
        brandContext: { agentSummary: { promptPrefix: "Editorial lighting" }, references: [] },
        moodboardContext: {
          id: "moodboard-1",
          name: "Soft Glass",
          styleSummary: "Soft daylight",
          referenceImages: ["https://example.com/moodboard.png"],
        },
      } as any,
    );

    expect(result.status).toBe("pending");
    const request = mockSubmitGenerationTask.mock.calls[0][0].request;
    expect(request.model).toBe("midjourney-v8.2");
    expect(request.prompt).toContain(
      "Portrait\n\nEditorial lighting\n\nSelected moodboard: Soft Glass",
    );
    expect(request.prompt).toMatch(/--style raw --seed 42$/);
    expect(request.referenceImages).toEqual(["https://example.com/moodboard.png"]);
  });

  it("uses a size supported by the selected image model", async () => {
    await handleGenerateImage(
      {
        toolUseId: "toolu_seedream",
        name: "generate_image",
        input: { prompt: "Square product poster", modelId: "seedream-4.5" },
      },
      stream,
      {
        ...baseContext,
        generationOverrides: {
          imageModelId: "seedream-4.5",
          imageModelIds: ["seedream-4.5"],
        },
      } as any,
    );

    expect(mockSubmitGenerationTask.mock.calls[0]?.[0].request.imageSize).toBe("2K");
  });

  it("rejects a model conflicting with the user selection without silently substituting", async () => {
    const result = await handleGenerateImage(
      {
        toolUseId: "toolu_image",
        name: "generate_image",
        input: {
          prompt: "Editorial product poster",
          aspectRatio: "4:5",
          modelId: "nano-banana-2",
        },
      },
      stream,
      {
        ...baseContext,
        generationOverrides: {
          imageModelId: "nano-banana-2",
          imageModelIds: ["gpt-image-2", "midjourney-v8.2"],
        },
      } as any,
    );

    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: "error", errorCode: "MODEL_SELECTION_CONFLICT" });
  });

  it("uses a video model requested from the allowlist", async () => {
    await handleGenerateVideo(
      {
        toolUseId: "toolu_video",
        name: "generate_video",
        input: {
          prompt: "Slow product reveal",
          aspectRatio: "16:9",
          duration: 5,
          modelId: "seedance-2.0",
        },
      },
      stream,
      {
        ...baseContext,
        generationOverrides: {
          videoModelId: "kling-v3-pro",
          videoModelIds: ["seedance-2.0-fast", "seedance-2.0"],
        },
      } as any,
    );

    expect(mockSubmitGenerationTask).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({ model: "seedance-2.0" }),
      }),
      expect.objectContaining({
        idempotencyKey: expect.stringContaining("agent:"),
      }),
    );
  });

  it.each([
    ["veo-3.1-fast-generate-preview", undefined, 4],
    ["seedance-2.0-fast", undefined, 5],
    ["veo-3.1-fast-generate-preview", 5, 5],
    ["seedance-2.0-fast", 0, 0],
  ])("defaults only an omitted duration for %s (%s)", async (model, duration, expected) => {
    await handleGenerateVideo(
      {
        toolUseId: "toolu_video",
        name: "generate_video",
        input: { prompt: "Product animation", duration },
      },
      stream,
      { ...baseContext, generationOverrides: { videoModelIds: [model] } } as any,
    );
    expect(mockSubmitGenerationTask).toHaveBeenCalledWith(
      expect.objectContaining({ request: expect.objectContaining({ model, duration: expected }) }),
      expect.anything(),
    );
  });

  it("returns model constraints to the Agent without emitting a submitted task", async () => {
    mockSubmitGenerationTask.mockRejectedValueOnce(
      new GenerationTaskSubmissionError(
        "Supported durations: 4, 6, 8 seconds.",
        400,
        "INVALID_VIDEO_PARAMETERS",
        { field: "duration", supported: [4, 6, 8] },
      ),
    );
    const result = await handleGenerateVideo(
      {
        toolUseId: "toolu_video",
        name: "generate_video",
        input: { prompt: "Product animation", duration: 5 },
      },
      stream,
      baseContext as any,
    );
    expect(result).toMatchObject({
      status: "error",
      errorCode: "INVALID_VIDEO_PARAMETERS",
      errorDetails: { field: "duration", supported: [4, 6, 8] },
    });
    expect(baseContext.toolResultTexts).toEqual([
      expect.objectContaining({ text: expect.stringContaining("4, 6, 8") }),
    ]);
    expect(stream.writeSSE.mock.calls.some(([event]) => event.event === "action")).toBe(false);
  });

  it("emits a queued task immediately after submission", async () => {
    mockSubmitGenerationTask.mockResolvedValueOnce({
      id: "task-queued",
      status: "queued",
    });

    const result = await handleGenerateImage(
      {
        toolUseId: "toolu_awaiting",
        name: "generate_image",
        input: { prompt: "Saved direction", aspectRatio: "1:1" },
      },
      stream,
      baseContext as any,
    );

    expect(result).toMatchObject({
      status: "pending",
      taskId: "task-queued",
      generationTask: {
        taskId: "task-queued",
        status: "queued",
      },
    });
    expect(stream.writeSSE).toHaveBeenCalledWith({
      event: "action",
      data: expect.stringContaining('"status":"queued"'),
    });
  });

  it("waits for generation clearance before submitting an Agent task", async () => {
    const ensureGenerationClearance = vi.fn(async (notifyRequired: () => Promise<void>) => {
      await notifyRequired();
      return true;
    });

    await handleGenerateImage(
      {
        toolUseId: "toolu_clearance",
        name: "generate_image",
        input: { prompt: "Verified image", aspectRatio: "1:1" },
      },
      stream,
      { ...baseContext, ensureGenerationClearance } as any,
    );

    expect(ensureGenerationClearance).toHaveBeenCalledOnce();
    expect(stream.writeSSE).toHaveBeenCalledWith({
      event: "generation_clearance_required",
      data: JSON.stringify({ toolName: "generate_image" }),
    });
    expect(mockSubmitGenerationTask).toHaveBeenCalledOnce();
  });

  it("does not submit an Agent task when generation clearance fails", async () => {
    const result = await handleGenerateImage(
      {
        toolUseId: "toolu_no_clearance",
        name: "generate_image",
        input: { prompt: "Blocked image", aspectRatio: "1:1" },
      },
      stream,
      { ...baseContext, ensureGenerationClearance: vi.fn().mockResolvedValue(false) } as any,
    );

    expect(result).toMatchObject({
      status: "error",
      error: "Generation verification timed out",
      errorCode: "GENERATION_CLEARANCE_REQUIRED",
    });
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
  });

  it("emits SSE heartbeats while waiting and distinguishes aborted clearance from timeout", async () => {
    const controller = new AbortController();
    const ensureGenerationClearance = vi.fn(
      async (notifyRequired: () => Promise<void>, onHeartbeat?: () => Promise<void>) => {
        await notifyRequired();
        await onHeartbeat?.();
        controller.abort();
        return false;
      },
    );

    const result = await handleGenerateImage(
      {
        toolUseId: "toolu_aborted_clearance",
        name: "generate_image",
        input: { prompt: "Aborted image", aspectRatio: "1:1" },
      },
      stream,
      {
        ...baseContext,
        abortSignal: controller.signal,
        ensureGenerationClearance,
      } as any,
    );

    expect(stream.writeSSE).toHaveBeenCalledWith({
      event: "heartbeat",
      data: "{}",
    });
    expect(result).toMatchObject({
      status: "error",
      error: "Generation verification interrupted",
      errorCode: "GENERATION_CLEARANCE_REQUIRED",
    });
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
  });

  it("honors the model-selected supersession field without text heuristics", async () => {
    const baseInput = {
      prompt: "Restrained extension of the current product system",
      aspectRatio: "1:1",
      artifactIntent: "packaging front",
    };
    await handleGenerateImage(
      { toolUseId: "toolu_packaging", name: "generate_image", input: baseInput },
      stream,
      { ...baseContext, userMessage: "再做一张同系列的包装正面。" } as any,
    );
    const packagingAction = stream.writeSSE.mock.calls.find(([event]) => event.event === "action");
    expect(JSON.parse(packagingAction?.[0].data ?? "{}").supersedesShapeIds).toEqual([]);

    stream.writeSSE.mockClear();
    await handleGenerateImage(
      {
        toolUseId: "toolu_revision",
        name: "generate_image",
        input: {
          ...baseInput,
          artifactIntent: "refined final product render",
          supersedesShapeIds: ["shape:product"],
        },
      },
      stream,
      { ...baseContext, userMessage: "请基于当前效果图再精炼一版。" } as any,
    );
    const revisionAction = stream.writeSSE.mock.calls.find(([event]) => event.event === "action");
    expect(JSON.parse(revisionAction?.[0].data ?? "{}").supersedesShapeIds).toEqual([
      "shape:product",
    ]);
  });

  it("preserves an active-task limit code and parameters for the Agent UI", async () => {
    mockSubmitGenerationTask.mockRejectedValueOnce(
      new GenerationTaskSubmissionError(
        "fallback server message",
        429,
        "ACTIVE_GENERATION_LIMIT_REACHED",
        { limit: 2, activeCount: 2, upgradeAvailable: true },
      ),
    );

    const result = await handleGenerateImage(
      {
        toolUseId: "toolu_limit",
        name: "generate_image",
        input: { prompt: "One more image", aspectRatio: "1:1" },
      },
      stream,
      baseContext as any,
    );

    expect(result).toMatchObject({
      status: "error",
      errorCode: "ACTIVE_GENERATION_LIMIT_REACHED",
      errorDetails: { limit: 2, activeCount: 2, upgradeAvailable: true },
    });
    expect(stream.writeSSE).toHaveBeenCalledWith({
      event: "action_status",
      data: JSON.stringify({
        type: "generate_image",
        label: "图片生成失败",
        status: "error",
        error: "fallback server message",
        errorCode: "ACTIVE_GENERATION_LIMIT_REACHED",
        errorDetails: { limit: 2, activeCount: 2, upgradeAvailable: true },
      }),
    });
  });
});
