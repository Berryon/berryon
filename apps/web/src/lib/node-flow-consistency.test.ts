import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowTimeline,
  type NodeFlowVideoDraft,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import {
  applyNodeFlowFirstFrameLink,
  applyNodeFlowReferenceInputs,
  getNodeFlowConsistencyReport,
  getNodeFlowFirstFrameChainPlan,
} from "./node-flow-consistency.ts";

/** P1 #5 consistency tools: timeline-ordered report, first-frame linking, reference inputs. */

const BASE_VIDEO: NodeFlowVideoDraft = {
  model: "veo-3.1-fast-generate-preview",
  mode: "text",
  duration: 4,
  aspectRatio: "16:9",
};

const IMAGE_URL = "https://cdn.example.com/reference.png";
const VIDEO_URL = "https://cdn.example.com/clip.mp4";

function videoNode(
  id: string,
  options: {
    prompt?: string;
    title?: string;
    mode?: NodeFlowVideoDraft["mode"];
    mediaUrl?: string | null;
    video?: NodeFlowVideoDraft | null;
  } = {},
): NodeFlowNode {
  const node = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id,
      title: options.title ?? id,
      prompt: options.prompt ?? `Prompt ${id}`,
      ...(options.video !== null && {
        video: options.video ?? { ...BASE_VIDEO, mode: options.mode ?? "text" },
      }),
    },
  );
  if (options.mediaUrl) node.media = { id: `media-${id}`, url: options.mediaUrl };
  return node;
}

function imageNode(id: string, mediaUrl: string | null = IMAGE_URL): NodeFlowNode {
  return createNodeFlowNode(
    "image",
    { x: 0, y: 0 },
    {
      id,
      title: id,
      ...(mediaUrl !== null && { media: { id: `media-${id}`, url: mediaUrl } }),
    },
  );
}

type Edge = NodeFlowDocument["edges"][number];

function documentWith(
  nodes: NodeFlowNode[],
  edges: Edge[] = [],
  timeline?: NodeFlowTimeline,
): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  document.edges.push(...edges);
  if (timeline) document.timeline = timeline;
  return document;
}

function assertValidDocument(document: NodeFlowDocument): void {
  const parsed = nodeFlowDocumentSchema.safeParse(document);
  assert.ok(
    parsed.success,
    parsed.success ? undefined : JSON.stringify(parsed.error.issues, null, 2),
  );
}

test("report follows the explicit timeline order, not canvas order", () => {
  const document = documentWith([videoNode("a"), videoNode("b"), videoNode("c")], [], {
    shots: [{ nodeId: "c" }, { nodeId: "a" }],
    transition: "cut",
  });
  const report = getNodeFlowConsistencyReport(document);
  assert.deepEqual(
    report.shots.map((shot) => [shot.index, shot.nodeId]),
    [
      [1, "c"],
      [2, "a"],
      [3, "b"],
    ],
  );
  assert.equal(report.totalShots, 3);
  assert.deepEqual(
    report.pairs.map((pair) => [pair.fromNodeId, pair.toNodeId]),
    [
      ["c", "a"],
      ["a", "b"],
    ],
  );
});

test("report exposes prompt, mode, takes, reference inputs and tail times", () => {
  const first = videoNode("first", {
    title: "  Opening  ",
    prompt: "   ",
    mode: "reference",
    mediaUrl: VIDEO_URL,
  });
  const second = videoNode("second", { prompt: "Second prompt", mode: "first-frame" });
  first.resultHistory = [
    { runId: crypto.randomUUID(), mediaIds: ["m1", "m2"] },
    { runId: crypto.randomUUID(), mediaIds: ["m3"] },
  ];
  const document = documentWith(
    [
      first,
      second,
      imageNode("ref-a"),
      imageNode("ref-b", null),
      imageNode("ref-c"),
      createNodeFlowNode("text", { x: 0, y: 0 }, { id: "note", text: "Note" }),
    ],
    [
      { id: "e1", source: "ref-a", target: "first" },
      { id: "e2", source: "ref-b", target: "first" },
      { id: "e3", source: "ref-c", target: "first" },
      { id: "e4", source: "note", target: "first" },
      { id: "e5", source: "ref-c", target: "second" },
    ],
    {
      shots: [{ nodeId: "first", trimEnd: 2.5 }, { nodeId: "second" }],
      transition: "cut",
    },
  );
  const before = JSON.stringify(document);

  const report = getNodeFlowConsistencyReport(document);
  assert.deepEqual(
    report.shots.map((shot) => [
      shot.nodeId,
      shot.title,
      shot.hasPrompt,
      shot.mode,
      shot.takeCount,
      shot.referenceInputs,
    ]),
    [
      ["first", "Opening", false, "reference", 3, 2],
      ["second", "second", true, "first-frame", 0, 1],
    ],
  );
  assert.deepEqual(
    report.shots.map((shot) => shot.tailTime),
    [2.4, 3.9],
  );
  assert.deepEqual(report.missingPrompt, ["first"]);
  assert.equal(report.shotsWithReferences, 2);
  assert.equal(report.totalShots, 2);
  assert.equal(JSON.stringify(document), before, "the document is not mutated");
});

