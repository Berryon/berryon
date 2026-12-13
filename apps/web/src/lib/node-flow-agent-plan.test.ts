import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, type NodeFlowNode } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import {
  applyFlowAgentOperations,
  collectUpstreamNodeTexts,
  commitFlowAgentOperations,
  type FlowAgentApplicableOperation,
  serializeFlowAgentGraph,
} from "./node-flow-agent-plan.ts";

function makeDeterministicIdFactory() {
  let seq = 0;
  return () => `gen-${++seq}`;
}

function makeTestNode(
  id: string,
  type: NodeFlowNode["type"],
  x: number,
  y: number,
  extra: { title?: string; text?: string; prompt?: string } = {},
): NodeFlowNode {
  return createNodeFlowNode(type, { x, y }, { id, ...extra });
}

test("add_node resolves refId, staggers positions off (0,0), and connects refIds", () => {
  const ops: FlowAgentApplicableOperation[] = [
    {
      type: "add_node",
      refId: "brief",
      nodeType: "text",
      title: "Creative Brief",
      text: "Luxury perfume bottle on basalt rock",
      column: 0,
      row: 0,
    },
    {
      type: "add_node",
      refId: "shot1",
      nodeType: "image",
      title: "Hero Keyframe",
      prompt: "Macro shot of amber glass bottle on wet basalt",
      column: 1,
      row: 0,
    },
    {
      type: "add_node",
      refId: "clip1",
      nodeType: "video",
      title: "Hero Motion",
      prompt: "Slow dolly-in with mist drifting past the bottle",
      column: 2,
      row: 0,
    },
    { type: "connect", source: "shot1", target: "clip1" },
  ];

  const result = applyFlowAgentOperations({ nodes: [], edges: [] }, ops, {
    createId: makeDeterministicIdFactory(),
  });

  assert.equal(result.appliedCount, 4);
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(result.idMap, {
    brief: "gen-1",
    shot1: "gen-2",
    clip1: "gen-3",
  });
  assert.equal(result.nodes.length, 3);
  assert.equal(result.edges.length, 1);

  // Column 0, row 0 must not stack on (0,0)
  assert.deepEqual(result.nodes[0]?.position, { x: 120, y: 120 });
  assert.ok(result.nodes[1]!.position.x > result.nodes[0]!.position.x);
  assert.ok(result.nodes[2]!.position.x > result.nodes[1]!.position.x);
  assert.equal(result.nodes[0]?.text, "Luxury perfume bottle on basalt rock");
  assert.equal(result.nodes[1]?.draft.prompt, "Macro shot of amber glass bottle on wet basalt");
  assert.deepEqual(
    result.edges.map((e) => [e.source, e.target]),
    [["gen-2", "gen-3"]],
  );
});

test("add_node staggers relative to existing canvas nodes and avoids cell collisions", () => {
  const existing = makeTestNode("existing-1", "image", 100, 150, { title: "Existing" });
  const result = applyFlowAgentOperations(
    { nodes: [existing], edges: [] },
    [
      { type: "add_node", refId: "a", nodeType: "text", text: "One" },
      { type: "add_node", refId: "b", nodeType: "image", prompt: "Two" },
      // Explicit duplicate cell (0,0) should bump vertically instead of stacking
      { type: "add_node", refId: "c", nodeType: "video", prompt: "Three", column: 0, row: 0 },
    ],
    { createId: makeDeterministicIdFactory() },
  );

  assert.equal(result.appliedCount, 3);
  assert.equal(result.nodes.length, 4);
  const added = result.nodes.slice(1);
  // Existing node ends at 100 + 250 = 350, so new nodes start right of it
  for (const node of added) {
    assert.ok(node.position.x >= 465);
  }
  const positions = new Set(added.map((n) => `${n.position.x},${n.position.y}`));
  assert.equal(positions.size, 3);
});

