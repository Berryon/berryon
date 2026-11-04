import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type FlowTemplatePayload,
  flowTemplatePayloadSchema,
  type NodeFlowDocument,
  type NodeFlowMedia,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { nodeFlow as nodeFlowEn } from "../locales/en/node-flow";
import { nodeFlow as nodeFlowZh } from "../locales/zh-CN/node-flow";
import { createNodeFlowNode, createNodeFlowRun } from "./node-flow.ts";
import {
  applyNodeFlowTemplate,
  extractNodeFlowTemplate,
  getNodeFlowTemplateApplyErrorKey,
  NodeFlowTemplateDocumentTooLargeError,
  resolveNodeFlowTemplateTargetIds,
} from "./node-flow-template.ts";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

function imageNode(
  id: string,
  x: number,
  y: number,
  extras: Partial<NodeFlowNode> = {},
): NodeFlowNode {
  const node = createNodeFlowNode("image", { x, y }, { id, prompt: `Prompt ${id}` });
  return { ...node, title: `Title ${id}`, ...extras };
}

function mediaFor(mediaId: string): NodeFlowMedia {
  return { id: mediaId, url: `https://img.berryon.art/${mediaId}.png` };
}

function makeDocument({
  nodes = [],
  edges = [],
  runs = [],
}: {
  nodes?: NodeFlowNode[];
  edges?: NodeFlowDocument["edges"];
  runs?: NodeFlowRunRecord[];
} = {}): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  document.edges.push(...edges);
  document.runs.push(...runs);
  return document;
}

function runFor(
  document: NodeFlowDocument,
  nodeId: string,
  overrides: Partial<NodeFlowRunRecord> = {},
): NodeFlowRunRecord {
  return { ...createNodeFlowRun(document, nodeId, PROJECT_ID), status: "succeeded", ...overrides };
}

function expectThrow(run: () => unknown, message: RegExp) {
  assert.throws(run, message);
}

test("extract rejects an empty or entirely unknown selection", () => {
  const document = makeDocument({ nodes: [imageNode("a", 0, 0)] });
  expectThrow(() => extractNodeFlowTemplate(document, []), /Select nodes first/);
  expectThrow(
    () => extractNodeFlowTemplate(document, ["missing", "also-missing"]),
    /Select nodes first/,
  );
});

test("extract enforces node, edge, run and serialized-byte limits", () => {
  const manyNodes = makeDocument({
    nodes: Array.from({ length: 51 }, (_, index) => imageNode(`n${index}`, index, 0)),
  });
  expectThrow(
    () =>
      extractNodeFlowTemplate(
        manyNodes,
        manyNodes.nodes.map((node) => node.id),
      ),
    /Template is too large/,
  );

  const edgeNodes = Array.from({ length: 50 }, (_, index) => imageNode(`e${index}`, index, 0));
  const denseEdges: NodeFlowDocument["edges"] = [];
  outer: for (let source = 0; source < edgeNodes.length; source += 1) {
    for (let target = source + 1; target < edgeNodes.length; target += 1) {
      denseEdges.push({
        id: `edge-${denseEdges.length}`,
        source: `e${source}`,
        target: `e${target}`,
      });
      if (denseEdges.length === 101) break outer;
    }
  }
  const denseDocument = makeDocument({ nodes: edgeNodes, edges: denseEdges });
  expectThrow(
    () =>
      extractNodeFlowTemplate(
        denseDocument,
        edgeNodes.map((node) => node.id),
      ),
    /Template is too large/,
  );

  const bigDocument = makeDocument({
    nodes: Array.from({ length: 20 }, (_, index) =>
      imageNode(`big${index}`, index, 0, {
        draft: { prompt: "x".repeat(12_000), count: 1 },
      }),
    ),
  });
  expectThrow(
    () =>
      extractNodeFlowTemplate(
        bigDocument,
        bigDocument.nodes.map((node) => node.id),
      ),
    /Template is too large/,
  );

  const runOwner = imageNode("owner", 0, 0);
  const runDocument = makeDocument({ nodes: [runOwner] });
  const templateRun = runFor(runDocument, "owner");
  runDocument.runs = Array.from({ length: 101 }, (_, index) => ({
    ...structuredClone(templateRun),
    id: crypto.randomUUID(),
    nodeId: "owner",
    ...(index === 0 ? {} : {}),
  }));
  expectThrow(() => extractNodeFlowTemplate(runDocument, ["owner"]), /Template is too large/);
});