test("report pairs carry the source media, next mode and tail time", () => {
  const document = documentWith(
    [
      videoNode("a", { mediaUrl: VIDEO_URL, mode: "text" }),
      videoNode("b", { mode: "reference" }),
      videoNode("c", { mediaUrl: null }),
    ],
    [],
    {
      shots: [{ nodeId: "a", trimEnd: 1.25 }, { nodeId: "b" }, { nodeId: "c" }],
      transition: "cut",
    },
  );
  const report = getNodeFlowConsistencyReport(document);

  assert.deepEqual(report.pairs, [
    {
      fromNodeId: "a",
      toNodeId: "b",
      tailTime: 1.15,
      sourceMediaUrl: VIDEO_URL,
      nextMode: "reference",
    },
    { fromNodeId: "b", toNodeId: "c", tailTime: 3.9, sourceMediaUrl: null, nextMode: "text" },
  ]);
  assert.equal(report.pairsWithSource, 1);
});

test("report is empty-safe and the chain plan filters pairs without a source", () => {
  const empty = getNodeFlowConsistencyReport(createNodeFlowDocument());
  assert.deepEqual(empty, {
    shots: [],
    pairs: [],
    missingPrompt: [],
    shotsWithReferences: 0,
    pairsWithSource: 0,
    totalShots: 0,
  });
  assert.deepEqual(getNodeFlowFirstFrameChainPlan(createNodeFlowDocument()), []);

  const document = documentWith(
    [
      videoNode("a", { mediaUrl: VIDEO_URL }),
      videoNode("b"),
      videoNode("c", { mediaUrl: VIDEO_URL }),
    ],
    [],
    {
      shots: [{ nodeId: "a" }, { nodeId: "b" }, { nodeId: "c" }],
      transition: "cut",
    },
  );
  const report = getNodeFlowConsistencyReport(document);
  // Only a → b has a source media URL; b → c cannot capture a tail frame yet.
  const chain = getNodeFlowFirstFrameChainPlan(document, report);
  assert.deepEqual(chain, [report.pairs[0]]);
  assert.deepEqual(getNodeFlowFirstFrameChainPlan(document), chain);
  // The returned plan is a copy: mutating it cannot corrupt the report.
  chain[0]!.tailTime = -1;
  assert.notEqual(report.pairs[0]!.tailTime, -1);
});

test("first-frame link adds the image edge and switches the shot mode", () => {
  const document = documentWith(
    [videoNode("a", { mediaUrl: VIDEO_URL }), videoNode("b", { mode: "text" })],
    [],
    { shots: [{ nodeId: "a" }, { nodeId: "b" }], transition: "cut" },
  );
  const image = imageNode("frame");
  document.nodes.push(image);
  const before = JSON.stringify(document);

  const next = applyNodeFlowFirstFrameLink(document, {
    fromNodeId: "a",
    toNodeId: "b",
    imageNodeId: "frame",
    edgeId: "link-a-b",
  });
  assertValidDocument(next);
  assert.deepEqual(
    next.edges.map((edge) => [edge.id, edge.source, edge.target]),
    [["link-a-b", "frame", "b"]],
  );
  assert.equal(next.nodes.find((node) => node.id === "b")?.draft.video?.mode, "first-frame");
  assert.equal(JSON.stringify(document), before, "the input document is not mutated");

  // Applying the exact same link again is a same-reference no-op.
  assert.equal(
    applyNodeFlowFirstFrameLink(next, {
      fromNodeId: "a",
      toNodeId: "b",
      imageNodeId: "frame",
      edgeId: "link-a-b",
    }),
    next,
  );
});

