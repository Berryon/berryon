import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertMediaResourceAccess,
  readVerifiedImageDimensions,
} from "../../lib/media-resource-access";
import { createMockServices } from "../../test/mocks";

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

import { handleInspectImage } from "./image-inspection";
import { styleSkillRegistry } from "./skill-registry";
import { handleGenerateImage, handleGenerateVideo } from "./tool-handlers";

const stream = { writeSSE: vi.fn().mockResolvedValue(undefined) };
const baseContext = {
  runId: "00000000-0000-4000-8000-000000000001",
  userId: "user-1",
  projectId: "project-1",
  aiService: createMockServices().aiService,
  referenceImages: [],
  toolResultTexts: [],
};

describe("generation tool reference sizing", () => {
  beforeEach(() => {
    mockSubmitGenerationTask.mockReset();
    mockSubmitGenerationTask.mockResolvedValue({ id: "task-1", status: "queued" });
    stream.writeSSE.mockClear();
    baseContext.toolResultTexts.length = 0;
    vi.mocked(assertMediaResourceAccess).mockReset().mockResolvedValue();
    vi.mocked(readVerifiedImageDimensions)
      .mockReset()
      .mockResolvedValue({ width: 1707, height: 1280 });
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

  it("inspects and animates the same unselected canvas image by exact shape ID", async () => {
    const referenceId = "shape:canvas-photo";
    const url = "https://img.berryon.ai/projects/project-1/photo.webp";
    const ctx = {
      ...baseContext,
      canvasContext: {
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 500, h: 500 },
        shapes: [
          { id: referenceId, type: "image", x: 0, y: 0, w: 100, h: 100, props: { assetUrl: url } },
        ],
      },
    };
    expect(
      await handleInspectImage(
        { toolUseId: "inspect", name: "inspect_image", input: { referenceId } },
        stream,
        ctx,
      ),
    ).toMatchObject({
      status: "success",
      resultSummary: { referenceId, width: 1707, height: 1280 },
    });
    expect(assertMediaResourceAccess).toHaveBeenCalledWith(ctx.userId, [url]);
    expect(
      await handleGenerateVideo(
        {
          toolUseId: "animate",
          name: "generate_video",
          input: { prompt: "Animate it", referenceIds: [referenceId] },
        },
        stream,
        ctx,
      ),
    ).toMatchObject({ status: "pending" });
    expect(mockSubmitGenerationTask.mock.calls[0][0].request.referenceImages).toEqual([url]);
  });

  it("declines a referenced video edit when the requested model accepts only text", async () => {
    const result = await handleGenerateVideo(
      {
        toolUseId: "animate",
        name: "generate_video",
        input: { prompt: "Animate the photo", referenceIds: ["photo"], modelId: "seedance-2.5" },
      },
      stream,
      { ...baseContext, referenceCatalog: catalog },
    );
    expect(result).toMatchObject({ status: "error", errorCode: "MODEL_REFERENCE_LIMIT_EXCEEDED" });
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
  });

  it("preserves a selected source with legal approximate 4:3 dimensions at the requested tier", async () => {
    const result = await handleGenerateImage(
      {
        toolUseId: "preserve",
        name: "generate_image",
        input: {
          prompt: "Clean the background",
          referenceIds: ["photo"],
          preserveReferenceId: "photo",
          imageSize: "2K",
        },
      },
      stream,
      { ...baseContext, referenceCatalog: catalog } as any,
    );
    expect(result.status).toBe("pending");
    const request = mockSubmitGenerationTask.mock.calls[0][0].request;
    expect(request).toMatchObject({ imageSize: "2K", aspectRatio: "4:3" });
    expect(request.width % 16).toBe(0);
    expect(request.height % 16).toBe(0);
    expect(request.width / request.height).toBeCloseTo(1707 / 1280, 2);
    expect(request.width * request.height).toBeGreaterThan(2_100_000);
    expect(request.width * request.height).toBeLessThanOrEqual(2048 ** 2);
    expect(assertMediaResourceAccess).toHaveBeenCalledWith("user-1", [catalog[0]!.url]);
    expect(readVerifiedImageDimensions).toHaveBeenCalledOnce();
    expect(result.generationTask?.aspectRatio).toBe(`${request.width}:${request.height}`);
  });

  it("frames a retro poster at 3:4 even with landscape source and conflicting requested settings", async () => {
    const selectedSkill = styleSkillRegistry.find(
      (skill) => skill.id === "retro-geometric-poster-maker",
    )!;
    const result = await handleGenerateImage(
      {
        toolUseId: "poster",
        name: "generate_image",
        input: {
          prompt: "Emphasize the curved roof",
          referenceIds: ["photo"],
          preserveReferenceId: "photo",
          aspectRatio: "16:9",
          width: 1536,
          height: 864,
          imageSize: "4K",
          numberOfImages: 4,
          modelId: "nano-banana-2",
        },
      },
      stream,
      { ...baseContext, selectedSkill, referenceCatalog: catalog },
    );
    expect(result.status).toBe("pending");
    expect(mockSubmitGenerationTask).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          model: "gpt-image-2.5-flare",
          aspectRatio: "3:4",
          width: 960,
          height: 1280,
          quality: "medium",
          imageSize: "1K",
          numberOfImages: 1,
          referenceImages: [catalog[0]!.url],
          prompt:
            selectedSkill.recipe.prompt +
            "\n\nUser refinements (preserve the effect): Emphasize the curved roof",
        }),
      }),
      { idempotencyKey: `agent:${baseContext.runId}:poster` },
    );
    expect(readVerifiedImageDimensions).not.toHaveBeenCalled();
  });

  it.each([
    "retro-geometric-poster-maker",
    "big-head-photo-maker",
    "ai-80s-style",
    "photo-to-crayon",
  ])("checks chosen photos before a paid %s submission", async (id) => {
    const selectedSkill = styleSkillRegistry.find((skill) => skill.id === id)!;
    for (const count of [0, 1, 2]) {
      mockSubmitGenerationTask.mockClear();
      const result = await handleGenerateImage(
        {
          toolUseId: `photo-${count}`,
          name: "generate_image",
          input: { prompt: "A boat", referenceIds: catalog.slice(0, count).map((ref) => ref.id) },
        },
        stream,
        { ...baseContext, referenceCatalog: catalog, selectedSkill },
      );
      const valid = count === 1 || id === "photo-to-crayon";
      expect(result.status).toBe(valid ? "pending" : "error");
      expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(valid ? 1 : 0);
    }
  });
  it("preserves the selected source framing for Future Art", async () => {
    const selectedSkill = styleSkillRegistry.find(
      (skill) => skill.id === "ai-future-art-generator",
    );
    expect(selectedSkill).toBeDefined();
    const result = await handleGenerateImage(
      {
        toolUseId: "future-art-preserve",
        name: "generate_image",
        input: {
          prompt: "Keep the cyclist",
          effectSkillId: "ai-future-art-generator",
          referenceIds: ["photo", "anime"],
          preserveReferenceId: "photo",
        },
      },
      stream,
      { ...baseContext, selectedSkill, referenceCatalog: catalog },
    );
    expect(result.status).toBe("pending");
    const request = mockSubmitGenerationTask.mock.calls[0][0].request;
    expect(request).toMatchObject({
      model: "gpt-image-2.5-flare",
      aspectRatio: "4:3",
      referenceImages: catalog.map(({ url }) => url),
    });
    expect(request.width / request.height).toBeCloseTo(1707 / 1280, 2);
  });

  it("does not submit after cancellation during a pending source dimension read", async () => {
    const controller = new AbortController();
    let finishRead!: (dimensions: { width: number; height: number }) => void;
    let reading!: () => void;
    const started = new Promise<void>((resolve) => {
      reading = resolve;
    });
    vi.mocked(readVerifiedImageDimensions).mockImplementationOnce(() => {
      reading();
      return new Promise((resolve) => {
        finishRead = resolve;
      });
    });
    const run = handleGenerateImage(
      {
        toolUseId: "cancelled",
        name: "generate_image",
        input: {
          prompt: "Edit this room",
          referenceIds: ["photo"],
          preserveReferenceId: "photo",
        },
      },
      stream,
      { ...baseContext, abortSignal: controller.signal, referenceCatalog: catalog },
    );
    await started;
    controller.abort(new Error("cancelled"));
    finishRead({ width: 1707, height: 1280 });
    expect(await run).toMatchObject({ status: "error" });
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
  });

  it("persists source lineage even when descriptive artifact metadata is omitted", async () => {
    await handleGenerateImage(
      {
        toolUseId: "revision",
        name: "generate_image",
        input: {
          prompt: "Edit this room",
          referenceIds: ["photo"],
          preserveReferenceId: "photo",
          supersedesShapeIds: ["shape:original"],
        },
      },
      stream,
      { ...baseContext, referenceCatalog: catalog },
    );
    expect(mockSubmitGenerationTask.mock.calls[0][0].metadata.agentArtifact).toEqual({
      supersedesShapeIds: ["shape:original"],
    });
  });

  it.each([
    { aspectRatio: "16:9" },
    { width: 1248, height: 832 },
    { width: 1248, height: 832, aspectRatio: "4:3" },
  ])("keeps explicit framing ahead of reference preservation: %j", async (framing) => {
    const result = await handleGenerateImage(
      {
        toolUseId: "explicit-framing",
        name: "generate_image",
        input: {
          prompt: "Edit",
          referenceIds: ["photo"],
          preserveReferenceId: "photo",
          ...framing,
        },
      },
      stream,
      { ...baseContext, referenceCatalog: catalog } as any,
    );
    expect(result.status).toBe("pending");
    const request = mockSubmitGenerationTask.mock.calls[0][0].request;
    expect(request).toMatchObject(framing);
    expect(readVerifiedImageDimensions).not.toHaveBeenCalled();
  });

  it("does not inherit source dimensions from a style-only reference or a selected effect", async () => {
    for (const selectedSkill of [undefined, styleSkillRegistry[0]]) {
      await handleGenerateImage(
        {
          toolUseId: `style-${selectedSkill?.id ?? "general"}`,
          name: "generate_image",
          input: { prompt: "A new scene with this style", referenceIds: ["photo"] },
        },
        stream,
        { ...baseContext, selectedSkill, referenceCatalog: catalog } as any,
      );
    }
    expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(2);
    expect(mockSubmitGenerationTask.mock.calls[0][0].request.aspectRatio).toBe("1:1");
    expect(mockSubmitGenerationTask.mock.calls[1][0].request.aspectRatio).toBe(
      styleSkillRegistry[0]!.recipe.aspectRatio,
    );
    expect(readVerifiedImageDimensions).not.toHaveBeenCalled();
  });

  it.each([
    { referenceIds: ["photo"], preserveReferenceId: "unknown" },
    { referenceIds: ["anime"], preserveReferenceId: "photo" },
    { preserveReferenceId: "photo" },
  ])("rejects an invalid preservation selection before task submission: %j", async (selection) => {
    const result = await handleGenerateImage(
      {
        toolUseId: "invalid-preserve",
        name: "generate_image",
        input: { prompt: "Edit", ...selection },
      },
      stream,
      { ...baseContext, referenceCatalog: catalog } as any,
    );
    expect(result).toMatchObject({ status: "error", errorCode: "MODEL_REFERENCE_NOT_FOUND" });
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
    expect(readVerifiedImageDimensions).not.toHaveBeenCalled();
  });

  it("rejects unsupported reference-preserving resolution without reading pixels", async () => {
    const result = await handleGenerateImage(
      {
        toolUseId: "invalid-tier",
        name: "generate_image",
        input: {
          prompt: "Edit",
          referenceIds: ["photo"],
          preserveReferenceId: "photo",
          imageSize: "3K",
        },
      },
      stream,
      { ...baseContext, referenceCatalog: catalog } as any,
    );
    expect(result.errorCode).toBe("MODEL_IMAGE_SIZE_UNSUPPORTED");
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
    expect(readVerifiedImageDimensions).not.toHaveBeenCalled();
  });

  it("preserves the explicit second reference instead of inferring the first as the source", async () => {
    vi.mocked(readVerifiedImageDimensions).mockResolvedValue({ width: 1920, height: 1080 });
    await handleGenerateImage(
      {
        toolUseId: "second-source",
        name: "generate_image",
        input: { prompt: "Edit", referenceIds: ["photo", "anime"], preserveReferenceId: "anime" },
      },
      stream,
      { ...baseContext, referenceCatalog: catalog } as any,
    );
    expect(readVerifiedImageDimensions).toHaveBeenCalledWith(catalog[1]!.url);
    expect(mockSubmitGenerationTask.mock.calls[0][0].request.aspectRatio).toBe("16:9");
  });

  it("requires Ideogram's preserved edit source to be the first reference", async () => {
    const result = await handleGenerateImage(
      {
        toolUseId: "ideogram-source-order",
        name: "generate_image",
        input: {
          prompt: "Edit the subject",
          modelId: "ideogram-4.5",
          referenceIds: ["photo", "anime"],
          preserveReferenceId: "anime",
        },
      },
      stream,
      { ...baseContext, referenceCatalog: catalog } as any,
    );
    expect(result.errorCode).toBe("MODEL_REFERENCE_ORDER_INVALID");
    expect(result.error).toContain("first in referenceIds");
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
  });

  it("does not read pixels or submit a task when the selected source is inaccessible", async () => {
    vi.mocked(assertMediaResourceAccess).mockRejectedValue(new Error("Not accessible"));
    const result = await handleGenerateImage(
      {
        toolUseId: "inaccessible-source",
        name: "generate_image",
        input: { prompt: "Edit", referenceIds: ["photo"], preserveReferenceId: "photo" },
      },
      stream,
      { ...baseContext, referenceCatalog: catalog } as any,
    );
    expect(result.status).toBe("error");
    expect(readVerifiedImageDimensions).not.toHaveBeenCalled();
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
  });

  it("uses verified pixels rather than forged canvas dimensions and reuses an inspected source", async () => {
    const ctx = {
      ...baseContext,
      referenceCatalog: catalog.map((reference) => ({ ...reference, width: 1, height: 8 })),
      canvasContext: { selectedShapes: [{ meta: { originalWidth: 1, originalHeight: 8 } }] },
    } as any;
    const inspected = await handleInspectImage(
      { toolUseId: "inspect-first", name: "inspect_image", input: { referenceId: "photo" } },
      stream,
      ctx,
    );
    expect(inspected.status).toBe("success");
    await handleGenerateImage(
      {
        toolUseId: "generate-after-inspect",
        name: "generate_image",
        input: { prompt: "Edit", referenceIds: ["photo"], preserveReferenceId: "photo" },
      },
      stream,
      ctx,
    );
    const request = mockSubmitGenerationTask.mock.calls[0][0].request;
    expect(request.aspectRatio).toBe("4:3");
    expect(request.width / request.height).toBeCloseTo(1707 / 1280, 2);
    expect(readVerifiedImageDimensions).toHaveBeenCalledOnce();
    expect(assertMediaResourceAccess).toHaveBeenCalledTimes(2);
  });
});
