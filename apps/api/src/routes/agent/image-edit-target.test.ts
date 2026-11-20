import { publicMediaAssets } from "@repo/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockServices } from "../../test/mocks";
import { emitPreparedToolAction, prepareToolAction } from "./emit-action";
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