test("extract normalizes positions to a zero bounding-box corner and keeps node fields", () => {
  const document = makeDocument({
    nodes: [
      imageNode("a", 100, 50, {
        title: "Pinned",
        pin: { color: "blue" },
        size: { width: 200, height: 120 },
      }),
      imageNode("b", 300, 250),
    ],
  });
  const snapshot = structuredClone(document);
  const payload = extractNodeFlowTemplate(document, ["b", "a"]);
  assert.deepEqual(
    payload.nodes.map((node) => [node.id, node.position.x, node.position.y]),
    [
      ["a", 0, 0],
      ["b", 200, 200],
    ],
  );
  assert.equal(payload.nodes[0]?.title, "Pinned");
  assert.deepEqual(payload.nodes[0]?.pin, { color: "blue" });
  assert.deepEqual(payload.nodes[0]?.size, { width: 200, height: 120 });
  assert.deepEqual(document, snapshot);
  assert.equal(flowTemplatePayloadSchema.safeParse(payload).success, true);
  payload.nodes[0]!.title = "Mutated";
  assert.equal(document.nodes[0]?.title, "Pinned");
});

test("extract keeps only internal edges in document order with their ids and order", () => {
  const nodes = ["a", "b", "c", "d"].map((id, index) => imageNode(id, index * 100, 0));
  const document = makeDocument({
    nodes,
    edges: [
      { id: "keep-1", source: "a", target: "b", order: 3 },
      { id: "keep-2", source: "b", target: "c" },
      { id: "drop-out", source: "c", target: "d" },
      { id: "drop-in", source: "d", target: "a" },
      { id: "drop-both", source: "x", target: "y" },
    ],
  });
  const payload = extractNodeFlowTemplate(document, ["a", "b", "c"]);
  assert.deepEqual(payload.edges, [
    { id: "keep-1", source: "a", target: "b", order: 3 },
    { id: "keep-2", source: "b", target: "c" },
  ]);
});

test("extract includes selected-node runs and cleans dangling node references", () => {
  const nodeA = imageNode("a", 0, 0);
  const nodeB = imageNode("b", 100, 0);
  const nodeC = imageNode("c", 200, 0);
  const document = makeDocument({ nodes: [nodeA, nodeB, nodeC] });

  const runA = runFor(document, "a");
  const runB = runFor(document, "c");
  document.runs = [runA, runB];
  const resultA = {
    mediaId: crypto.randomUUID(),
    url: `https://img.berryon.art/${crypto.randomUUID()}.png`,
    mediaType: "image" as const,
  };
  const resultB = {
    mediaId: crypto.randomUUID(),
    url: `https://img.berryon.art/${crypto.randomUUID()}.png`,
    mediaType: "image" as const,
  };
  runA.results = [resultA];
  runB.results = [resultB];
  nodeA.media = mediaFor(resultA.mediaId);
  nodeA.media.url = resultA.url;
  nodeA.origin = { runId: runA.id, mediaId: resultA.mediaId };
  nodeA.resultHistory = [
    { runId: runA.id, mediaIds: [resultA.mediaId] },
    { runId: runB.id, mediaIds: [resultB.mediaId] },
  ];
  nodeA.resultPreview = { runId: runB.id, mediaId: resultB.mediaId };
  nodeA.draft.promptParts = [
    { type: "text", text: "keep text" },
    { type: "reference", nodeId: "b" },
    { type: "reference", nodeId: "c" },
  ];
  nodeB.origin = { runId: runB.id, mediaId: resultB.mediaId };
  nodeB.resultHistory = [{ runId: runB.id, mediaIds: [resultB.mediaId] }];
  nodeB.resultPreview = { runId: runB.id, mediaId: resultB.mediaId };

  const snapshot = structuredClone(document);
  const payload = extractNodeFlowTemplate(document, ["a", "b"]);

  assert.deepEqual(
    payload.runs.map((run) => run.id),
    [runA.id],
  );
  const [extractedA, extractedB] = payload.nodes;
  assert.deepEqual(extractedA?.resultHistory, [{ runId: runA.id, mediaIds: [resultA.mediaId] }]);
  assert.equal(extractedA?.resultPreview, undefined);
  assert.deepEqual(extractedA?.origin, { runId: runA.id, mediaId: resultA.mediaId });
  assert.deepEqual(extractedA?.draft.promptParts, [
    { type: "text", text: "keep text" },
    { type: "reference", nodeId: "b" },
  ]);
  assert.equal(extractedB?.origin, null);
  assert.equal(extractedB?.resultHistory, undefined);
  assert.equal(extractedB?.resultPreview, undefined);
  assert.deepEqual(document, snapshot);
  assert.equal(flowTemplatePayloadSchema.safeParse(payload).success, true);
});

