import "./image-edit-target.test-setup";

import { mediaKeyFromUrl, publicMediaAssets } from "@repo/shared";
import { describe, expect, it, vi } from "vitest";
import { loadLogoCompositions } from "../../lib/composition-provenance";
import { loadConversationImageRevisions } from "./conversation-image-revisions";
import { emitPreparedToolAction, prepareToolAction } from "./emit-action";
import {
  currentImageQuestionCandidates,
  prepareImageEditTarget,
  revalidateImageQuestionAnswer,
} from "./image-edit-target";
import { base, palette, photo, scene, shape, style, submit } from "./image-edit-target.test-setup";
import { loadQuestionCanvasContext } from "./question-canvas-context";

const generate = (input: Record<string, unknown> = {}) => ({
  name: "generate_image",
  toolUseId: "edit",
  input: { prompt: "Black and white", ...input },
});
function pinOn(target: typeof photo, number = 1) {
  return {
    id: `pin-${number}`,
    number,
    image: { url: target.props.assetUrl, shapeId: target.id },
    x: 0.28,
    y: 0.71,
    note: `change object on ${target.id}`,
    source: {
      resourceKey: new URL(target.props.assetUrl).pathname.slice(1),
      contentHash: "a".repeat(64),
      width: 1600,
      height: 2000,
    },
  };
}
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
  function revisionContext(message: string) {
    const ctx = base();
    const revisions = [photo, palette].map((shape, index) => ({
      id: `generation:round:${index + 1}`,
      url: shape.props.assetUrl,
      revision: {
        alias: `R${index + 1} of square`,
        format: "square" as const,
        round: index + 1,
        outputIndex: 0,
        head: index === 1,
        family: "logo",
      },
    }));
    ctx.userMessage = message;
    ctx.canvasContext!.selectedShapeIds = [palette.id];
    ctx.referenceCatalog = revisions.map((r) => ({
      ...r,
      label: r.revision.alias,
      currentTurn: false,
      source: "generated_result",
    }));
    vi.mocked(loadConversationImageRevisions).mockResolvedValue(revisions);
    vi.mocked(loadQuestionCanvasContext).mockResolvedValue({
      canvasContext: ctx.canvasContext!,
      revision: 1,
    });
    return ctx;
  }
  it.each([
    [
      "菜单",
      "这张菜单保留现在的菜名、价格和排版，颜色用回第一版的就好。",
      "只借第一版的字体，其他沿用这版菜单。",
      "就改第一版菜单，把价格都放大。",
    ],
    [
      "book cover",
      "Keep the current cover, bring back the v1 lettering.",
      "Give this cover the first draft’s type treatment.",
      "Discard this cover and edit v1 directly.",
    ],
    [
      "护肤包装",
      "瓶身沿用当前设计，触感参考第一版。",
      "只取初稿的磨砂效果，标签还是现在的。",
      "打开初稿，把那版瓶子上的净含量放大。",
    ],
    [
      "UI card",
      "Use the current UI card with the first draft’s elevation.",
      "Bring the original shadow back under this card.",
      "Start on the first card itself and increase its padding.",
    ],
    [
      "studio portrait",
      "Keep this crop and bring back the lighting from v1.",
      "Light this portrait like the first sitting.",
      "Retouch the first portrait directly, preserving its crop.",
    ],
  ])("binds two partial restorations and a rollback for %s", async (_, first, second, rollback) => {
    // R1 remains a live canvas object. R2 and R3 belong to the same branch.
    const ctx = revisionContext("");
    const third = shape(
      "shape:current",
      publicMediaAssets["/background-remover/portrait-cutout.webp"]!.url,
    );
    ctx.canvasContext!.shapes.push(third);
    ctx.canvasContext!.selectedShapeIds = [third.id];
    const secondRef = ctx.referenceCatalog![1];
    secondRef.revision!.head = false;
    ctx.referenceCatalog!.push({
      ...secondRef,
      id: "generation:round:3",
      url: third.props.assetUrl,
      revision: {
        ...secondRef.revision!,
        alias: "R3 of square",
        round: 3,
        sourceRound: 2,
        head: true,
      },
    });
    for (const message of [first, second, rollback]) {
      ctx.userMessage = message;
      const restoring = message !== rollback;
      const base = restoring ? third : photo;
      const refs = restoring ? [third.id, photo.id] : [photo.id];
      expect(
        await prepareImageEditTarget(
          generate({ baseReferenceId: base.id, referenceIds: refs }),
          ctx,
        ),
      ).toMatchObject({
        tool: {
          input: {
            referenceIds: refs,
            preserveReferenceId: base.id,
            supersedesShapeIds: [base.id],
          },
        },
        candidates: refs.map((shapeId) => ({ shapeId })),
      });
    }
  });
  it("keeps the ordered revision slots of older tool calls and resolves an archived base", async () => {
    const ctx = revisionContext("这版菜单颜色用回第一版");
    expect(
      await prepareImageEditTarget(generate({ referenceIds: [palette.id, photo.id] }), ctx),
    ).toMatchObject({
      tool: { input: { referenceIds: [palette.id, photo.id], preserveReferenceId: palette.id } },
    });
    ctx.canvasContext!.shapes = [palette];
    ctx.userMessage = "Edit the first draft";
    const id = ctx.referenceCatalog![0].id;
    expect(await prepareImageEditTarget(generate({ referenceIds: [id] }), ctx)).toMatchObject({
      tool: { input: { referenceIds: [id], supersedesShapeIds: [] } },
      candidates: [{ url: scene }],
    });
  });
  it.each([
    {},
    { baseReferenceId: "missing", referenceIds: [photo.id] },
    { baseReferenceId: photo.id, referenceIds: [palette.id] },
  ])("asks before submitting with an absent or conflicting revision choice (%j)", async (input) => {
    const ctx = revisionContext("Edit the draft with the older typography.");
    expect(await prepareImageEditTarget(generate(input), ctx)).toHaveProperty(
      "question.kind",
      "image",
    );
    const prepared = await prepareToolAction(generate(input), ctx);
    if (!prepared.success) throw new Error("expected valid tool schema");
    expect((await emitPreparedToolAction(prepared.action, { writeSSE: vi.fn() }, ctx)).status).toBe(
      "error",
    );
    expect(submit).not.toHaveBeenCalled();
  });
  it("asks when a canvas contains a revision head and another plausible image", async () => {
    const ctx = revisionContext("Edit this image.");
    ctx.referenceCatalog = ctx.referenceCatalog!.slice(1);
    ctx.canvasContext!.selectedShapeIds = [];
    expect(await prepareImageEditTarget(generate(), ctx)).toHaveProperty("question.kind", "image");
  });
  it("blocks an unavailable supporting slot before generation", async () => {
    const ctx = revisionContext("Keep this layout and borrow the lighting from v1.");
    expect(
      await prepareImageEditTarget(
        generate({
          baseReferenceId: palette.id,
          referenceIds: [palette.id, "removed"],
        }),
        ctx,
      ),
    ).toHaveProperty("error");
    expect(submit).not.toHaveBeenCalled();
  });
  it("asks for the canvas copy when a generation ID matches two live shapes", async () => {
    const ctx = revisionContext("Use the first square cover as the base.");
    const copy = shape("shape:copy", scene);
    ctx.canvasContext!.shapes.push(copy);
    const id = ctx.referenceCatalog![0].id;
    const ambiguous = generate({ baseReferenceId: id, referenceIds: [id, palette.id] });
    const result = await prepareImageEditTarget(ambiguous, ctx);
    if (!("question" in result)) throw new Error("Expected a choice of canvas copies");
    const selected = result.question.candidates.find((candidate) => candidate.shapeId === copy.id)!;
    expect(await prepareImageEditTarget(ambiguous, ctx, selected)).toMatchObject({
      confirmed: true,
      tool: {
        input: {
          baseReferenceId: copy.id,
          referenceIds: [copy.id, palette.id],
          supersedesShapeIds: [copy.id],
        },
      },
    });
  });
  it.each(["Change R1's color to blue", "把第一版的配色改成蓝色"])(
    "persists the explicitly named historical edit base for %s",
    async (message) => {
      const ctx = revisionContext(message);
      const prepared = await prepareToolAction(
        generate({ referenceIds: [photo.id], baseReferenceId: photo.id, aspectRatio: "1:1" }),
        ctx,
      );
      if (!prepared.success) throw new Error("Expected a valid generation");
      expect(
        (await emitPreparedToolAction(prepared.action, { writeSSE: vi.fn() }, ctx)).status,
      ).toBe("pending");
      expect(submit).toHaveBeenCalledWith(
        expect.objectContaining({
          request: expect.objectContaining({ referenceImages: [scene] }),
          metadata: expect.objectContaining({
            agentArtifact: { editBaseUrl: scene, supersedesShapeIds: [photo.id] },
          }),
        }),
        expect.anything(),
      );
    },
  );
  it.each([
    "Use only the palette from R1 to create a new logo",
    "只借用第一版的配色，设计一个新标志",
  ])("submits only the requested sample with no edit provenance for %s", async (message) => {
    const ctx = revisionContext(message);
    const prepared = await prepareToolAction(
      generate({
        referenceIds: [photo.id],
        baseReferenceId: null,
        prompt: "Create a new mark using only the palette from image 1.",
      }),
      ctx,
    );
    if (!prepared.success) throw new Error("Expected a valid generation");
    expect((await emitPreparedToolAction(prepared.action, { writeSSE: vi.fn() }, ctx)).status).toBe(
      "pending",
    );
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          referenceImages: [scene],
          prompt: expect.stringContaining("only the palette from image 1"),
        }),
        metadata: expect.not.objectContaining({ agentArtifact: expect.anything() }),
      }),
      expect.anything(),
    );
  });
  it.each([true, false])(
    "keeps public revision and pin roles aligned with the provider's clean artwork (edit=%s)",
    async (edit) => {
      const message = edit
        ? "Edit R2 using only the color from R1"
        : "Use only the palette from R1 to create a new logo";
      const ctx = revisionContext(message);
      ctx.imagePins = { carried: false, pins: [pinOn(palette), pinOn(photo, 2)] };
      const logoUrl = publicMediaAssets["/background-remover/portrait-cutout.webp"]!.url;
      const logo = {
        logoUrl,
        anchor: "bottom-left" as const,
        widthFraction: 0.2,
        marginFraction: 0.04,
      };
      const clean = (url: string) =>
        `https://cdn.berryon.ai/generation-prepared/clean/${new URL(url).pathname.split("/").at(-1)}`;
      vi.mocked(loadLogoCompositions).mockResolvedValueOnce(
        [style, scene].map((url) => ({
          key: mediaKeyFromUrl(url)!,
          baseUrl: clean(url),
          baseKey: mediaKeyFromUrl(clean(url))!,
          logo,
        })),
      );
      const action = await prepareToolAction(
        generate({
          baseReferenceId: edit ? palette.id : null,
          referenceIds: edit ? [palette.id, photo.id] : [photo.id],
          aspectRatio: "1:1",
          prompt: edit
            ? "Keep image 1, borrow only the color from image 2."
            : "Use only the color from image 1.",
        }),
        ctx,
      );
      if (!action.success) throw new Error("Expected valid generation");
      expect((await emitPreparedToolAction(action.action, { writeSSE: vi.fn() }, ctx)).status).toBe(
        "pending",
      );
      const request = submit.mock.lastCall![0].request;
      expect(request.prompt).toContain("Add no new lettering.");
      if (edit) {
        expect(request.referenceImages).toEqual([clean(style), clean(scene)]);
        expect(request.prompt).toContain("only the color from image 2");
        expect(request.prompt).toContain("change object on shape:palette");
        expect(request.prompt).not.toContain("change object on shape:photo");
        expect(submit).toHaveBeenCalledWith(
          expect.objectContaining({
            metadata: expect.objectContaining({
              exactLogo: logo,
              agentArtifact: { editBaseUrl: style, supersedesShapeIds: [palette.id] },
            }),
          }),
          expect.anything(),
        );
      } else {
        expect(request.referenceImages).toEqual([clean(scene)]);
        expect(request.prompt).toContain("only the color from image 1");
        expect(request.prompt).not.toContain("Pinned edit locations");
        expect(submit).toHaveBeenCalledWith(
          expect.objectContaining({
            metadata: {
              agent: { runId: "run", toolCallId: "edit", toolName: "generate_image" },
              displayPrompt: "Use only the color from image 1.",
            },
          }),
          expect.anything(),
        );
      }
    },
  );
  it("uses an explicitly named source format over a selected newer banner", async () => {
    const ctx = revisionContext("Reframe the square as a portrait");
    const [square, banner] = ctx.referenceCatalog!;
    square.revision = { ...square.revision!, head: true, aspectRatio: "1:1" };
    banner.revision = { ...banner.revision!, format: "landscape", aspectRatio: "16:9" };
    expect(
      await prepareImageEditTarget(
        generate({ referenceIds: [square.id], baseReferenceId: square.id }),
        ctx,
      ),
    ).toMatchObject({
      tool: {
        input: {
          referenceIds: [photo.id],
          preserveReferenceId: photo.id,
          supersedesShapeIds: [photo.id],
        },
      },
    });
    ctx.userMessage = "Edit the 4:3 version";
    expect(await prepareImageEditTarget(generate(), ctx)).toHaveProperty("question");
  });
  it("uses the sole current image for an ordinary edit when every revision is historical", async () => {
    const ctx = revisionContext("Edit this photo");
    ctx.referenceCatalog = ctx.referenceCatalog!.slice(0, 1);
    ctx.canvasContext!.shapes = [palette];
    ctx.canvasContext!.selectedShapeIds = [];
    expect(
      await prepareImageEditTarget(
        generate({ baseReferenceId: palette.id, referenceIds: [palette.id] }),
        ctx,
      ),
    ).toMatchObject({
      tool: { input: { referenceIds: [palette.id] } },
    });
    ctx.userMessage = "Edit R3";
    expect(await prepareImageEditTarget(generate(), ctx)).toHaveProperty("question");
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
    expect(
      await prepareImageEditTarget(
        generate({ baseReferenceId: photo.id, referenceIds: [photo.id] }),
        ctx,
      ),
    ).toMatchObject({
      tool: { input: { referenceIds: [photo.id] } },
    });
    ctx.userMessage = "Generate an independent poster about climate change";
    expect(await prepareImageEditTarget(generate(), ctx)).toEqual({ tool: generate() });
  });
  it("binds an explicitly recalled pin to its own image and respects a deliberate change of target", async () => {
    const ctx = base();
    ctx.userMessage = "画一个蓝色小圆点";
    ctx.imagePins = { carried: false, pins: [pinOn(palette)] };
    expect(await prepareImageEditTarget(generate({ referenceIds: [photo.id] }), ctx)).toMatchObject(
      { tool: { input: { referenceIds: [palette.id] } } },
    );
    ctx.imagePins = { carried: true, pins: [pinOn(palette)] };
    ctx.userMessage = "Edit the spot I pinned to blue";
    expect(
      await prepareImageEditTarget(
        generate({ baseReferenceId: palette.id, referenceIds: [palette.id] }),
        ctx,
      ),
    ).toMatchObject({
      tool: { input: { referenceIds: [palette.id] } },
    });
    ctx.canvasContext!.selectedShapeIds = [photo.id];
    expect(
      await prepareImageEditTarget(
        generate({ baseReferenceId: palette.id, referenceIds: [palette.id] }),
        ctx,
      ),
    ).toMatchObject({
      tool: { input: { referenceIds: [palette.id] } },
    });
    ctx.userMessage = "Edit the selected image instead of the spot I pinned.";
    expect(
      await prepareImageEditTarget(
        generate({ baseReferenceId: photo.id, referenceIds: [photo.id] }),
        ctx,
      ),
    ).toMatchObject({
      tool: { input: { referenceIds: [photo.id] } },
    });
  });
  it("submits each requested pinned base with only its own locations, including duplicate-URL shapes", async () => {
    const ctx = base();
    const copy = shape("shape:copy", scene);
    ctx.canvasContext!.shapes.push(copy);
    ctx.imagePins = { carried: false, pins: [pinOn(photo), pinOn(copy, 2), pinOn(palette, 3)] };
    vi.mocked(loadQuestionCanvasContext).mockResolvedValue({
      canvasContext: ctx.canvasContext!,
      revision: 1,
    });
    for (const [index, source] of [copy, photo, palette].entries()) {
      const tool = { ...generate({ referenceIds: [source.id] }), toolUseId: `edit-${index}` };
      const planned = await prepareToolAction(tool, ctx);
      if (!planned.success) throw new Error("Expected valid edit");
      expect(
        (await emitPreparedToolAction(planned.action, { writeSSE: vi.fn() }, ctx)).status,
      ).toBe("pending");
      const request = submit.mock.lastCall![0].request;
      expect(request.referenceImages).toEqual([source.props.assetUrl]);
      expect(request.prompt).toContain(`change object on ${source.id}`);
      for (const other of [photo, copy, palette].filter((item) => item.id !== source.id))
        expect(request.prompt).not.toContain(`change object on ${other.id}`);
    }
    expect(await prepareImageEditTarget(generate(), ctx)).toHaveProperty("question");
    expect(
      await prepareImageEditTarget(generate({ referenceIds: [photo.id, copy.id] }), ctx),
    ).toHaveProperty("question");
    expect(
      await prepareImageEditTarget(
        generate({ referenceIds: [photo.id, copy.id], preserveReferenceId: copy.id }),
        ctx,
      ),
    ).toHaveProperty("question");
    expect(
      await prepareImageEditTarget(
        generate({ referenceIds: [copy.id, palette.id], preserveReferenceId: copy.id }),
        ctx,
      ),
    ).toMatchObject({
      tool: { input: { referenceIds: [copy.id, palette.id], preserveReferenceId: copy.id } },
    });
  });
  it("binds a numbered follow-up to the referenced pin even when another pinned image is selected", async () => {
    const ctx = base();
    ctx.imagePins = { carried: true, pins: [pinOn(photo), pinOn(palette, 2)] };
    ctx.canvasContext!.selectedShapeIds = [photo.id];
    ctx.userMessage = "Change the object at pin 2";
    expect(
      await prepareImageEditTarget(
        generate({ baseReferenceId: palette.id, referenceIds: [palette.id] }),
        ctx,
      ),
    ).toMatchObject({ tool: { input: { referenceIds: [palette.id] } } });
    expect(
      await prepareImageEditTarget(
        generate({ baseReferenceId: "missing", referenceIds: ["missing"] }),
        ctx,
      ),
    ).toHaveProperty("question");
  });
  it.each([
    ["Edit the spot I pinned to blue", true],
    ["Edit the title; leave that area unchanged", false],
    ["Edit the title but leave the pinned area unchanged", false],
  ])(
    "carries only applicable coordinates when dispatching %s",
    async (message, receivesLocation) => {
      const ctx = base();
      ctx.userMessage = message;
      ctx.canvasContext!.selectedShapeIds = [photo.id];
      ctx.imagePins = { carried: true, pins: [pinOn(photo)] };
      vi.mocked(loadQuestionCanvasContext).mockResolvedValue({
        canvasContext: ctx.canvasContext!,
        revision: 1,
      });
      const planned = await prepareToolAction(generate({ referenceIds: [photo.id] }), ctx);
      if (!planned.success) throw new Error("Expected valid edit");
      expect(
        (await emitPreparedToolAction(planned.action, { writeSSE: vi.fn() }, ctx)).status,
      ).toBe("pending");
      const prompt = submit.mock.lastCall![0].request.prompt!;
      expect(prompt.includes("Pinned edit locations")).toBe(receivesLocation);
      expect(prompt).not.toContain("change object on");
    },
  );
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
  it("keeps the selected subject first and an explicitly attached color reference second in declared role order", async () => {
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
        baseReferenceId: photo.id,
        referenceIds: [photo.id, "composer:palette"],
        preserveReferenceId: photo.id,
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
    ctx.referenceCatalog = [
      {
        id: "project-upload:old",
        url: scene,
        label: "Original",
        source: "project_upload",
        currentTurn: false,
        uploadedAt: new Date(0).toISOString(),
      },
    ];
    const original = "project-upload:old";
    expect(
      await prepareImageEditTarget(
        generate({ baseReferenceId: original, referenceIds: [original] }),
        ctx,
      ),
    ).toMatchObject({ tool: { input: { referenceIds: [original] } } });
  });
  it("deduplicates image question candidates by normalized URL, preferring live canvas shapes and binding the user pick", async () => {
    const ctx = base();
    const extraUrl = Object.values(publicMediaAssets).find(
      (asset) => asset.url !== scene && asset.url !== style,
    )!.url;
    ctx.referenceCatalog = [
      {
        id: "generation:photo:0",
        source: "generated_result",
        label: "Generated photo",
        url: photo.props.assetUrl,
        currentTurn: false,
      },
      {
        id: "generation:palette:0",
        source: "generated_result",
        label: "Generated palette",
        url: palette.props.assetUrl,
        currentTurn: false,
      },
      {
        id: "generation:extra:0",
        source: "generated_result",
        label: "Catalog-only extra",
        url: extraUrl,
        currentTurn: false,
      },
      {
        id: "generation:extra:duplicate",
        source: "generated_result",
        label: "Catalog-only extra duplicate",
        url: extraUrl,
        currentTurn: false,
      },
    ];
    const tool = generate({
      referenceIds: ["generation:palette:0"],
      preserveReferenceId: "generation:palette:0",
    });

    const result = await prepareImageEditTarget(tool, ctx);
    if (!("question" in result)) throw new Error("Expected an image question");
    const candidates = result.question.candidates;
    expect(candidates).toHaveLength(3);
    expect(new Set(candidates.map((candidate) => mediaKeyFromUrl(candidate.url))).size).toBe(3);
    expect(candidates.find((c) => c.url === photo.props.assetUrl)?.shapeId).toBe(photo.id);
    expect(candidates.find((c) => c.url === palette.props.assetUrl)?.shapeId).toBe(palette.id);
    expect(candidates.find((c) => c.url === extraUrl)?.shapeId).toBeUndefined();

    const currentCandidates = await currentImageQuestionCandidates(ctx);
    expect(currentCandidates).toEqual(candidates);

    const chosen = candidates.find((candidate) => candidate.shapeId === photo.id)!;
    expect(await revalidateImageQuestionAnswer(chosen, ctx)).toBe(true);
    expect(await prepareImageEditTarget(tool, ctx, chosen)).toMatchObject({
      confirmed: true,
      tool: {
        input: {
          referenceIds: [photo.id],
          preserveReferenceId: photo.id,
        },
      },
    });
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
