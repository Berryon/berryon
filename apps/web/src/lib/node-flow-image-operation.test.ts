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