test("apply rejects schema-invalid payloads", () => {
  const document = makeDocument();
  expectThrow(
    () => applyNodeFlowTemplate(document, {} as FlowTemplatePayload, { x: 0, y: 0 }),
    /Invalid template/,
  );
  expectThrow(
    () =>
      applyNodeFlowTemplate(
        document,
        { nodes: [], edges: [], runs: [] } as unknown as FlowTemplatePayload,
        { x: 0, y: 0 },
      ),
    /Invalid template/,
  );
});

test("apply remaps every node, edge and run id and rewires internal references", () => {
  const sourceA = imageNode("source-a", 10, 20, { pin: { color: "green" } });
  const sourceB = imageNode("source-b", 210, 40);
  const source = makeDocument({
    nodes: [sourceA, sourceB],
    edges: [{ id: "source-edge", source: "source-a", target: "source-b", order: 2 }],
  });
  const run = runFor(source, "source-a");
  const result = {
    mediaId: crypto.randomUUID(),
    url: `https://img.berryon.art/${crypto.randomUUID()}.png`,
    mediaType: "image" as const,
  };
  run.results = [result];
  run.taskId = "22222222-2222-4222-8222-222222222222";
  run.promptParts = [{ type: "reference", nodeId: "source-b" }];
  run.inputs = [{ nodeId: "source-b", media: mediaFor(crypto.randomUUID()) }];
  source.runs = [run];
  sourceA.media = mediaFor(result.mediaId);
  sourceA.media.url = result.url;
  sourceA.origin = { runId: run.id, mediaId: result.mediaId };
  sourceA.resultHistory = [{ runId: run.id, mediaIds: [result.mediaId] }];
  sourceA.resultPreview = { runId: run.id, mediaId: result.mediaId };
  sourceA.draft.promptParts = [
    { type: "text", text: "keep me" },
    { type: "reference", nodeId: "source-b" },
  ];
  assert.equal(nodeFlowDocumentSchema.safeParse(source).success, true);
  const sourceSnapshot = structuredClone(source);

  const payload = extractNodeFlowTemplate(source, ["source-a", "source-b"]);
  const payloadSnapshot = structuredClone(payload);
  const target = makeDocument({ nodes: [imageNode("existing", 0, 0)] });
  target.revision = 7;
  target.viewport = { x: 12, y: 34, zoom: 1.5 };
  const targetSnapshot = structuredClone(target);

  const applied = applyNodeFlowTemplate(target, payload, { x: 500, y: 300 });
  const { document, nodeIds } = applied;
  assert.equal(nodeIds.length, 2);
  assert.equal(new Set(nodeIds).size, 2);
  assert.ok(nodeIds.every((id) => !["source-a", "source-b", "existing"].includes(id)));
  assert.deepEqual(document, {
    ...targetSnapshot,
    nodes: [targetSnapshot.nodes[0], document.nodes[1], document.nodes[2]],
    edges: document.edges,
    runs: document.runs,
  });
  assert.equal(document.revision, 7);
  assert.deepEqual(document.viewport, { x: 12, y: 34, zoom: 1.5 });
  assert.equal(document.format, target.format);
  assert.equal(document.version, target.version);

  const [movedA, movedB] = document.nodes.slice(1);
  assert.equal(movedA?.id, nodeIds[0]);
  assert.equal(movedB?.id, nodeIds[1]);
  assert.deepEqual(movedA?.position, { x: 500, y: 300 });
  assert.deepEqual(movedB?.position, { x: 700, y: 320 });
  assert.deepEqual(movedA?.pin, { color: "green" });
  assert.equal(movedA?.title, "Title source-a");

  assert.equal(document.edges.length, 1);
  const appliedEdge = document.edges[0]!;
  assert.equal(appliedEdge.id === "source-edge", false);
  assert.equal(appliedEdge.source, nodeIds[0]);
  assert.equal(appliedEdge.target, nodeIds[1]);
  assert.equal(appliedEdge.order, 2);
  assert.match(appliedEdge.id, /^[0-9a-f-]{36}$/);

  assert.equal(document.runs.length, 1);
  const appliedRun = document.runs[0]!;
  assert.notEqual(appliedRun.id, run.id);
  assert.match(appliedRun.id, /^[0-9a-f-]{36}$/);
  assert.equal(appliedRun.nodeId, nodeIds[0]);
  assert.deepEqual(appliedRun.request, run.request);
  assert.equal(appliedRun.taskId, run.taskId);
  assert.equal(appliedRun.status, "succeeded");
  assert.deepEqual(appliedRun.results, run.results);
  assert.deepEqual(appliedRun.promptParts, [{ type: "reference", nodeId: nodeIds[1] }]);
  assert.equal(appliedRun.inputs.length, 1);
  assert.equal(appliedRun.inputs[0]?.nodeId, nodeIds[1]);

  assert.deepEqual(movedA?.origin, { runId: appliedRun.id, mediaId: result.mediaId });
  assert.deepEqual(movedA?.resultHistory, [{ runId: appliedRun.id, mediaIds: [result.mediaId] }]);
  assert.deepEqual(movedA?.resultPreview, { runId: appliedRun.id, mediaId: result.mediaId });
  assert.deepEqual(movedA?.draft.promptParts, [
    { type: "text", text: "keep me" },
    { type: "reference", nodeId: nodeIds[1] },
  ]);
  assert.deepEqual(movedA?.media, sourceA.media);

  assert.deepEqual(source, sourceSnapshot);
  assert.deepEqual(payload, payloadSnapshot);
  assert.deepEqual(target, targetSnapshot);
  assert.equal(nodeFlowDocumentSchema.safeParse(document).success, true);
});

