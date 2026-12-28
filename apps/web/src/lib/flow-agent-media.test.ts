import assert from "node:assert/strict";
import test from "node:test";
import {
  buildNodeFlowSubmission,
  createNodeFlowDocument,
  type FlowMediaEdit,
  flowMediaEditSchema,
  flowMediaOperations,
  nodeFlowDocumentSchema,
  nodeFlowImageEditSchema,
  nodeFlowVideoEditSchema,
  planNodeFlowGroupExecution,
  previewNodeFlowRequest,
  type RequestFlowMediaAction,
  VIDEO_UPSCALE_MODEL,
} from "@repo/shared";
import fc from "fast-check";
import { createInstance } from "i18next";
import { nodeFlow } from "@/locales/en/node-flow";
import { prepareFlowMedia } from "./flow-agent-media";
import { beginNodeFlowRun, createNodeFlowNode } from "./node-flow";
import { getFlowAgentNodeRevision } from "./node-flow-agent-graph";
import { prepareNodeFlowImageEdit } from "./node-flow-image-operation";
import { distanceToZoom } from "./node-flow-media-requests";

const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { nodeFlow } } });
const projectId = crypto.randomUUID();
const document = createNodeFlowDocument();
for (const type of ["image", "video", "text"] as const)
  document.nodes.push(
    createNodeFlowNode(
      type,
      { x: 0, y: 0 },
      { id: type, title: type, media: { id: type, url: `https://cdn.berryon.ai/${type}` } },
    ),
  );
const action = (edit: FlowMediaEdit): RequestFlowMediaAction => ({
  _type: "request_flow_media",
  projectId,
  runId: projectId,
  toolCallId: "edit",
  edits: [edit],
  expectedRevisions: Object.fromEntries(
    document.nodes.map((node) => [node.id, getFlowAgentNodeRevision(node)]),
  ),
});
const options: Parameters<typeof prepareFlowMedia>[2] = {
  t: i18n.getFixedT("en", "nodeFlow"),
  billingEnabled: true,
  signal: new AbortController().signal,
  dimensions: async () => ({ width: 640, height: 480 }),
  quote: async (projectId, videoUrl, tool) => {
    const source = { videoUrl, inputDuration: 3, inputWidth: 640, inputHeight: 480, frames: 72 };
    const base = { ...source, projectId, prompt: "continue" };
    const input =
      tool === "upscale"
        ? ({ ...base, tool, model: VIDEO_UPSCALE_MODEL, factor: 2, resolution: "2x" } as const)
        : tool === "edit"
          ? ({ ...base, tool, model: "happywan", resolution: "720p" } as const)
          : ({ ...base, tool, model: "happywan", resolution: "720p", seconds: 5 } as const);
    return { source, choices: [{ input, approvedMicroUsd: 5000 }] };
  },
};
test("every supported transformation freezes a priced, persistable request and refuses unsupported values", async () => {
  for (const operation of flowMediaOperations) {
    for (const nodeId of operation === "upscale"
      ? ["image", "video"]
      : ["edit", "extend"].includes(operation)
        ? ["video"]
        : ["image"]) {
      const edit = { nodeId, operation, prompt: operation === "edit" ? "change sky" : null };
      const proposal = await prepareFlowMedia(document, action(edit), options);
      assert.ok("items" in proposal, JSON.stringify(proposal));
      const { request, title } = proposal.items[0]!;
      assert.ok(request.approvedMicroUsd > 0);
      assert.equal(proposal.totalMicroUsd, request.approvedMicroUsd);
      const prepared = prepareNodeFlowImageEdit(
        { ...document, nodes: document.nodes.slice(0, 2) },
        "result",
        projectId,
        { request, title, sourceId: nodeId, onInsert: () => {} },
      );
      nodeFlowDocumentSchema.parse(beginNodeFlowRun(prepared.graph, prepared.run));
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            factor: fc.constantFrom(null, 1, 1.5, 2, 3, 4, 10),
            seconds: fc.constantFrom(null, 5, 7),
            horizontal: fc.constantFrom(null, -200, 45),
            aspectRatio: fc.constantFrom(null, "16:9", "invalid"),
          }),
          async (params) => {
            const result = await prepareFlowMedia(
              document,
              action({ ...edit, ...params }),
              options,
            );
            if ("error" in result) {
              assert.match(result.error, /Supported:/);
              return;
            }
            const { request } = result.items[0]!;
            assert.ok(request.approvedMicroUsd > 0);
            if (request.kind === "video-edit") nodeFlowVideoEditSchema.parse(request);
            if (request.kind === "image-edit") nodeFlowImageEditSchema.parse(request);
          },
        ),
        { numRuns: 25 },
      );
    }
  }
});
test("rejects a wrong type, missing media, and a swapped result even when the title stayed the same", async () => {
  const original = action({ operation: "remove-background", nodeId: "image" });
  const image = document.nodes[0]!;
  for (const source of [
    { ...image, type: "text" as const },
    { ...image, media: null },
    { ...image, media: { id: "b", url: "https://cdn.berryon.ai/new.png" } },
  ]) {
    const request =
      source.type === "text" ? action({ nodeId: "text", operation: "upscale" }) : original;
    assert.ok(
      "error" in
        (await prepareFlowMedia(
          { ...document, nodes: [source, document.nodes[2]!] },
          request,
          options,
        )),
    );
  }
});