test("update_text, update_prompt, and update_node mutate copies by real ID or refId", () => {
  const txt = makeTestNode("tx-1", "text", 0, 0, { title: "Old Title", text: "Old body" });
  const img = makeTestNode("img-1", "image", 300, 0, { title: "Shot", prompt: "Old prompt" });
  img.draft.promptParts = [{ type: "text", text: "Old prompt" }];

  const result = applyFlowAgentOperations(
    { nodes: [txt, img], edges: [] },
    [
      { type: "update_text", nodeId: "tx-1", text: "New body", title: "New Title" },
      { type: "update_prompt", nodeId: "img-1", prompt: "New prompt" },
      { type: "add_node", refId: "vid", nodeType: "video", prompt: "Draft" },
      { type: "update_node", nodeId: "vid", title: "Final Video", prompt: "Updated video prompt" },
    ],
    { createId: makeDeterministicIdFactory() },
  );

  assert.equal(result.appliedCount, 4);
  assert.deepEqual(result.warnings, []);
  // Original nodes were not mutated
  assert.equal(txt.text, "Old body");
  assert.equal(img.draft.prompt, "Old prompt");

  const nextTxt = result.nodes.find((n) => n.id === "tx-1")!;
  assert.equal(nextTxt.title, "New Title");
  assert.equal(nextTxt.text, "New body");

  const nextImg = result.nodes.find((n) => n.id === "img-1")!;
  assert.equal(nextImg.draft.prompt, "New prompt");
  assert.equal(nextImg.draft.promptParts, undefined);

  const nextVid = result.nodes.find((n) => n.id === result.idMap.vid)!;
  assert.equal(nextVid.title, "Final Video");
  assert.equal(nextVid.draft.prompt, "Updated video prompt");
});

test("remove_node removes node and connected edges, and disconnect removes matching edges", () => {
  const n1 = makeTestNode("n1", "text", 0, 0);
  const n2 = makeTestNode("n2", "image", 300, 0);
  const n3 = makeTestNode("n3", "video", 600, 0);
  const edges = [
    { id: "e1", source: "n1", target: "n2" },
    { id: "e2", source: "n2", target: "n3" },
  ];

  const afterDisconnect = applyFlowAgentOperations({ nodes: [n1, n2, n3], edges }, [
    { type: "disconnect", source: "n1", target: "n2" },
  ]);
  assert.equal(afterDisconnect.appliedCount, 1);
  assert.deepEqual(
    afterDisconnect.edges.map((e) => e.id),
    ["e2"],
  );

  const afterRemove = applyFlowAgentOperations({ nodes: [n1, n2, n3], edges }, [
    { type: "remove_node", nodeId: "n2" },
  ]);
  assert.equal(afterRemove.appliedCount, 1);
  assert.deepEqual(
    afterRemove.nodes.map((n) => n.id),
    ["n1", "n3"],
  );
  assert.equal(afterRemove.edges.length, 0);
});

test("connect prevents self-loops and duplicate edges and warns on nonexistent nodes", () => {
  const n1 = makeTestNode("n1", "image", 0, 0);
  const n2 = makeTestNode("n2", "image", 300, 0);
  const result = applyFlowAgentOperations(
    {
      nodes: [n1, n2],
      edges: [{ id: "e1", source: "n1", target: "n2" }],
    },
    [
      { type: "connect", source: "n1", target: "n1" },
      { type: "connect", source: "n1", target: "n2" },
      { type: "connect", source: "missing", target: "n2" },
      { type: "update_text", nodeId: "missing", text: "nope" },
      { type: "remove_node", nodeId: "missing" },
      { type: "disconnect", source: "n2", target: "n1" },
    ],
    { createId: makeDeterministicIdFactory() },
  );

  assert.equal(result.appliedCount, 0);
  assert.equal(result.edges.length, 1);
  assert.equal(result.warnings.length, 6);
});

test("allows text -> media edges, forwards blank target prompts, and guards update_text/update_prompt types", () => {
  const txt = makeTestNode("tx-1", "text", 0, 0, { text: "Obsidian watch on wet slate" });
  const imgBlank = makeTestNode("img-blank", "image", 300, 0, { prompt: "" });
  const vidFilled = makeTestNode("vid-filled", "video", 600, 0, { prompt: "Keep existing prompt" });
  const audio = makeTestNode("aud-1", "audio", 900, 0);

  const result = applyFlowAgentOperations(
    { nodes: [txt, imgBlank, vidFilled, audio], edges: [] },
    [
      { type: "connect", source: "tx-1", target: "img-blank" },
      { type: "connect", source: "tx-1", target: "vid-filled" },
      { type: "update_text", nodeId: "img-blank", text: "Invalid" },
      { type: "update_prompt", nodeId: "tx-1", prompt: "Invalid" },
      { type: "update_prompt", nodeId: "aud-1", prompt: "Invalid" },
    ],
    { createId: makeDeterministicIdFactory() },
  );

  assert.equal(result.edges.length, 2);
  assert.equal(result.appliedCount, 2);
  assert.equal(result.warnings.length, 3);
  assert.equal(result.nodes.find((node) => node.id === "img-blank")?.draft.prompt, "");
  assert.equal(
    result.nodes.find((node) => node.id === "vid-filled")?.draft.prompt,
    "Keep existing prompt",
  );
});