test("apply anchors payload positions against the payload bounding box", () => {
  const payload: FlowTemplatePayload = {
    nodes: [imageNode("p1", 10, 20), imageNode("p2", 110, 220)],
    edges: [{ id: "p-edge", source: "p1", target: "p2" }],
    runs: [],
  };
  const snapshot = structuredClone(payload);
  const { document, nodeIds } = applyNodeFlowTemplate(makeDocument(), payload, { x: 1000, y: 500 });
  assert.deepEqual(
    document.nodes.map((node) => [node.id, node.position.x, node.position.y]),
    [
      [nodeIds[0], 1000, 500],
      [nodeIds[1], 1100, 700],
    ],
  );
  assert.deepEqual(payload, snapshot);
});

test("apply drops references to payload ids that are missing", () => {
  const unknownRunId = crypto.randomUUID();
  const payload: FlowTemplatePayload = {
    nodes: [
      {
        ...imageNode("n1", 0, 0),
        origin: { runId: unknownRunId, mediaId: crypto.randomUUID() },
        resultHistory: [{ runId: unknownRunId, mediaIds: [crypto.randomUUID()] }],
        resultPreview: { runId: unknownRunId, mediaId: crypto.randomUUID() },
        draft: {
          prompt: "Prompt n1",
          count: 1,
          promptParts: [
            { type: "text", text: "keep" },
            { type: "reference", nodeId: "missing" },
          ],
        },
      },
      imageNode("n2", 100, 0),
    ],
    edges: [
      { id: "keep", source: "n1", target: "n2" },
      { id: "drop", source: "n1", target: "missing" },
    ],
    runs: [],
  };
  assert.equal(flowTemplatePayloadSchema.safeParse(payload).success, true);
  const { document, nodeIds } = applyNodeFlowTemplate(makeDocument(), payload, { x: 0, y: 0 });
  const [appliedNode] = document.nodes;
  assert.equal(appliedNode?.id, nodeIds[0]);
  assert.equal(appliedNode?.origin, null);
  assert.equal(appliedNode?.resultHistory, undefined);
  assert.equal(appliedNode?.resultPreview, undefined);
  assert.deepEqual(appliedNode?.draft.promptParts, [{ type: "text", text: "keep" }]);
  assert.equal(document.edges.length, 1);
  assert.equal(document.edges[0]?.id === "keep", false);
  assert.equal(document.edges[0]?.source, nodeIds[0]);
  assert.equal(document.edges[0]?.target, nodeIds[1]);
  assert.equal(nodeFlowDocumentSchema.safeParse(document).success, true);
});