test("first-frame link reuses an existing image→shot edge and only fixes the mode", () => {
  const document = documentWith(
    [videoNode("a", { mediaUrl: VIDEO_URL }), videoNode("b", { mode: "text" }), imageNode("frame")],
    [{ id: "existing", source: "frame", target: "b" }],
    { shots: [{ nodeId: "a" }, { nodeId: "b" }], transition: "cut" },
  );

  const next = applyNodeFlowFirstFrameLink(document, {
    fromNodeId: "a",
    toNodeId: "b",
    imageNodeId: "frame",
    edgeId: "unused-id",
  });
  assertValidDocument(next);
  assert.equal(next.edges.length, 1, "no duplicate edge is added");
  assert.equal(next.nodes.find((node) => node.id === "b")?.draft.video?.mode, "first-frame");
  assert.equal(
    applyNodeFlowFirstFrameLink(next, {
      fromNodeId: "a",
      toNodeId: "b",
      imageNodeId: "frame",
      edgeId: "unused-id",
    }),
    next,
  );
});

test("first-frame link is a same-reference no-op for invalid inputs and id collisions", () => {
  const document = documentWith(
    [
      videoNode("a", { mediaUrl: VIDEO_URL }),
      videoNode("b"),
      videoNode("no-draft", { video: null }),
      imageNode("frame"),
      imageNode("no-media", null),
    ],
    [{ id: "taken", source: "a", target: "b" }],
    { shots: [{ nodeId: "a" }, { nodeId: "b" }], transition: "cut" },
  );

  const invalidOptions = [
    { fromNodeId: "missing", toNodeId: "b", imageNodeId: "frame", edgeId: "e1" },
    { fromNodeId: "a", toNodeId: "missing", imageNodeId: "frame", edgeId: "e1" },
    { fromNodeId: "a", toNodeId: "frame", imageNodeId: "frame", edgeId: "e1" },
    { fromNodeId: "a", toNodeId: "no-draft", imageNodeId: "frame", edgeId: "e1" },
    { fromNodeId: "a", toNodeId: "b", imageNodeId: "missing", edgeId: "e1" },
    { fromNodeId: "a", toNodeId: "b", imageNodeId: "no-media", edgeId: "e1" },
    { fromNodeId: "a", toNodeId: "b", imageNodeId: "a", edgeId: "e1" },
    // The requested edge id already belongs to an unrelated edge → schema would break.
    { fromNodeId: "a", toNodeId: "b", imageNodeId: "frame", edgeId: "taken" },
  ];
  for (const options of invalidOptions) {
    assert.equal(applyNodeFlowFirstFrameLink(document, options), document);
  }
});

test("reference inputs add one edge per usable image and switch the shot to reference", () => {
  const document = documentWith(
    [videoNode("a"), imageNode("i1"), imageNode("i2"), imageNode("i3")],
    [],
    { shots: [{ nodeId: "a" }], transition: "cut" },
  );
  const before = JSON.stringify(document);

  const next = applyNodeFlowReferenceInputs(document, {
    targetNodeId: "a",
    imageNodeIds: ["i1", "i2", "i3"],
    edgeIds: ["r1", "r2", "r3"],
  });
  assertValidDocument(next);
  assert.deepEqual(
    next.edges.map((edge) => [edge.id, edge.source, edge.target]),
    [
      ["r1", "i1", "a"],
      ["r2", "i2", "a"],
      ["r3", "i3", "a"],
    ],
  );
  assert.equal(next.nodes.find((node) => node.id === "a")?.draft.video?.mode, "reference");
  assert.equal(JSON.stringify(document), before, "the input document is not mutated");
  assert.equal(
    applyNodeFlowReferenceInputs(next, {
      targetNodeId: "a",
      imageNodeIds: ["i1", "i2", "i3"],
      edgeIds: ["r1", "r2", "r3"],
    }),
    next,
  );
});