test("commitFlowAgentOperations returns null when commit rejects and prunes groups after node replace", () => {
  const doc = createNodeFlowDocument();
  const n1 = makeTestNode("n1", "image", 0, 0, { prompt: "One" });
  const n2 = makeTestNode("n2", "image", 300, 0, { prompt: "Two" });
  doc.nodes.push(n1, n2);
  doc.groups = [{ id: "g1", title: "Pair", nodeIds: ["n1", "n2"], color: "blue" }];

  const rejected = commitFlowAgentOperations(
    () => false,
    [{ type: "add_node", refId: "n3", nodeType: "image", prompt: "Three" }],
  );
  assert.equal(rejected, null);

  let savedDoc = doc;
  const replaced = commitFlowAgentOperations(
    (update) => {
      savedDoc = update(savedDoc);
      return true;
    },
    [
      { type: "remove_node", nodeId: "n1" },
      { type: "add_node", refId: "n3", nodeType: "image", prompt: "Replacement" },
    ],
    { createId: makeDeterministicIdFactory() },
  );

  assert.ok(replaced);
  assert.equal(savedDoc.nodes.length, 2);
  // Group had 2 members and lost n1, so pruneNodeFlowGroups drops the orphaned 1-member group
  assert.equal(savedDoc.groups, undefined);
});

test("locked active run nodes are skipped gracefully with warnings", () => {
  const doc = createNodeFlowDocument();
  const img = makeTestNode("img-locked", "image", 0, 0, { prompt: "Frozen" });
  doc.nodes.push(img);
  doc.runs.push({
    id: "run-1",
    nodeId: "img-locked",
    inputs: [],
    taskId: "task-1",
    status: "running",
    results: [],
    error: null,
    request: {
      kind: "image",
      input: {
        projectId: "p1",
        model: "gpt-image-2.5-flare",
        prompt: "Frozen",
        imageSize: "1K",
        aspectRatio: "16:9",
        numberOfImages: 1,
        referenceImages: [],
      },
    },
  });

  const result = applyFlowAgentOperations(doc, [
    { type: "update_prompt", nodeId: "img-locked", prompt: "Changed" },
    { type: "remove_node", nodeId: "img-locked" },
  ]);

  assert.equal(result.appliedCount, 0);
  assert.equal(result.warnings.length, 2);
  assert.equal(result.nodes[0]?.draft.prompt, "Frozen");
});

test("serializeFlowAgentGraph and collectUpstreamNodeTexts traverse graphs without cycles", () => {
  const doc = createNodeFlowDocument();
  const n1 = makeTestNode("n1", "text", 0, 0, { title: "Story", text: "Rainy neon alley" });
  const n2 = makeTestNode("n2", "image", 300, 0, { title: "Keyframe", prompt: "Wide shot neon" });
  const n3 = makeTestNode("n3", "text", 600, 0, { title: "Target", text: "" });
  doc.nodes.push(n1, n2, n3);
  doc.edges.push(
    { id: "e1", source: "n1", target: "n2" },
    { id: "e2", source: "n2", target: "n3" },
    // Cycle back to n3 should not loop infinitely
    { id: "e3", source: "n3", target: "n1" },
  );

  const summary = serializeFlowAgentGraph(doc);
  assert.equal(summary.nodes.length, 3);
  assert.equal(summary.edges.length, 3);
  assert.equal(summary.nodes[0]?.text, "Rainy neon alley");
  assert.equal(summary.nodes[1]?.prompt, "Wide shot neon");

  const upstream = collectUpstreamNodeTexts(doc, "n3");
  assert.deepEqual(upstream, ["Keyframe: Wide shot neon", "Story: Rainy neon alley"]);
});

test("upstream uploads provide metadata without exposing signed URLs", () => {
  const doc = createNodeFlowDocument();
  const image = makeTestNode("photo", "image", 0, 0, { title: "Portrait", prompt: "" });
  image.media = {
    id: "uploaded",
    url: "https://img.berryon.ai/image.png?private=1",
    width: 600,
    height: 900,
  };
  doc.nodes.push(image, makeTestNode("caption", "text", 300, 0, { text: "" }));
  doc.edges.push({ id: "e", source: "photo", target: "caption" });
  assert.deepEqual(collectUpstreamNodeTexts(doc, "caption"), ["Portrait: image, 600x900"]);
});