test("apply remaps run nodes and inputs while dropping unmapped runs and inputs", () => {
  const payloadDocument = makeDocument({ nodes: [imageNode("owner", 0, 0)] });
  const run = runFor(payloadDocument, "owner");
  run.promptParts = [
    { type: "reference", nodeId: "owner" },
    { type: "reference", nodeId: "missing" },
  ];
  run.inputs = [
    { nodeId: "owner", media: mediaFor(crypto.randomUUID()) },
    { nodeId: "missing", media: mediaFor(crypto.randomUUID()) },
  ];
  const orphanRun = {
    ...runFor(payloadDocument, "owner"),
    id: crypto.randomUUID(),
    nodeId: "missing",
  };
  const payload: FlowTemplatePayload = {
    nodes: [imageNode("owner", 0, 0), imageNode("second", 100, 0)],
    edges: [],
    runs: [orphanRun, run],
  };
  assert.equal(flowTemplatePayloadSchema.safeParse(payload).success, true);
  const { document, nodeIds } = applyNodeFlowTemplate(makeDocument(), payload, { x: 0, y: 0 });
  assert.equal(document.runs.length, 1);
  const [appliedRun] = document.runs;
  assert.equal(appliedRun?.nodeId, nodeIds[0]);
  assert.deepEqual(appliedRun?.promptParts, [{ type: "reference", nodeId: nodeIds[0] }]);
  assert.equal(appliedRun?.inputs.length, 1);
  assert.equal(appliedRun?.inputs[0]?.nodeId, nodeIds[0]);
  assert.deepEqual(appliedRun?.results, run.results);
  assert.equal(nodeFlowDocumentSchema.safeParse(document).success, true);
});

