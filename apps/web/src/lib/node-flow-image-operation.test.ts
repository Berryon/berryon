import assert from "node:assert/strict";
import test from "node:test";
import {
  createLegacyNodeFlowDocument,
  createNodeFlowDocument,
  migrateNodeFlowDocument,
  type NodeFlowImageEdit,
  nodeFlowDocumentSchema,
  nodeFlowImageEditSchema,
} from "@repo/shared";
import fc from "fast-check";
import {
  applyNodeFlowTask,
  beginNodeFlowRun,
  createNodeFlowNode,
  createNodeFlowRun,
  restoreNodeFlowDocument,
} from "./node-flow";
import { createNodeFlowHistory } from "./node-flow-history";
import { prepareNodeFlowImageEdit } from "./node-flow-image-operation";
import { getNodeFlowDisplayMedia } from "./node-flow-result-preview";
import { getNodeFlowResultBatches, selectNodeFlowResult } from "./node-flow-results";

const projectId = crypto.randomUUID();
const imageData = "https://img.berryon.ai/source.png";
const maskData = "https://img.berryon.ai/mask.png";
const base = { projectId, imageData };
const common = { kind: "image-edit" as const, approvedMicroUsd: 100 };
const requests: NodeFlowImageEdit[] = [
  { ...common, operation: "angle", input: { ...base, horizontal: -45, vertical: 30, zoom: 5 } },
  { ...common, operation: "remove-background", input: base },
  { ...common, operation: "upscale", input: { ...base, upscaleFactor: "x2" } },
  {
    ...common,
    operation: "expand",
    input: {
      ...base,
      sourceWidth: 512,
      sourceHeight: 512,
      targetWidth: 768,
      targetHeight: 768,
      offsetX: 128,
      offsetY: 128,
    },
  },
  { ...common, operation: "repaint", input: { ...base, maskData, prompt: "flowers" } },
  { ...common, operation: "erase", input: { ...base, maskData, prompt: "remove" } },
];

test("legacy and v2 generation documents retain their meaning when edit takes are added", () => {
  fc.assert(
    fc.property(
      fc.string({ minLength: 1, maxLength: 50 }),
      fc.constantFrom(...requests),
      fc.integer({ min: 0, max: 900000 }),
      (text, request, x) => {
        const legacy = createLegacyNodeFlowDocument();
        legacy.variants.prompt = text;
        assert.equal(
          migrateNodeFlowDocument(legacy).nodes.find((n) => n.id === "variants")?.draft.prompt,
          text,
        );
        const doc = createNodeFlowDocument();
        doc.nodes.push(
          createNodeFlowNode(
            "image",
            { x, y: 0 },
            { id: "source", prompt: `draw ${text}`, media: { id: "original", url: imageData } },
          ),
        );
        const old = beginNodeFlowRun(doc, createNodeFlowRun(doc, "source", projectId));
        assert.deepEqual(
          nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(old))),
          JSON.parse(JSON.stringify(old)),
        );
        const before = structuredClone(doc);
        const { graph, run } = prepareNodeFlowImageEdit(doc, "edit", projectId, {
          sourceId: "source",
          request,
          title: "edit",
          onInsert: () => {},
        });
        const history = createNodeFlowHistory();
        history.record(doc, graph);
        const pending = nodeFlowDocumentSchema.parse(beginNodeFlowRun(graph, run));
        assert.deepEqual(pending.runs[0].request, request);
        assert.equal(history.undo(pending), pending);
        const result = {
          mediaId: crypto.randomUUID(),
          mediaType: "image" as const,
          url: "https://img.berryon.ai/output.png",
        };
        const done = nodeFlowDocumentSchema.parse(
          applyNodeFlowTask(pending, run.id, {
            id: crypto.randomUUID(),
            projectId,
            status: "succeeded",
            results: [result],
            errorMessage: null,
          }),
        );
        assert.deepEqual(doc, before);
        assert.deepEqual(done.nodes[0], doc.nodes[0]);
        assert.equal(done.edges[0].source, "source");
        assert.equal(done.edges[0].target, "edit");
        assert.equal(getNodeFlowResultBatches(done, "edit")[0].media[0].url, result.url);
        const preview = {
          ...done.nodes[1],
          resultPreview: { runId: run.id, mediaId: result.mediaId },
        };
        assert.equal(getNodeFlowDisplayMedia(done, preview)?.id, result.mediaId);
        assert.equal(
          selectNodeFlowResult(done, "edit", run.id, result.mediaId).nodes[1].media?.id,
          result.mediaId,
        );
        const undone = history.undo(done);
        assert.deepEqual(undone, doc);
        assert.deepEqual(history.redo(undone), done);
      },
    ),
    { numRuns: 40 },
  );
});
test("edit inputs reject inline sources, masks, unknown fields and invalid approvals", () => {
  for (const request of requests) {
    for (const url of ["blob:https://img.berryon.ai/abc", "data:image/png;base64,AAAA"]) {
      for (const field of ["imageData", "maskData"])
        assert.equal(
          nodeFlowImageEditSchema.safeParse({
            ...request,
            input: { ...request.input, [field]: url },
          }).success,
          false,
        );
    }
    for (const approvedMicroUsd of [-1, 1.5, undefined])
      assert.equal(
        nodeFlowImageEditSchema.safeParse({ ...request, approvedMicroUsd }).success,
        false,
      );
    assert.equal(
      nodeFlowImageEditSchema.safeParse({ ...request, input: { ...request.input, extra: true } })
        .success,
      false,
    );
  }
});

