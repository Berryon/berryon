import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, type NodeFlowNode, nodeFlowDocumentSchema } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import {
  applyFlowAgentOperations,
  collectUpstreamNodeImages,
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

test("commitFlowAgentOperations also prunes stacks that lose a removed member", () => {
  const doc = createNodeFlowDocument();
  for (const id of ["s1", "s2", "s3"]) {
    doc.nodes.push(makeTestNode(id, "image", 0, 0, { prompt: id }));
  }
  doc.stacks = [{ id: "stack-1", nodeIds: ["s1", "s2", "s3"], collapsed: true }];

  let savedDoc = doc;
  commitFlowAgentOperations(
    (update) => {
      savedDoc = update(savedDoc);
      return true;
    },
    [{ type: "remove_node", nodeId: "s1" }],
  );

  assert.deepEqual(savedDoc.stacks?.[0]?.nodeIds, ["s2", "s3"]);
  assert.equal(nodeFlowDocumentSchema.safeParse(savedDoc).success, true);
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

test("collectUpstreamNodeImages orders by edge order, deduplicates, filters valid image refs, handles cycles, and caps at maxItems", () => {
  const doc = createNodeFlowDocument();
  const imgA = makeTestNode("img-a", "image", 0, 0);
  imgA.media = { id: "m-a", url: "https://img.berryon.ai/a.png" };

  const imgB = makeTestNode("img-b", "image", 0, 200);
  imgB.media = { id: "m-b", url: "https://img.berryon.ai/b.png" };

  const imgDuplicate = makeTestNode("img-dup", "image", 0, 400);
  imgDuplicate.media = { id: "m-dup", url: "https://img.berryon.ai/a.png" };

  const imgInsecure = makeTestNode("img-http", "image", 0, 600);
  imgInsecure.media = { id: "m-http", url: "http://example.com/insecure.png" };

  const imgEmpty = makeTestNode("img-empty", "image", 0, 800);

  const vid = makeTestNode("vid-1", "video", 0, 1000);
  vid.media = { id: "m-vid", url: "https://img.berryon.ai/clip.mp4", duration: 4 };

  const imgTransitive = makeTestNode("img-trans", "image", -300, 0);
  imgTransitive.media = { id: "m-trans", url: "https://img.berryon.ai/trans.png" };

  const imgC = makeTestNode("img-c", "image", 0, 1200);
  imgC.media = { id: "m-c", url: "https://img.berryon.ai/c.png" };

  const imgD = makeTestNode("img-d", "image", 0, 1400);
  imgD.media = { id: "m-d", url: "https://img.berryon.ai/d.png" };

  const target = makeTestNode("target", "text", 400, 0);

  doc.nodes.push(
    imgA,
    imgB,
    imgDuplicate,
    imgInsecure,
    imgEmpty,
    vid,
    imgTransitive,
    imgC,
    imgD,
    target,
  );
  doc.edges.push(
    // imgB has order 0, imgA has order 1 -> imgB must come before imgA
    { id: "e-a", source: "img-a", target: "target", order: 1 },
    { id: "e-b", source: "img-b", target: "target", order: 0 },
    { id: "e-dup", source: "img-dup", target: "target", order: 2 },
    { id: "e-http", source: "img-http", target: "target", order: 3 },
    { id: "e-empty", source: "img-empty", target: "target", order: 4 },
    { id: "e-vid", source: "vid-1", target: "target", order: 5 },
    { id: "e-c", source: "img-c", target: "target", order: 6 },
    { id: "e-d", source: "img-d", target: "target", order: 7 },
    // Transitive upstream image feeding img-b, plus cycle target -> img-trans
    { id: "e-trans", source: "img-trans", target: "img-b" },
    { id: "e-cycle", source: "target", target: "img-trans" },
  );

  // Default maxItems = 4 caps direct + transitive results to 4 unique valid image URLs
  assert.deepEqual(collectUpstreamNodeImages(doc, "target"), [
    "https://img.berryon.ai/b.png",
    "https://img.berryon.ai/a.png",
    "https://img.berryon.ai/c.png",
    "https://img.berryon.ai/d.png",
  ]);

  // Raising maxItems includes transitive img-trans after direct neighbors
  assert.deepEqual(collectUpstreamNodeImages(doc, "target", 6), [
    "https://img.berryon.ai/b.png",
    "https://img.berryon.ai/a.png",
    "https://img.berryon.ai/c.png",
    "https://img.berryon.ai/d.png",
    "https://img.berryon.ai/trans.png",
  ]);
});

test("commitFlowAgentOperations prunes timeline shots, prompt mentions, groups, and stacks when removing a node", () => {
  const video1 = makeTestNode("video-1", "video", 0, 0, { title: "Hero" });
  const video2 = makeTestNode("video-2", "video", 0, 200, { title: "B-Roll" });
  const image1 = makeTestNode("image-1", "image", 300, 0, { title: "Peer", prompt: "Ref " });
  const image2 = makeTestNode("image-2", "image", 300, 200, { title: "StackPeer", prompt: "p" });
  image1.draft.promptParts = [
    { type: "text", text: "Ref " },
    { type: "reference", nodeId: "video-1" },
  ];
  let document = createNodeFlowDocument();
  document.nodes.push(video1, video2, image1, image2);
  document.edges.push({ id: "e-1", source: "video-1", target: "image-1", order: 0 });
  document.groups = [{ id: "g-1", title: "G", nodeIds: ["video-2", "image-1"], color: "blue" }];
  document.stacks = [{ id: "s-1", nodeIds: ["video-1", "image-2"], collapsed: true }];
  document.timeline = { transition: "cut", shots: [{ nodeId: "video-1" }] };
  assert.equal(nodeFlowDocumentSchema.safeParse(document).success, true);

  const committed = commitFlowAgentOperations(
    (update) => {
      const next = update(document);
      assert.equal(nodeFlowDocumentSchema.safeParse(next).success, true);
      document = next;
      return true;
    },
    [
      { type: "remove_node", nodeId: "video-1" },
      { type: "remove_node", nodeId: "video-2" },
    ],
  );
  assert.equal(committed?.appliedCount, 2);
  assert.equal(document.timeline?.shots.length ?? 0, 0);
  assert.equal(document.groups?.length ?? 0, 0);
  assert.equal(document.stacks?.length ?? 0, 0);
  assert.equal(
    document.nodes
      .find((n) => n.id === "image-1")
      ?.draft.promptParts?.some((p) => p.type === "reference"),
    false,
  );
});

test("commitFlowAgentOperations prunes orphaned reference mentions on edge-only disconnect", () => {
  const image1 = makeTestNode("image-1", "image", 0, 0, { title: "Style", prompt: "style" });
  const video1 = makeTestNode("video-1", "video", 300, 0, { title: "Hero", prompt: "animate " });
  video1.draft.promptParts = [
    { type: "text", text: "animate " },
    { type: "reference", nodeId: "image-1" },
  ];
  let document = createNodeFlowDocument();
  document.nodes.push(image1, video1);
  document.edges.push({ id: "e-1", source: "image-1", target: "video-1", order: 0 });

  const committed = commitFlowAgentOperations(
    (update) => {
      document = update(document);
      return true;
    },
    [{ type: "disconnect", source: "image-1", target: "video-1" }],
  );
  assert.equal(committed?.appliedCount, 1);
  assert.equal(document.edges.length, 0);
  assert.equal(
    document.nodes
      .find((n) => n.id === "video-1")
      ?.draft.promptParts?.some((p) => p.type === "reference"),
    false,
  );
});