test("apply refuses to exceed document node, edge and run limits", () => {
  const oneNodePayload: FlowTemplatePayload = {
    nodes: [imageNode("tpl", 0, 0)],
    edges: [],
    runs: [],
  };
  const fullNodes = makeDocument({
    nodes: Array.from({ length: 200 }, (_, index) => imageNode(`node-${index}`, index, 0)),
  });
  assert.throws(
    () => applyNodeFlowTemplate(fullNodes, oneNodePayload, { x: 0, y: 0 }),
    (error: unknown) =>
      error instanceof NodeFlowTemplateDocumentTooLargeError &&
      error.limit === "nodes" &&
      error.message === "Flow is too large",
  );

  // Stay under the node cap so this fixture only trips the edge limit.
  const EDGE_NODE_COUNT = 150;
  const edgeNodes = Array.from({ length: EDGE_NODE_COUNT }, (_, index) =>
    imageNode(`edge-node-${index}`, 0, index),
  );
  const fullEdges: NodeFlowDocument["edges"] = [];
  for (let index = 0; index < 200; index += 1) {
    fullEdges.push({
      id: `forward-${index}`,
      source: `edge-node-${index % EDGE_NODE_COUNT}`,
      target: `edge-node-${(index + 1) % EDGE_NODE_COUNT}`,
    });
    fullEdges.push({
      id: `backward-${index}`,
      source: `edge-node-${(index + 1) % EDGE_NODE_COUNT}`,
      target: `edge-node-${index % EDGE_NODE_COUNT}`,
    });
  }
  assert.equal(edgeNodes.length + 2 <= 200, true);
  assert.equal(fullEdges.length + 1 > 400, true);
  const fullEdgeDocument = makeDocument({ nodes: edgeNodes, edges: fullEdges });
  const edgePayload: FlowTemplatePayload = {
    nodes: [imageNode("edge-a", 0, 0), imageNode("edge-b", 100, 0)],
    edges: [{ id: "edge", source: "edge-a", target: "edge-b" }],
    runs: [],
  };
  assert.throws(
    () => applyNodeFlowTemplate(fullEdgeDocument, edgePayload, { x: 0, y: 0 }),
    (error: unknown) =>
      error instanceof NodeFlowTemplateDocumentTooLargeError && error.limit === "edges",
  );

  const runSource = makeDocument({ nodes: [imageNode("run-owner", 0, 0)] });
  const runSourceRun = runFor(runSource, "run-owner");
  runSource.runs = [runSourceRun];
  const runPayload = extractNodeFlowTemplate(runSource, ["run-owner"]);
  const runTarget = makeDocument({ nodes: [imageNode("owner", 0, 0)] });
  const baseRun = runFor(runTarget, "owner");
  runTarget.runs = Array.from({ length: 100 }, () => ({
    ...structuredClone(baseRun),
    id: crypto.randomUUID(),
  }));
  assert.throws(
    () => applyNodeFlowTemplate(runTarget, runPayload, { x: 0, y: 0 }),
    (error: unknown) =>
      error instanceof NodeFlowTemplateDocumentTooLargeError && error.limit === "runs",
  );
});

test("extract then apply round-trips a template into an empty document", () => {
  const source = makeDocument({
    nodes: [imageNode("x", -40, 60), imageNode("y", 160, 60)],
    edges: [{ id: "e", source: "x", target: "y" }],
  });
  const run = runFor(source, "x");
  source.runs = [run];
  const result = {
    mediaId: crypto.randomUUID(),
    url: `https://img.berryon.art/${crypto.randomUUID()}.png`,
    mediaType: "image" as const,
  };
  run.results = [result];
  source.nodes[0]!.media = { ...mediaFor(result.mediaId), url: result.url };
  source.nodes[0]!.origin = { runId: run.id, mediaId: result.mediaId };

  const payload = extractNodeFlowTemplate(source, ["x", "y"]);
  const target = makeDocument();
  const { document, nodeIds } = applyNodeFlowTemplate(target, payload, { x: 25, y: 35 });
  assert.deepEqual(
    document.nodes.map((node) => node.position),
    [
      { x: 25, y: 35 },
      { x: 225, y: 35 },
    ],
  );
  assert.deepEqual(
    document.edges.map((edge) => [edge.source, edge.target]),
    [[nodeIds[0], nodeIds[1]]],
  );
  assert.equal(document.runs.length, 1);
  assert.deepEqual(document.nodes[0]?.origin, {
    runId: document.runs[0]?.id,
    mediaId: result.mediaId,
  });
  assert.deepEqual(document.nodes[0]?.media, { ...mediaFor(result.mediaId), url: result.url });
  assert.deepEqual(target, makeDocument());
  assert.equal(nodeFlowDocumentSchema.safeParse(document).success, true);
});