test("a preset creates an editable reference generation with one history step and a recoverable ID", () => {
  const doc = createNodeFlowDocument();
  const source = createNodeFlowNode(
    "image",
    { x: 20, y: 30 },
    { id: "ref", media: { id: "original", url: imageData } },
  );
  doc.nodes.push(source, createNodeFlowNode("image", { x: 400, y: 30 }, { id: "occupied" }));
  const image = { model: "nano-banana-3", imageSize: "2K", aspectRatio: "16:9" } as const;
  const preset = {
    sourceId: source.id,
    title: "Nine shots",
    onInsert: () => {},
    request: {
      kind: "preset",
      input: { ...base, image, prompt: "  my edited prompt  " },
      approvedMicroUsd: 62520,
    },
  } as const;
  const { graph, run } = prepareNodeFlowImageEdit(doc, "grid", projectId, preset);
  assert.equal(graph.nodes[0], source);
  assert.equal(doc.nodes.length, 2);
  assert.deepEqual(graph.nodes[2].draft, { count: 1, prompt: "my edited prompt", image });
  assert.ok(graph.nodes[2].position.x > source.position.x + 250);
  assert.ok(graph.nodes[2].position.y >= 280);
  assert.equal(graph.edges[0].source, source.id);
  assert.equal(graph.edges[0].target, "grid");
  assert.equal(run.request.kind, "image");
  assert.deepEqual(run.request.input.referenceImages, [imageData]);
  assert.equal(run.request.input.prompt, "my edited prompt");
  assert.equal(run.request.input.numberOfImages, 1);
  const history = createNodeFlowHistory();
  history.record(doc, graph);
  const recovered = restoreNodeFlowDocument(
    nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(beginNodeFlowRun(graph, run)))),
  );
  assert.equal(recovered.runs[0].status, "unknown");
  assert.equal(recovered.runs[0].id, run.id);
  assert.deepEqual(recovered.runs[0].request, run.request);
  assert.equal(history.undo(recovered), recovered);
  const done = applyNodeFlowTask(recovered, run.id, {
    id: crypto.randomUUID(),
    projectId,
    status: "succeeded",
    errorMessage: null,
    results: [
      { mediaId: crypto.randomUUID(), mediaType: "image", url: "https://img.berryon.ai/grid.png" },
    ],
  });
  assert.equal(done.nodes[2].media?.url, "https://img.berryon.ai/grid.png");
  assert.deepEqual(history.undo(done), doc);
  assert.throws(
    () => prepareNodeFlowImageEdit(doc, "grid", crypto.randomUUID(), preset),
    /missingReference/,
  );
  assert.throws(
    () =>
      prepareNodeFlowImageEdit(doc, "grid", projectId, { ...preset, signal: AbortSignal.abort() }),
    /runFailed/,
  );
  assert.throws(
    () =>
      prepareNodeFlowImageEdit(doc, "grid", projectId, {
        ...preset,
        request: { ...preset.request, input: { ...preset.request.input, imageData: maskData } },
      }),
    /missingReference/,
  );
});

test("video tools freeze source and references, restore duration and undo in one step", () => {
  const videoUrl = "https://cdn.berryon.ai/source.mp4";
  const base = {
    projectId,
    videoUrl,
    inputWidth: 640,
    inputHeight: 360,
    frames: 120,
    inputDuration: 5,
    prompt: "Snow",
  };
  for (const input of [
    { ...base, model: "happywan", tool: "extend", seconds: 3, resolution: "720p" },
    { ...base, model: "happywan", tool: "edit", referenceImages: [imageData], resolution: "720p" },
    { ...base, model: "fal-ai/seedvr/upscale/video", tool: "upscale", factor: 2, resolution: "2x" },
  ] satisfies import("@repo/shared").VideoToolInput[]) {
    const doc = createNodeFlowDocument();
    doc.nodes.push(
      createNodeFlowNode(
        "video",
        { x: 10, y: 20 },
        { id: "source", media: { url: videoUrl, id: "clip" } },
      ),
      createNodeFlowNode(
        "image",
        { x: 500, y: 20 },
        { id: "ref", media: { url: imageData, id: "img" } },
      ),
    );
    const { graph, run } = prepareNodeFlowImageEdit(doc, "new", projectId, {
      sourceId: "source",
      request: { kind: "video-edit", input, approvedMicroUsd: 100000 },
      title: "Result",
      onInsert: () => {},
    });
    assert.equal(graph.nodes[2].type, "video");
    assert.ok(graph.nodes[2].position.x > 10);
    assert.deepEqual(
      graph.edges.map((e) => e.source),
      input.tool === "edit" ? ["source", "ref"] : ["source"],
    );
    const history = createNodeFlowHistory();
    history.record(doc, graph);
    const pending = nodeFlowDocumentSchema.parse(beginNodeFlowRun(graph, run));
    const done = nodeFlowDocumentSchema.parse(
      applyNodeFlowTask(pending, run.id, {
        id: crypto.randomUUID(),
        projectId,
        status: "succeeded",
        errorMessage: null,
        results: [
          {
            mediaId: crypto.randomUUID(),
            mediaType: "video",
            url: "https://cdn.berryon.ai/output.mp4",
          },
        ],
      }),
    );
    assert.deepEqual(done.nodes.slice(0, 2), doc.nodes);
    assert.equal(done.nodes[2].media?.duration, input.tool === "extend" ? 3 : 5);
    assert.deepEqual(history.undo(done), doc);
    assert.deepEqual(history.redo(doc), done);
  }
});
