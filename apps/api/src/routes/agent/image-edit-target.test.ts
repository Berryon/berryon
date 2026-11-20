import { publicMediaAssets } from "@repo/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { createMockServices } from "../../test/mocks";
import { emitPreparedToolAction, prepareToolAction } from "./emit-action";
import { loadDecompositionSource } from "./generation-task-context";
import {
  currentImageQuestionCandidates,
  prepareImageEditTarget,
  revalidateImageQuestionAnswer,
} from "./image-edit-target";
import { projectImageUploads } from "./image-edit-uploads";
import { loadQuestionCanvasContext } from "./question-canvas-context";
import type { EmitActionContext } from "./tool-execution";

vi.mock("../../db", () => ({ db: {} }));
vi.mock("./question-canvas-context", () => ({ loadQuestionCanvasContext: vi.fn() }));
vi.mock("./image-edit-uploads", () => ({ projectImageUploads: vi.fn() }));
vi.mock("./generation-task-context", async (original) => ({
  ...(await original<typeof import("./generation-task-context")>()),
  loadDecompositionSource: vi.fn(),
}));
vi.mock("./decomposition-availability", () => ({ briaDecompositionUnavailable: vi.fn() }));
const submit = vi.hoisted(() => vi.fn(async () => ({ id: "task", status: "queued" })));
vi.mock("../../lib/generation-task-service", async () => ({
  ...(await import("../../lib/generation-task-service-helpers")),
  submitGenerationTask: submit,
}));
const scene = publicMediaAssets["/background-remover/portrait-original.webp"]!.url;
const style = publicMediaAssets["/background-remover/product-cutout.webp"]!.url;
const shape = (id: string, url: string) => ({
  id,
  type: "image",
  x: 0,
  y: 0,
  w: 100,
  h: 100,
  props: { assetUrl: url },
});
const photo = shape("shape:photo", scene);
const palette = shape("shape:palette", style);
const base = (): EmitActionContext => ({
  runId: "run",
  projectId: "project",
  userId: "user",
  aiService: createMockServices().aiService,
  toolResultTexts: [],
  userMessage: "Edit this image to black and white",
  referenceCatalog: [],
  canvasContext: {
    shapes: [photo, palette],
    selectedShapeIds: [],
    viewportBounds: { x: 0, y: 0, w: 100, h: 100 },
  },
});
const generate = (input: Record<string, unknown> = {}) => ({
  name: "generate_image",
  toolUseId: "edit",
  input: { prompt: "Black and white", ...input },
});
beforeEach(() => {
  vi.mocked(projectImageUploads).mockReset().mockResolvedValue([]);
  vi.mocked(loadDecompositionSource).mockReset();
  submit.mockClear();
});
describe("grounding an image edit before paid submission", () => {
  it("requires a choice even when the model supplies a valid but arbitrary subject and accepts only that version", async () => {
    const ctx = base();
    const tool = generate({
      referenceIds: [palette.id],
      preserveReferenceId: palette.id,
      supersedesShapeIds: [palette.id],
    });
    const result = await prepareImageEditTarget(tool, ctx);
    if (!("question" in result)) throw new Error("Expected an image question");
    const candidate = result.question.candidates.find((c) => c.shapeId === photo.id)!;
    expect(candidate.id).not.toEqual(photo.id);
    expect(await prepareImageEditTarget(tool, ctx, candidate)).toMatchObject({
      confirmed: true,
      tool: {
        input: {
          referenceIds: [photo.id],
          preserveReferenceId: photo.id,
          supersedesShapeIds: [photo.id],
        },
      },
    });
    ctx.canvasContext!.shapes = [shape(photo.id, style), palette];
    expect(await revalidateImageQuestionAnswer(candidate, ctx)).toBe(false);
    expect(
      (await currentImageQuestionCandidates(ctx)).find((c) => c.shapeId === photo.id)?.id,
    ).not.toBe(candidate.id);
    expect(await prepareImageEditTarget(tool, ctx, candidate)).toHaveProperty("question");
    ctx.canvasContext!.shapes = [shape("shape:copy", scene)];
    expect(await revalidateImageQuestionAnswer(candidate, ctx)).toBe(false);
  });
  it("honors the answered entity for a terse request with no model-provided references", async () => {
    const ctx = base();
    ctx.userMessage = "Black and white, please.";
    const candidate = (await currentImageQuestionCandidates(ctx)).find(
      (item) => item.shapeId === photo.id,
    )!;
    expect(await prepareImageEditTarget(generate(), ctx, candidate)).toMatchObject({
      confirmed: true,
      tool: { input: { referenceIds: [photo.id] } },
    });
  });
  it("rechecks the saved resource after clearance, reoffers changed candidates and submits zero tasks", async () => {
    const ctx = base();
    ctx.canvasContext!.selectedShapeIds = [photo.id];
    const after = { ...ctx.canvasContext!, shapes: [shape(photo.id, style), palette] };
    const order: string[] = [];
    ctx.ensureGenerationClearance = async () => {
      order.push("clearance");
      return true;
    };
    vi.mocked(loadQuestionCanvasContext).mockImplementation(async () => {
      order.push("reload");
      return { canvasContext: after, revision: 2 };
    });
    const prepared = await prepareToolAction(generate({ referenceIds: [photo.id] }), ctx);
    if (!prepared.success) throw new Error("Expected a valid tool");
    expect(await emitPreparedToolAction(prepared.action, { writeSSE: vi.fn() }, ctx)).toMatchObject(
      { status: "error", errorCode: "MODEL_EDIT_TARGET_CHANGED" },
    );
    expect(order).toEqual(["clearance", "reload"]);
    expect(ctx.pendingImageQuestion?.candidates).toContainEqual(
      expect.objectContaining({ shapeId: photo.id, url: style }),
    );
    expect(submit).not.toHaveBeenCalled();
  });
  it("selects a unique canvas image, while independent creation sends no image", async () => {
    const ctx = base();
    ctx.canvasContext!.shapes = [photo];
    expect(await prepareImageEditTarget(generate(), ctx)).toMatchObject({
      tool: { input: { referenceIds: [photo.id] } },
    });
    ctx.userMessage = "Generate an independent poster about climate change";
    expect(await prepareImageEditTarget(generate(), ctx)).toEqual({ tool: generate() });
  });
  it("keeps the image question open when the last available target is removed before submission", async () => {
    const ctx = base();
    ctx.canvasContext!.shapes = [photo];
    vi.mocked(loadQuestionCanvasContext).mockResolvedValue({
      canvasContext: { ...ctx.canvasContext!, shapes: [] },
      revision: 3,
    });
    const planned = await prepareToolAction(generate({ referenceIds: [photo.id] }), ctx);
    if (!planned.success) throw new Error("Expected a valid edit");
    await emitPreparedToolAction(planned.action, { writeSSE: vi.fn() }, ctx);
    expect(ctx.pendingImageQuestion).toMatchObject({ kind: "image", candidates: [] });
    expect(submit).not.toHaveBeenCalled();
  });
  it("keeps the selected subject first and an explicitly attached color reference second despite model order", async () => {
    const ctx = base();
    ctx.canvasContext!.selectedShapeIds = [photo.id];
    ctx.referenceCatalog = [
      {
        id: "composer:palette",
        source: "attached",
        currentTurn: true,
        label: "Palette",
        url: style,
      },
    ];
    ctx.userMessage = "Edit the selected image using @Palette as a color reference.";
    const result = await prepareImageEditTarget(
      generate({
        referenceIds: ["composer:palette", photo.id],
        preserveReferenceId: "composer:palette",
      }),
      ctx,
    );
    expect(result).toMatchObject({
      tool: {
        input: { referenceIds: [photo.id, "composer:palette"], preserveReferenceId: photo.id },
      },
    });
  });
  it("will not promote the only valid style or a deleted historical selection to the subject", async () => {
    const ctx = base();
    ctx.canvasContext!.shapes = [palette];
    ctx.referenceCatalog = [
      {
        id: photo.id,
        source: "selected_shape",
        currentTurn: false,
        label: "Old target",
        url: scene,
      },
    ];
    ctx.referenceRecovery = {
      cause: "MODEL_REFERENCE_NOT_FOUND",
      knownResources: new Set(),
      minimumImages: 2,
      supportingResources: new Set([new URL(style).pathname.slice(1)]),
    };
    expect(
      await prepareImageEditTarget(generate({ referenceIds: [palette.id, photo.id] }), ctx),
    ).toHaveProperty("error");
    expect(await currentImageQuestionCandidates(ctx)).not.toContainEqual(
      expect.objectContaining({ shapeId: photo.id }),
    );
  });
  it("uses an unambiguous persisted first upload, independently of the selected canvas revision", async () => {
    const ctx = base();
    ctx.userMessage = "Edit my first uploaded image";
    ctx.canvasContext!.selectedShapeIds = [palette.id];
    const rows = [
      { id: "old", url: scene, label: "Original", createdAt: new Date(0) },
      { id: "new", url: style, label: "Revision", createdAt: new Date(1) },
    ];
    vi.mocked(projectImageUploads).mockResolvedValue(rows);
    expect(
      await prepareImageEditTarget(generate({ referenceIds: [palette.id] }), ctx),
    ).toMatchObject({ tool: { input: { referenceIds: ["project-upload:old"] } } });
    expect(projectImageUploads).toHaveBeenCalledWith("user", "project");
    vi.mocked(projectImageUploads).mockResolvedValue(
      rows.map((row) => ({ ...row, createdAt: new Date(0) })),
    );
    expect(await prepareImageEditTarget(generate(), ctx)).toHaveProperty("question");
  });
  it("stops the shared legacy execution boundary before a guessed paid action can precede clarification", async () => {
    const ctx = base();
    const prepared = await prepareToolAction(generate({ referenceIds: [palette.id] }), ctx);
    if (!prepared.success) throw new Error("Expected a schema-valid tool");
    expect(await emitPreparedToolAction(prepared.action, { writeSSE: vi.fn() }, ctx)).toMatchObject(
      { status: "error", errorCode: "MODEL_REFERENCE_NOT_FOUND" },
    );
    expect(ctx.referenceRecovery?.exhausted).toBe("MODEL_REFERENCE_NOT_FOUND");
    expect(submit).not.toHaveBeenCalled();
  });
});