test("applying a runless template preserves the runs array so the insertion keeps its undo step", () => {
  const source = makeDocument({ nodes: [imageNode("existing", 0, 0)] });
  const payload = extractNodeFlowTemplate(
    makeDocument({ nodes: [imageNode("a", 0, 0), imageNode("b", 200, 0)] }),
    ["a", "b"],
  );
  const { document } = applyNodeFlowTemplate(source, payload, { x: 0, y: 0 });
  assert.equal(document.runs, source.runs);
  assert.equal(nodeFlowDocumentSchema.safeParse(document).success, true);
});

test("applying a template with runs appends them without reusing the runs array", () => {
  const templateSource = makeDocument({ nodes: [imageNode("a", 0, 0)] });
  templateSource.runs.push(runFor(templateSource, "a"));
  const payload = extractNodeFlowTemplate(templateSource, ["a"]);
  assert.equal(payload.runs.length, 1);
  const source = makeDocument({ nodes: [imageNode("existing", 0, 0)] });
  const { document } = applyNodeFlowTemplate(source, payload, { x: 0, y: 0 });
  assert.notEqual(document.runs, source.runs);
  assert.equal(document.runs.length, source.runs.length + 1);
  assert.equal(nodeFlowDocumentSchema.safeParse(document).success, true);
});

test("template save targets use the group intent only for the intent form", () => {
  const selected = ["c", "d"];
  const seed = ["a", "b"];
  assert.deepEqual(
    resolveNodeFlowTemplateTargetIds({
      formOpen: true,
      intentActive: true,
      intentNodeIds: seed,
      selectedIds: selected,
    }),
    [...seed],
  );
  assert.deepEqual(
    resolveNodeFlowTemplateTargetIds({
      formOpen: true,
      intentActive: false,
      intentNodeIds: seed,
      selectedIds: selected,
    }),
    [...selected],
  );
  assert.deepEqual(
    resolveNodeFlowTemplateTargetIds({
      formOpen: false,
      intentActive: true,
      intentNodeIds: seed,
      selectedIds: selected,
    }),
    [...selected],
  );
  assert.notEqual(
    resolveNodeFlowTemplateTargetIds({
      formOpen: true,
      intentActive: true,
      intentNodeIds: seed,
      selectedIds: selected,
    }),
    seed,
  );
});

test("template apply error keys distinguish capacity dimensions from generic ones", () => {
  for (const limit of ["nodes", "edges", "runs"] as const) {
    assert.equal(
      getNodeFlowTemplateApplyErrorKey(new NodeFlowTemplateDocumentTooLargeError(limit)),
      `template.applyTooLarge${limit.charAt(0).toUpperCase()}${limit.slice(1)}`,
    );
  }
  assert.equal(
    getNodeFlowTemplateApplyErrorKey(new Error("Template is too large")),
    "template.applyTemplateTooLarge",
  );
  assert.equal(
    getNodeFlowTemplateApplyErrorKey(new Error("Flow is too large")),
    "template.applyFailed",
  );
  assert.equal(getNodeFlowTemplateApplyErrorKey(new Error("boom")), "template.applyFailed");
  assert.equal(getNodeFlowTemplateApplyErrorKey("string error"), "template.applyFailed");
});

test("template capacity error keys exist in both locales", () => {
  for (const locale of [nodeFlowEn, nodeFlowZh]) {
    for (const key of [
      "applyTooLargeNodes",
      "applyTooLargeEdges",
      "applyTooLargeRuns",
      "applyTemplateTooLarge",
      "saveTooLarge",
    ] as const) {
      assert.equal(typeof locale.template[key], "string");
      assert.ok(locale.template[key].length > 0);
    }
  }
});
