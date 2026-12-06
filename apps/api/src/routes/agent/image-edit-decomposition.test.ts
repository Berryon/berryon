import "./image-edit-target.test-setup";

import { describe, expect, it, vi } from "vitest";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { emitPreparedToolAction, prepareToolAction } from "./emit-action";
import { loadDecompositionSource } from "./generation-task-context";
import { prepareImageEditTarget } from "./image-edit-target";
import { base, palette, photo, scene, shape, style, submit } from "./image-edit-target.test-setup";
import { loadQuestionCanvasContext } from "./question-canvas-context";
import type { EmitActionContext } from "./tool-execution";

describe("Agent image layer decomposition", () => {
  const priorTaskId = "20000000-0000-4000-a000-000000000002";
  const layerContext = (): EmitActionContext => ({
    ...base(),
    userMessage: "Separate this image into editable layers",
  });
  const decompose = (
    referenceId?: string,
    mode: string | undefined = "layers",
    sourceTaskId?: string,
  ) => ({
    name: "decompose_image",
    toolUseId: "layers",
    input: { mode, referenceId, sourceTaskId },
  });
  function repeatContext() {
    const ctx = layerContext();
    ctx.userMessage = "Why not try Bria for the text layers?";
    ctx.confirmedBriaChoice = "apply";
    ctx.taskSummaries = [
      { id: priorTaskId, type: "image_decompose", status: "succeeded", model: "seedream-5-pro" },
    ];
    ctx.canvasContext!.selectedShapeIds = [palette.id];
    vi.mocked(loadDecompositionSource).mockResolvedValue({ url: scene, shapeId: undefined });
    return ctx;
  }
  async function run(
    ctx: EmitActionContext,
    referenceId?: string,
    mode = "layers",
    sourceTaskId?: string,
  ) {
    const prepared = await prepareToolAction(decompose(referenceId, mode, sourceTaskId), ctx);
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
    expect((await run(ctx, photo.id, "editable_text")).result.status).toBe("pending");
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
      { id: priorTaskId, type: "image_decompose", status: "succeeded", model: "seedream-5-pro" },
    ];
    ctx.canvasContext!.shapes = [photo];
    const decision = await prepareToolAction(
      decompose(undefined, "editable_text", priorTaskId),
      ctx,
    );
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
      const result = await run(ctx, photo.id, "editable_text");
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
    const tool = decompose();
    const target = await prepareImageEditTarget(tool, ctx);
    if (!("question" in target)) throw new Error("Expected an image picker");
    expect(target.question.candidates.map((choice) => choice.shapeId)).toEqual([
      photo.id,
      palette.id,
    ]);
    expect((await run(ctx)).result.status).toBe("error");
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
    expect(
      (await run(ctx, undefined, "editable_text", priorTaskId)).result.generationTask
        ?.sourceShapeId,
    ).toBe(photo.id);
    expect(loadDecompositionSource).toHaveBeenCalledWith(ctx.projectId, ctx.userId, priorTaskId);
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
      expect(
        await prepareImageEditTarget(decompose(undefined, "layers", priorTaskId), ctx),
      ).toMatchObject({
        tool: { input: { referenceId: photo.id } },
      });
      expect(loadDecompositionSource).toHaveBeenCalledWith(ctx.projectId, ctx.userId, priorTaskId);
    },
  );
  it("asks for the source when a switch cannot be tied to a prior task, and honors an explicitly named replacement", async () => {
    const ctx = repeatContext();
    ctx.confirmedBriaChoice = undefined;
    ctx.taskSummaries = [];
    vi.mocked(loadDecompositionSource).mockResolvedValueOnce(undefined);
    ctx.userMessage = "Use Bria instead.";
    expect(
      await prepareImageEditTarget(decompose(undefined, "layers", priorTaskId), ctx),
    ).toHaveProperty("question");
    ctx.taskSummaries = [
      { id: priorTaskId, type: "image_decompose", status: "succeeded", model: "seedream-5-pro" },
    ];
    ctx.userMessage = "Use Bria instead on shape:palette.";
    expect(await prepareImageEditTarget(decompose(palette.id), ctx)).toMatchObject({
      tool: { input: { referenceId: palette.id } },
    });
  });
  it("asks for an explicit replacement when the previous source is deleted and filters history from the picker", async () => {
    const ctx = repeatContext();
    ctx.canvasContext!.shapes = [palette];
    ctx.referenceCatalog = [
      { id: "old", url: scene, label: "Old source", source: "attached", currentTurn: false },
    ];
    const resolved = await prepareImageEditTarget(decompose(undefined, "layers", priorTaskId), ctx);
    if (!("question" in resolved)) throw new Error("Expected explicit source replacement");
    expect(resolved.question.prompt).toContain("different image");
    expect(resolved.question.candidates.map((choice) => choice.shapeId)).toEqual([palette.id]);
    expect((await run(ctx, undefined, "editable_text", priorTaskId)).result.status).toBe("error");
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
    expect(await prepareImageEditTarget(decompose("composer:new"), ctx)).toMatchObject({
      tool: { input: { referenceId: palette.id } },
      candidates: [{ url: style }],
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
    ctx.referenceCatalog = [
      {
        id: "project-upload:original",
        url: scene,
        label: "Original",
        source: "project_upload",
        currentTurn: false,
      },
    ];
    const { result } = await run(ctx, "project-upload:original");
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
    expect(
      await prepareImageEditTarget(decompose(undefined, "layers", priorTaskId), ctx),
    ).toHaveProperty("question");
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
    ["拆图", undefined, /[？?]/u],
    ["把这张图切成九宫格", "grid", /Node Flow|节点画布|工作流/iu],
  ])(
    "stops a legacy semantic-layer call for %s and provides next steps",
    async (userMessage, mode, directions) => {
      const ctx = layerContext();
      ctx.userMessage = userMessage;
      ctx.canvasContext!.shapes = [photo];
      const result = await prepareToolAction(
        { ...decompose(photo.id), input: { referenceId: photo.id, mode } },
        ctx,
      );
      expect(result).toMatchObject({
        success: false,
        status: { errorCode: "DECOMPOSITION_MODE_REQUIRED" },
      });
      expect(ctx.toolResultTexts.at(-1)?.text).toMatch(directions);
      expect(submit).not.toHaveBeenCalled();
    },
  );
});