test("reference inputs skip existing pairs and invalid images by index", () => {
  const document = documentWith(
    [
      videoNode("a", { mode: "text" }),
      imageNode("i1"),
      imageNode("i2"),
      imageNode("i3"),
      imageNode("no-media", null),
      videoNode("not-image"),
    ],
    [{ id: "existing", source: "i1", target: "a" }],
    { shots: [{ nodeId: "a" }], transition: "cut" },
  );

  const next = applyNodeFlowReferenceInputs(document, {
    // i1 already connected, "missing"/no-media/not-image are skipped; ids stay index-aligned.
    targetNodeId: "a",
    imageNodeIds: ["i1", "missing", "i2", "no-media", "not-image", "i3"],
    edgeIds: ["x1", "x2", "x3", "x4", "x5", "x6"],
  });
  assertValidDocument(next);
  assert.deepEqual(
    next.edges.map((edge) => [edge.id, edge.source, edge.target]),
    [
      ["existing", "i1", "a"],
      ["x3", "i2", "a"],
      ["x6", "i3", "a"],
    ],
  );
  assert.equal(next.nodes.find((node) => node.id === "a")?.draft.video?.mode, "reference");
});

test("reference inputs are a same-reference no-op when everything is already applied", () => {
  const document = documentWith(
    [videoNode("a", { mode: "reference" }), imageNode("i1"), imageNode("i2")],
    [
      { id: "r1", source: "i1", target: "a" },
      { id: "r2", source: "i2", target: "a" },
    ],
    { shots: [{ nodeId: "a" }], transition: "cut" },
  );
  assert.equal(
    applyNodeFlowReferenceInputs(document, {
      targetNodeId: "a",
      imageNodeIds: ["i1", "i2"],
      edgeIds: ["other1", "other2"],
    }),
    document,
  );

  // Duplicate input ids only create one edge per unique image.
  const fresh = documentWith([videoNode("b"), imageNode("img")], [], {
    shots: [{ nodeId: "b" }],
    transition: "cut",
  });
  const next = applyNodeFlowReferenceInputs(fresh, {
    targetNodeId: "b",
    imageNodeIds: ["img", "img"],
    edgeIds: ["dup1", "dup2"],
  });
  assertValidDocument(next);
  assert.deepEqual(
    next.edges.map((edge) => edge.id),
    ["dup1"],
  );
});

test("reference inputs are same-reference no-ops for invalid targets or no usable images", () => {
  const document = documentWith(
    [
      videoNode("a"),
      videoNode("no-draft", { video: null }),
      imageNode("target-image"),
      imageNode("no-media", null),
      imageNode("i1"),
    ],
    [],
    { shots: [{ nodeId: "a" }], transition: "cut" },
  );
  const cases = [
    { targetNodeId: "missing", imageNodeIds: ["i1"], edgeIds: ["e1"] },
    { targetNodeId: "target-image", imageNodeIds: ["i1"], edgeIds: ["e1"] },
    { targetNodeId: "no-draft", imageNodeIds: ["i1"], edgeIds: ["e1"] },
    { targetNodeId: "a", imageNodeIds: [], edgeIds: [] },
    { targetNodeId: "a", imageNodeIds: ["missing", "no-media"], edgeIds: ["e1", "e2"] },
  ];
  for (const options of cases) {
    assert.equal(applyNodeFlowReferenceInputs(document, options), document);
  }
});

test("first-frame chain plan feeds directly into the link mutation", () => {
  const document = documentWith(
    [videoNode("a", { mediaUrl: VIDEO_URL }), videoNode("b", { mode: "text" }), imageNode("frame")],
    [],
    { shots: [{ nodeId: "a" }, { nodeId: "b" }], transition: "cut" },
  );
  const [pair] = getNodeFlowFirstFrameChainPlan(document);
  assert.ok(pair);
  assert.equal(pair.sourceMediaUrl, VIDEO_URL);
  assert.equal(pair.tailTime, 3.9);
  assert.equal(pair.nextMode, "text");

  const next = applyNodeFlowFirstFrameLink(document, {
    fromNodeId: pair.fromNodeId,
    toNodeId: pair.toNodeId,
    imageNodeId: "frame",
    edgeId: "chain-1",
  });
  assertValidDocument(next);
  assert.equal(next.nodes.find((node) => node.id === "b")?.draft.video?.mode, "first-frame");
});