describe("Agent image layer decomposition", () => {
  const layerContext = (): EmitActionContext => ({
    ...base(),
    userMessage: "Separate this image into editable layers",
  });
  const decompose = (referenceId?: string) => ({
    name: "decompose_image",
    toolUseId: "layers",
    input: referenceId ? { referenceId } : {},
  });
  function repeatContext() {
    const ctx = layerContext();
    ctx.userMessage = "Why not try Bria for the text layers?";
    ctx.confirmedBriaChoice = "apply";
    ctx.taskSummaries = [
      { id: "previous", type: "image_decompose", status: "succeeded", model: "seedream-5-pro" },
    ];
    ctx.canvasContext!.selectedShapeIds = [palette.id];
    vi.mocked(loadDecompositionSource).mockResolvedValue({ url: scene, shapeId: undefined });
    return ctx;
  }
  async function run(ctx: EmitActionContext, referenceId?: string) {
    const prepared = await prepareToolAction(decompose(referenceId), ctx);
    if (!prepared.success) throw new Error("Expected a valid decomposition tool");
    const events: Array<{ event: string; data: string }> = [];
    const result = await emitPreparedToolAction(
      prepared.action,
      {
        writeSSE: async (event) => {
          events.push(event);
        },
      },
      ctx,
    );
    return { result, events };
  }
  it("submits the canvas source with clearance, idempotency, durable origin and placement evidence", async () => {
    const ctx = layerContext();
    ctx.userMessage = "拆分图层";
    ctx.canvasContext!.shapes = [photo];
    ctx.ensureGenerationClearance = vi.fn(async () => true);
    vi.mocked(loadQuestionCanvasContext).mockResolvedValue({
      canvasContext: ctx.canvasContext!,
      revision: 1,
    });
    const { result, events } = await run(ctx);
    expect(ctx.ensureGenerationClearance).toHaveBeenCalledOnce();
    expect(submit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        type: "image_decompose",
        projectId: ctx.projectId,
        userId: ctx.userId,
        source: "agent",
        request: { projectId: ctx.projectId, imageUrl: scene, model: "seedream-5-pro" },
        metadata: {
          agent: {
            runId: ctx.runId,
            toolCallId: "layers",
            toolName: "decompose_image",
            sourceShapeId: photo.id,
          },
        },
      }),
      { idempotencyKey: "agent:run:layers" },
    );
    const receipt = {
      operation: "decompose",
      taskId: "task",
      sourceShapeId: photo.id,
      mediaType: "image",
      status: "queued",
    };
    expect(result).toMatchObject({ status: "pending", generationTask: receipt });
    expect(JSON.parse(events.find((event) => event.event === "action")!.data)).toMatchObject({
      _type: "generation_task_submitted",
      ...receipt,
    });
  });
  it.each([
    "Split the poster into editable layers using Bria AD Delayer.",
    "Separate the poster into layers so I can edit its text.",
  ])("requests Bria font text for a trusted executable instruction: %s", async (userMessage) => {
    const ctx = layerContext();
    ctx.userMessage = userMessage;
    ctx.canvasContext!.shapes = [photo];
    vi.mocked(loadQuestionCanvasContext).mockResolvedValue({
      canvasContext: ctx.canvasContext!,
      revision: 1,
    });
    expect((await run(ctx)).result.status).toBe("pending");
    expect(submit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        type: "image_decompose",
        request: {
          projectId: ctx.projectId,
          imageUrl: scene,
          model: "bria-ad-delayer",
          textMode: "font",
        },
      }),
      { idempotencyKey: "agent:run:layers" },
    );
  });
  it("rejects a model-authored provider override on an ordinary split", async () => {
    const ctx = layerContext();
    const result = await prepareToolAction(
      { ...decompose(), input: { model: "bria-ad-delayer", textMode: "font" } },
      ctx,
    );
    expect(result).toMatchObject({
      success: false,
      status: { errorCode: "MODEL_TOOL_INPUT_INVALID" },
    });
    expect(submit).not.toHaveBeenCalled();
  });
  it("requires confirmation to replace a submitted split after a Bria suggestion", async () => {
    const ctx = layerContext();
    ctx.userMessage = "Why not try Bria for the text layers?";
    ctx.taskSummaries = [
      { id: "previous", type: "image_decompose", status: "succeeded", model: "seedream-5-pro" },
    ];
    ctx.canvasContext!.shapes = [photo];
    const decision = await prepareToolAction(decompose(), ctx);
    expect(decision).toMatchObject({
      success: false,
      status: { errorCode: "DECOMPOSITION_MODE_REQUIRED" },
    });
    expect(ctx.toolResultTexts.at(-1)?.text).toMatch(/40/);
    expect(submit).not.toHaveBeenCalled();
    ctx.confirmedBriaChoice = "apply";
    vi.mocked(loadDecompositionSource).mockResolvedValue({ url: scene, shapeId: photo.id });
    vi.mocked(loadQuestionCanvasContext).mockResolvedValue({
      canvasContext: ctx.canvasContext!,
      revision: 1,
    });
    const { result } = await run(ctx);
    expect(result.status).toBe("pending");
    expect(submit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        request: expect.objectContaining({ model: "bria-ad-delayer", textMode: "font" }),
      }),
      { idempotencyKey: "agent:run:layers" },
    );
  });
  it.each([
    [503, "MODEL_PROVIDER_UNAVAILABLE", "Bria requires the Workflow generation runtime"],
    [402, "INSUFFICIENT_CREDITS", "Insufficient credits for this task"],
  ] as const)(
    "preserves Bria admission failure %s without submitting another task",
    async (status, code, message) => {
      const ctx = layerContext();
      ctx.userMessage = "Split the poster into editable layers using Bria AD Delayer.";
      ctx.canvasContext!.shapes = [photo];
      vi.mocked(loadQuestionCanvasContext).mockResolvedValue({
        canvasContext: ctx.canvasContext!,
        revision: 1,
      });
      submit.mockRejectedValueOnce(new GenerationTaskSubmissionError(message, status, code));
      const result = await run(ctx);
      expect(result.result).toMatchObject({
        status: "error",
        errorCode: code,
        error: message,
        resultSummary: { submissionFailed: true },
      });
      expect(submit).toHaveBeenCalledOnce();
      expect(result.events.some((event) => event.event === "action")).toBe(false);
    },
  );
  it("rechecks the requested provider after clearance before spending credits", async () => {
    const ctx = layerContext();
    ctx.userMessage = "Split the poster into editable layers using Bria AD Delayer.";
    ctx.canvasContext!.shapes = [photo];
    vi.mocked(loadQuestionCanvasContext).mockResolvedValue({
      canvasContext: ctx.canvasContext!,
      revision: 1,
    });
    ctx.ensureGenerationClearance = async () => {
      ctx.currentEditRequest = "Separate this image into editable layers";
      return true;
    };
    expect((await run(ctx)).result.errorCode).toBe("DECOMPOSITION_MODE_REQUIRED");
    expect(submit).not.toHaveBeenCalled();
  });
  it("requires a choice among multiple images despite a model guess and honors the confirmed version", async () => {
    const ctx = layerContext();
    ctx.userMessage = "Separate into layers";
    const tool = decompose(palette.id);
    const target = await prepareImageEditTarget(tool, ctx);
    if (!("question" in target)) throw new Error("Expected an image picker");
    expect(target.question.candidates.map((choice) => choice.shapeId)).toEqual([
      photo.id,
      palette.id,
    ]);
    expect((await run(ctx, palette.id)).result.status).toBe("error");
    expect(submit).not.toHaveBeenCalled();
    ctx.referenceRecovery = undefined;
    ctx.confirmedImageTarget = { toolCallId: "layers", candidate: target.question.candidates[0] };
    vi.mocked(loadQuestionCanvasContext).mockResolvedValue({
      canvasContext: ctx.canvasContext!,
      revision: 1,
    });
    expect((await run(ctx, palette.id)).result.generationTask?.sourceShapeId).toBe(photo.id);
  });
  it("reruns the previous task's verified input even when its output is now selected and proposed", async () => {
    const ctx = repeatContext();
    vi.mocked(loadQuestionCanvasContext).mockResolvedValue({
      canvasContext: ctx.canvasContext!,
      revision: 1,
    });
    expect((await run(ctx, palette.id)).result.generationTask?.sourceShapeId).toBe(photo.id);
    expect(loadDecompositionSource).toHaveBeenCalledWith(ctx.projectId, ctx.userId, "previous");
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ request: expect.objectContaining({ imageUrl: scene }) }),
      expect.anything(),
    );
  });
  it.each(["Yes, use Bria instead.", "Switch to Bria instead."])(
    "binds a model switch to the original source for %s",
    async (instruction) => {
      const ctx = repeatContext();
      ctx.userMessage = instruction;
      ctx.confirmedBriaChoice = undefined;
      expect(await prepareImageEditTarget(decompose(palette.id), ctx)).toMatchObject({
        tool: { input: { referenceId: photo.id } },
      });
      expect(loadDecompositionSource).toHaveBeenCalledWith(ctx.projectId, ctx.userId, "previous");
    },
  );
  it("asks for the source when a switch cannot be tied to a prior task, and honors an explicitly named replacement", async () => {
    const ctx = repeatContext();
    ctx.confirmedBriaChoice = undefined;
    ctx.taskSummaries = [];
    ctx.userMessage = "Use Bria instead.";
    expect(await prepareImageEditTarget(decompose(palette.id), ctx)).toHaveProperty("question");
    ctx.taskSummaries = [
      { id: "previous", type: "image_decompose", status: "succeeded", model: "seedream-5-pro" },
    ];
    ctx.userMessage = "Use Bria instead on shape:palette.";
    expect(await prepareImageEditTarget(decompose(photo.id), ctx)).toMatchObject({
      tool: { input: { referenceId: palette.id } },
    });
  });
  it("asks for an explicit replacement when the previous source is deleted and filters history from the picker", async () => {
    const ctx = repeatContext();
    ctx.canvasContext!.shapes = [palette];
    ctx.referenceCatalog = [
      { id: "old", url: scene, label: "Old source", source: "attached", currentTurn: false },
    ];
    const resolved = await prepareImageEditTarget(decompose(palette.id), ctx);
    if (!("question" in resolved)) throw new Error("Expected explicit source replacement");
    expect(resolved.question.prompt).toContain("different image");
    expect(resolved.question.candidates.map((choice) => choice.shapeId)).toEqual([palette.id]);
    expect((await currentImageQuestionCandidates(ctx)).map((choice) => choice.url)).toEqual([
      style,
    ]);
    expect((await run(ctx, palette.id)).result.status).toBe("error");
    expect(submit).not.toHaveBeenCalled();
    ctx.referenceRecovery = undefined;
    ctx.confirmedImageTarget = { toolCallId: "layers", candidate: resolved.question.candidates[0] };
    vi.mocked(loadQuestionCanvasContext).mockResolvedValue({
      canvasContext: ctx.canvasContext!,
      revision: 2,
    });
    expect((await run(ctx, palette.id)).result.generationTask?.sourceShapeId).toBe(palette.id);
  });
  it("respects an explicitly attached replacement and keeps a new split independent of a prior source", async () => {
    const ctx = repeatContext();
    ctx.referenceCatalog = [
      {
        id: "composer:new",
        url: style,
        label: "My new source",
        source: "attached",
        currentTurn: true,
      },
    ];
    expect(await prepareImageEditTarget(decompose(), ctx)).toMatchObject({
      tool: { input: { referenceId: "composer:new" } },
    });
    ctx.confirmedBriaChoice = undefined;
    ctx.userMessage = "Separate this image into layers";
    ctx.referenceCatalog = [];
    expect(await prepareImageEditTarget(decompose(), ctx)).toMatchObject({
      tool: { input: { referenceId: palette.id } },
    });
    expect(loadDecompositionSource).not.toHaveBeenCalled();
  });
  it("blocks a replaced shape after clearance before creating a paid task", async () => {
    const ctx = layerContext();
    ctx.canvasContext!.selectedShapeIds = [photo.id];
    vi.mocked(loadQuestionCanvasContext).mockResolvedValue({
      canvasContext: { ...ctx.canvasContext!, shapes: [shape(photo.id, style)] },
      revision: 2,
    });
    expect((await run(ctx, photo.id)).result.errorCode).toBe("MODEL_EDIT_TARGET_CHANGED");
    expect(submit).not.toHaveBeenCalled();
  });
  it("uses the authorized original upload when a different canvas revision is selected", async () => {
    const ctx = layerContext();
    ctx.userMessage = "Separate my first uploaded image into layers";
    ctx.canvasContext!.selectedShapeIds = [palette.id];
    vi.mocked(projectImageUploads).mockResolvedValue([
      { id: "original", url: scene, label: "Original", createdAt: new Date(0) },
    ]);
    const { result } = await run(ctx, palette.id);
    expect(result.generationTask).toMatchObject({ operation: "decompose" });
    expect(result.generationTask).not.toHaveProperty("sourceShapeId");
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({ imageUrl: scene }),
      }),
      expect.anything(),
    );
  });
  it("refuses arbitrary URLs or a foreign project source", async () => {
    const ctx = layerContext();
    const foreign = "https://cdn.berryon.com/projects/other/private.png";
    ctx.canvasContext!.shapes = [shape("shape:foreign", foreign)];
    expect((await run(ctx, foreign)).result.status).toBe("error");
    expect(submit).not.toHaveBeenCalled();
  });
  it("does not substitute the only canvas image for a missing or historical source", async () => {
    const ctx = layerContext();
    ctx.canvasContext!.shapes = [photo];
    ctx.userMessage = "Separate the previous version into layers";
    expect(await prepareImageEditTarget(decompose(photo.id), ctx)).toHaveProperty("question");
    ctx.userMessage = "Separate into layers";
    expect(await prepareImageEditTarget(decompose("missing"), ctx)).toHaveProperty("question");
    expect(submit).not.toHaveBeenCalled();
  });
  it("stops before submission when generation clearance is unavailable", async () => {
    const ctx = layerContext();
    ctx.canvasContext!.shapes = [photo];
    ctx.ensureGenerationClearance = vi.fn(async () => false);
    expect((await run(ctx, photo.id)).result.errorCode).toBe("GENERATION_CLEARANCE_REQUIRED");
    expect(submit).not.toHaveBeenCalled();
  });
  it.each([
    ["拆图", /[？?]/u],
    ["把这张图切成九宫格", /Node Flow|节点画布|工作流/iu],
  ])(
    "stops a legacy semantic-layer call for %s and provides next steps",
    async (userMessage, directions) => {
      const ctx = layerContext();
      ctx.userMessage = userMessage;
      ctx.canvasContext!.shapes = [photo];
      const result = await prepareToolAction(decompose(photo.id), ctx);
      expect(result).toMatchObject({
        success: false,
        status: { errorCode: "DECOMPOSITION_MODE_REQUIRED" },
      });
      expect(ctx.toolResultTexts.at(-1)?.text).toMatch(directions);
      expect(submit).not.toHaveBeenCalled();
    },
  );
});