test("an interrupted image probe cannot produce a late budget approval", async () => {
  const controller = new AbortController();
  const pending = prepareFlowMedia(
    document,
    action({ nodeId: "image", operation: "remove-background" }),
    { ...options, signal: controller.signal, dimensions: () => new Promise(() => {}) },
  );
  controller.abort();
  assert.ok("error" in (await pending));
});

test("camera distance maps near, normal and far to the fal zoom range", () => {
  assert.deepEqual([50, 75, 100, 150, 200].map(distanceToZoom), [10, 7.5, 5, 2.5, 0]);
});
test("an approved camera edit round-trips through the shared server planner", async () => {
  const edit = { operation: "angle", nodeId: "image", horizontal: -45, vertical: 30 } as const;
  for (const vertical of [-31, 91]) {
    assert.equal(flowMediaEditSchema.safeParse({ ...edit, vertical }).success, false);
    assert.ok(
      "error" in (await prepareFlowMedia(document, action({ ...edit, vertical }), options)),
    );
  }
  const proposal = await prepareFlowMedia(document, action(edit), options);
  assert.ok("items" in proposal);
  const { request, title } = proposal.items[0];
  assert.deepEqual(request, {
    kind: "image-edit",
    operation: "angle",
    approvedMicroUsd: 42000,
    input: {
      projectId,
      imageData: document.nodes[0].media?.url,
      horizontal: -45,
      vertical: 30,
      zoom: 5,
    },
  });
  const { graph, run } = prepareNodeFlowImageEdit(
    { ...document, nodes: document.nodes.slice(0, 1) },
    "angle",
    projectId,
    {
      sourceId: "image",
      title,
      request,
      onInsert: () => {},
    },
  );
  const doc = nodeFlowDocumentSchema.parse(beginNodeFlowRun(graph, run));
  doc.runs[0].status = "failed";
  const target = doc.nodes.find((n) => n.id === "angle")!;
  const plan = planNodeFlowGroupExecution(doc, { id: "rerun", title: "Angle", nodeIds: ["angle"] });
  assert.ok(plan);
  assert.equal(plan.canRun, true, JSON.stringify(plan.reasons));
  assert.equal(plan.totalMicroUsd, 42000);
  assert.equal(previewNodeFlowRequest(doc, target).microUsd, 42000);
  assert.deepEqual(
    buildNodeFlowSubmission(doc, "angle", projectId, crypto.randomUUID()).request,
    request,
  );
  assert.deepEqual(
    buildNodeFlowSubmission(doc, "angle", projectId, crypto.randomUUID(), false).request,
    { ...request, approvedMicroUsd: 0 },
  );
  assert.deepEqual(
    prepareNodeFlowImageEdit(doc, "angle", projectId, { retryId: run.id }).run.request,
    request,
  );
  doc.edges = [];
  assert.throws(
    () => buildNodeFlowSubmission(doc, "angle", projectId, crypto.randomUUID()),
    /missingReference/,
  );
});
