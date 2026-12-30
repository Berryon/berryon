import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowGroup,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  quoteVideoMicroUsd,
} from "@repo/shared";
import { createNodeFlowNode, createNodeFlowRun } from "./node-flow.ts";
import {
  checkNodeFlowGroupStep,
  collectNodeFlowGroupExecutionRecoveryNodeIds,
  isNodeFlowGroupExecutionNodeDone,
  planNodeFlowGroupExecution,
  readNodeFlowGroupExecutionRunStatus,
} from "./node-flow-group-execution.ts";
import { resolveNodeFlowImageGeneration } from "./node-flow-image-settings.ts";
import {
  DEFAULT_NODE_FLOW_VIDEO_SETTINGS,
  getNodeFlowVideoDraftSettings,
  resolveNodeFlowVideoGeneration,
} from "./node-flow-video-settings.ts";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

function imageNode(id: string, prompt = `Prompt ${id}`, title = `Node ${id}`): NodeFlowNode {
  return createNodeFlowNode("image", { x: 0, y: 0 }, { id, title, prompt });
}

function textNode(id: string, prompt = ""): NodeFlowNode {
  return createNodeFlowNode(
    "text",
    { x: 0, y: 0 },
    { id, title: `Node ${id}`, text: prompt, prompt },
  );
}

function videoNode(id: string, prompt = "Move"): NodeFlowNode {
  const node = createNodeFlowNode("video", { x: 0, y: 0 }, { id, title: `Node ${id}`, prompt });
  node.draft.video = {
    model: "veo-3.1-fast-generate-preview",
    mode: "text",
    duration: 4,
    aspectRatio: "16:9",
  };
  return node;
}

function group(id: string, nodeIds: string[]): NodeFlowGroup {
  return { id, title: `Group ${id}`, nodeIds, color: "blue" };
}

function makeDocument({
  nodes,
  edges = [],
  groups = [],
  runs = [],
}: {
  nodes: NodeFlowNode[];
  edges?: NodeFlowDocument["edges"];
  groups?: NodeFlowGroup[];
  runs?: NodeFlowRunRecord[];
}): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  document.edges.push(...edges);
  if (groups.length > 0) document.groups = groups;
  document.runs.push(...runs);
  // Mirror `applyNodeFlowTask`: a succeeded run leaves its first result on the owner node.
  for (const run of runs) {
    const result = run.status === "succeeded" ? run.results[0] : undefined;
    const owner = document.nodes.find((node) => node.id === run.nodeId);
    if (result && owner && !owner.media) owner.media = { id: result.mediaId, url: result.url };
  }
  return document;
}

function makeRun(
  nodeId: string,
  status: NodeFlowRunRecord["status"],
  results?: NodeFlowRunRecord["results"],
): NodeFlowRunRecord {
  const owner = createNodeFlowDocument();
  owner.nodes.push(createNodeFlowNode("image", { x: 0, y: 0 }, { id: "owner", prompt: "Prompt" }));
  const base = createNodeFlowRun(owner, "owner", PROJECT_ID);
  const resolvedResults =
    results ??
    (status === "succeeded"
      ? [
          {
            mediaId: `media-${nodeId}`,
            mediaType: "image",
            url: `https://img.berryon.ai/${nodeId}.png`,
          },
        ]
      : []);
  return { ...base, id: crypto.randomUUID(), nodeId, status, results: resolvedResults };
}

function imageMicroUsd(node: NodeFlowNode, incomingEdges: number): number {
  return resolveNodeFlowImageGeneration(node, incomingEdges).microUsd;
}

function videoMicroUsd(node: NodeFlowNode): number {
  const { input } = resolveNodeFlowVideoGeneration(node, []);
  return quoteVideoMicroUsd({
    modelId: input.model,
    duration: input.duration,
    resolution: input.resolution,
  }).microUsd;
}

function videoSettingsMicroUsd(node: NodeFlowNode): number {
  const settings = getNodeFlowVideoDraftSettings(node);
  return quoteVideoMicroUsd({
    modelId: settings.model,
    duration: settings.duration,
    resolution: settings.resolution,
  }).microUsd;
}

test("returns null when the group does not exist", () => {
  const document = makeDocument({ nodes: [imageNode("a"), imageNode("b")] });
  assert.equal(planNodeFlowGroupExecution(document, "missing"), null);
  const withGroup = makeDocument({
    nodes: [imageNode("a"), imageNode("b")],
    groups: [group("g", ["a", "b"])],
  });
  assert.equal(planNodeFlowGroupExecution(withGroup, "other"), null);
});

test("orders a diamond by topology and keeps the group order inside each layer", () => {
  const document = makeDocument({
    nodes: [imageNode("a"), imageNode("b"), imageNode("c"), imageNode("d")],
    edges: [
      { id: "ab", source: "a", target: "b" },
      { id: "ac", source: "a", target: "c" },
      { id: "bd", source: "b", target: "d" },
      { id: "cd", source: "c", target: "d" },
    ],
    groups: [group("g", ["d", "c", "b", "a"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  // Layer 1 is {a}; layer 2 keeps the group order c before b; layer 3 is d.
  assert.deepEqual(
    plan.steps.map((step) => step.nodeId),
    ["a", "c", "b", "d"],
  );
  assert.equal(plan.title, "Group g");
  assert.deepEqual(
    plan.steps.map((step) => step.title),
    ["Node a", "Node c", "Node b", "Node d"],
  );
});

test("orders chains source-first regardless of group member order", () => {
  const document = makeDocument({
    nodes: [imageNode("a"), imageNode("b"), imageNode("c")],
    edges: [
      { id: "ab", source: "a", target: "b" },
      { id: "bc", source: "b", target: "c" },
    ],
    groups: [group("g", ["c", "b", "a"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.deepEqual(
    plan.steps.map((step) => step.nodeId),
    ["a", "b", "c"],
  );
});

test("keeps group member order when there are no intra-group edges", () => {
  const document = makeDocument({
    nodes: [imageNode("x"), imageNode("y"), imageNode("z")],
    groups: [group("g", ["z", "y", "x"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.deepEqual(
    plan.steps.map((step) => step.nodeId),
    ["z", "y", "x"],
  );
});

test("reports cycles and falls back to the group member order", () => {
  const document = makeDocument({
    nodes: [imageNode("a"), imageNode("b")],
    edges: [
      { id: "ab", source: "a", target: "b" },
      { id: "ba", source: "b", target: "a" },
    ],
    groups: [group("g", ["b", "a"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.ok(plan.reasons.includes("cycle"));
  assert.equal(plan.canRun, false);
  assert.deepEqual(
    plan.steps.map((step) => step.nodeId),
    ["b", "a"],
  );
  assert.equal(typeof plan.totalMicroUsd, "number");
});

test("reports empty groups", () => {
  const document = makeDocument({
    nodes: [imageNode("a")],
    groups: [group("g", [])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.deepEqual(plan.steps, []);
  assert.deepEqual(plan.reasons, ["empty"]);
  assert.equal(plan.totalMicroUsd, 0);
  assert.equal(plan.canRun, false);
});

test("skips text members instead of refusing the group", () => {
  const document = makeDocument({
    nodes: [imageNode("img"), textNode("txt", "Write copy")],
    groups: [group("g", ["img", "txt"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.deepEqual(
    plan.steps.map((step) => [step.nodeId, step.type, step.microUsd, step.runStatus]),
    [["img", "image", imageMicroUsd(imageNode("img"), 0), "idle"]],
  );
  assert.deepEqual(plan.reasons, []);
  assert.equal(plan.canRun, true);
});

test("a text upstream is already satisfied and never delays or blocks the step", () => {
  const document = makeDocument({
    nodes: [textNode("bible", "Moody neon style"), imageNode("a"), imageNode("b")],
    edges: [
      { id: "e1", source: "bible", target: "a" },
      { id: "e2", source: "a", target: "b" },
    ],
    groups: [group("g", ["bible", "a", "b"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.deepEqual(plan.reasons, []);
  assert.deepEqual(
    plan.steps.map((step) => [step.nodeId, step.upstreamNodeIds]),
    [
      ["a", []],
      ["b", ["a"]],
    ],
  );
});

test("dependencies run through a non-generating member in between", () => {
  const document = makeDocument({
    nodes: [imageNode("a"), textNode("t"), imageNode("b")],
    edges: [
      { id: "e1", source: "a", target: "t" },
      { id: "e2", source: "t", target: "b" },
    ],
    groups: [group("g", ["a", "t", "b"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.deepEqual(
    plan?.steps.map((step) => [step.nodeId, step.upstreamNodeIds]),
    [
      ["a", []],
      ["b", ["a"]],
    ],
  );
});

test("a group with only text/audio members has nothing runnable", () => {
  const document = makeDocument({
    nodes: [textNode("t1", "one"), textNode("t2", "two")],
    groups: [group("g", ["t1", "t2"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.deepEqual(plan?.reasons, ["empty"]);
  assert.equal(plan?.canRun, false);
  assert.deepEqual(plan?.steps, []);
});

test("a succeeded run whose media was cleared runs again", () => {
  const cleared = imageNode("a");
  const kept = imageNode("b");
  const document = makeDocument({
    nodes: [cleared, kept],
    groups: [group("g", ["a", "b"])],
    runs: [makeRun("a", "succeeded"), makeRun("b", "succeeded")],
  });
  const before = planNodeFlowGroupExecution(document, "g");
  assert.deepEqual(before?.reasons, ["nothingToRun"]);

  cleared.media = null;
  const after = planNodeFlowGroupExecution(document, "g");
  assert.ok(after);
  assert.deepEqual(
    after.steps.map((step) => [step.nodeId, step.runStatus]),
    [
      ["a", "idle"],
      ["b", "succeeded"],
    ],
  );
  assert.deepEqual(after.reasons, []);
  assert.equal(after.totalMicroUsd, imageMicroUsd(cleared, 0));
  assert.equal(isNodeFlowGroupExecutionNodeDone(document, "a"), false);
  assert.equal(isNodeFlowGroupExecutionNodeDone(document, "b"), true);
});

test("an idle node that already holds media (an upload) is not generated over", () => {
  const upload = imageNode("up", "");
  upload.media = { id: "m", url: "https://img.berryon.ai/up.png" };
  const document = makeDocument({
    nodes: [upload, imageNode("b")],
    edges: [{ id: "e1", source: "up", target: "b" }],
    groups: [group("g", ["up", "b"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.deepEqual(plan?.reasons, []);
  assert.equal(plan?.steps[0]?.runStatus, "succeeded");
});

test("runs owned by a group run in flight do not block another group", () => {
  const document = makeDocument({
    nodes: [imageNode("a"), imageNode("b")],
    groups: [group("g1", ["a"]), group("g2", ["b"])],
    runs: [makeRun("a", "running", [])],
  });
  assert.ok(planNodeFlowGroupExecution(document, "g2")?.reasons.includes("otherNodeRunning"));
  const owned = planNodeFlowGroupExecution(document, "g2", {
    ownedActiveNodeIds: new Set(["a"]),
  });
  assert.deepEqual(owned?.reasons, []);
});

test("detects empty prompts on executable members only", () => {
  const empty = makeDocument({
    nodes: [imageNode("a", ""), imageNode("b")],
    groups: [group("g", ["a", "b"])],
  });
  const emptyPlan = planNodeFlowGroupExecution(empty, "g");
  assert.ok(emptyPlan);
  assert.ok(emptyPlan.reasons.includes("emptyPrompt"));
  assert.equal(emptyPlan.canRun, false);

  const whitespace = makeDocument({
    nodes: [imageNode("a", "   "), imageNode("b")],
    groups: [group("g", ["a", "b"])],
  });
  assert.ok(planNodeFlowGroupExecution(whitespace, "g")?.reasons.includes("emptyPrompt"));

  // A text node's empty prompt is irrelevant: text members are skipped, never validated.
  const textOnlyEmpty = makeDocument({
    nodes: [imageNode("a"), textNode("txt", "")],
    groups: [group("g", ["a", "txt"])],
  });
  const textPlan = planNodeFlowGroupExecution(textOnlyEmpty, "g");
  assert.deepEqual(textPlan?.reasons, []);
});

test("maps run statuses and blocks while a node run is active", () => {
  const document = makeDocument({
    nodes: [imageNode("a"), imageNode("b"), imageNode("c"), imageNode("d"), imageNode("e")],
    groups: [group("g", ["a", "b", "c", "d", "e"])],
    runs: [
      makeRun("a", "running"),
      makeRun("b", "succeeded"),
      makeRun("c", "failed"),
      makeRun("d", "unknown"),
      makeRun("e", "cancelled"),
    ],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.deepEqual(
    plan.steps.map((step) => [step.nodeId, step.runStatus]),
    [
      ["a", "active"],
      ["b", "succeeded"],
      ["c", "failed"],
      ["d", "unknown"],
      ["e", "failed"],
    ],
  );
  assert.ok(plan.reasons.includes("nodeRunning"));
  assert.equal(plan.canRun, false);

  // submission/queued also count as active
  for (const status of ["submitting", "queued"] as const) {
    const active = makeDocument({
      nodes: [imageNode("x"), imageNode("y")],
      groups: [group("g", ["x", "y"])],
      runs: [makeRun("x", status)],
    });
    assert.equal(planNodeFlowGroupExecution(active, "g")?.steps[0]?.runStatus, "active");
  }
});

test("unknown runs stay visible and block the group", () => {
  const document = makeDocument({
    nodes: [imageNode("a"), imageNode("b")],
    groups: [group("g", ["a", "b"])],
    runs: [makeRun("a", "unknown")],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.equal(plan.steps[0]?.runStatus, "unknown");
  assert.equal(plan.reasons.includes("nodeRunning"), false);
  assert.equal(plan.reasons.includes("nodeUnknown"), true);
  assert.equal(plan.canRun, false);
});

test("quotes image costs from the incoming edge count and sums them", () => {
  const target = imageNode("target");
  const document = makeDocument({
    nodes: [imageNode("a"), imageNode("b"), target],
    edges: [
      { id: "a-target", source: "a", target: "target" },
      { id: "b-target", source: "b", target: "target" },
    ],
    groups: [group("g", ["a", "b", "target"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  const expectedA = imageMicroUsd(imageNode("a"), 0);
  const expectedB = imageMicroUsd(imageNode("b"), 0);
  const expectedTarget = imageMicroUsd(target, 2);
  assert.deepEqual(
    plan.steps.map((step) => [step.nodeId, step.microUsd]),
    [
      ["a", expectedA],
      ["b", expectedB],
      ["target", expectedTarget],
    ],
  );
  assert.equal(plan.totalMicroUsd, expectedA + expectedB + expectedTarget);
  assert.deepEqual(plan.reasons, []);
  assert.equal(plan.canRun, true);
});

test("quotes image costs from effective references after URL dedupe", () => {
  const sources = Array.from({ length: 14 }, (_, index) => {
    const source = imageNode(`src-${index}`, "", `Source ${index}`);
    source.media = {
      id: `source-asset-${index}`,
      url: `https://img.berryon.ai/source-${index}.png`,
    };
    return source;
  });
  const target = imageNode("target");
  target.draft = {
    ...target.draft,
    prompt: "Use the same reference",
    promptParts: [
      { type: "text", text: "Use the same reference" },
      {
        type: "asset",
        assetId: "44444444-4444-4444-8444-444444444444",
        title: "Duplicate of source 0",
        media: { url: "https://img.berryon.ai/source-0.png" },
      },
    ],
  };
  const document = makeDocument({
    nodes: [...sources, target],
    edges: sources.map((source) => ({
      id: `${source.id}-target`,
      source: source.id,
      target: "target",
    })),
    groups: [group("g", [...sources.map((source) => source.id), "target"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  const targetStep = plan.steps.find((step) => step.nodeId === "target");
  // The duplicate asset URL is already supplied by an edge, so the effective reference count is
  // 14 (not 15) and the model's reference limit is not exceeded.
  assert.equal(targetStep?.microUsd, imageMicroUsd(target, 14));
  assert.notEqual(targetStep?.microUsd, null);
});

test("quotes video costs through the shared video pricing", () => {
  const video = videoNode("video");
  const document = makeDocument({
    nodes: [imageNode("img"), video],
    groups: [group("g", ["img", "video"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.equal(plan.steps[1]?.nodeId, "video");
  assert.equal(plan.steps[1]?.microUsd, videoMicroUsd(video));
  assert.equal(plan.totalMicroUsd, imageMicroUsd(imageNode("img"), 0) + videoMicroUsd(video));
  assert.equal(plan.canRun, true);
});

test("invalid drafts block the confirmed run through unknownCost", () => {
  const invalidImage = imageNode("bad-image");
  invalidImage.draft.image = { model: "not-a-model" } as never;
  const firstFrameVideo = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id: "bad-video",
      prompt: "Move",
      video: DEFAULT_NODE_FLOW_VIDEO_SETTINGS,
    },
  );
  const document = makeDocument({
    nodes: [invalidImage, firstFrameVideo],
    groups: [group("g", ["bad-image", "bad-video"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.deepEqual(
    plan.steps.map((step) => step.microUsd),
    [null, null],
  );
  assert.equal(plan.totalMicroUsd, null);
  // An unknown cost is a blocker: a plan must not be confirmable without a known total.
  assert.deepEqual(plan.reasons, ["missingReference", "unknownCost"]);
  assert.equal(plan.canRun, false);
  // A finite balance cannot trigger insufficientBalance while the total is unknown.
  const insufficient = planNodeFlowGroupExecution(document, "g", { availableMicroUsd: 0 });
  assert.equal(insufficient?.reasons.includes("insufficientBalance"), false);
});

test("flags insufficient balance against a known total", () => {
  const document = makeDocument({
    nodes: [imageNode("a"), imageNode("b")],
    groups: [group("g", ["a", "b"])],
  });
  const total = imageMicroUsd(imageNode("a"), 0) + imageMicroUsd(imageNode("b"), 0);
  const plan = planNodeFlowGroupExecution(document, "g", { availableMicroUsd: total });
  assert.ok(plan);
  assert.equal(plan.totalMicroUsd, total);
  assert.deepEqual(plan.reasons, []);
  assert.equal(plan.canRun, true);

  const short = planNodeFlowGroupExecution(document, "g", { availableMicroUsd: total - 1 });
  assert.deepEqual(short?.reasons, ["insufficientBalance"]);
  assert.equal(short?.canRun, false);

  for (const availableMicroUsd of [Number.NaN, Number.POSITIVE_INFINITY]) {
    const planWithInvalidBalance = planNodeFlowGroupExecution(document, "g", { availableMicroUsd });
    assert.equal(planWithInvalidBalance?.reasons.includes("insufficientBalance"), false);
  }
});

test("skips unknown or duplicate group member ids", () => {
  const document = makeDocument({
    nodes: [imageNode("a")],
    groups: [group("g", ["a", "missing", "a"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.deepEqual(
    plan.steps.map((step) => step.nodeId),
    ["a"],
  );
  assert.equal(plan.canRun, true);
});

test("is immutable and deterministic", () => {
  const document = makeDocument({
    nodes: [imageNode("a"), imageNode("b")],
    edges: [{ id: "ab", source: "a", target: "b" }],
    groups: [group("g", ["a", "b"])],
  });
  const snapshot = structuredClone(document);
  const first = planNodeFlowGroupExecution(document, "g");
  const second = planNodeFlowGroupExecution(document, "g");
  assert.deepEqual(first, second);
  assert.deepEqual(document, snapshot);
  first!.steps[0]!.title = "Mutated";
  first!.reasons.push("empty");
  assert.deepEqual(document, snapshot);
  assert.equal(planNodeFlowGroupExecution(document, "g")?.steps[0]?.title, "Node a");
});

test("quotes only the pending members because a group run skips succeeded ones", () => {
  const a = imageNode("a");
  a.media = { id: "media-a", url: "https://img.berryon.ai/a.png" };
  const b = imageNode("b");
  const document = makeDocument({
    nodes: [a, b],
    edges: [{ id: "ab", source: "a", target: "b" }],
    groups: [group("g", ["a", "b"])],
    runs: [makeRun("a", "succeeded")],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.deepEqual(
    plan.steps.map((step) => [step.nodeId, step.runStatus]),
    [
      ["a", "succeeded"],
      ["b", "idle"],
    ],
  );
  // "a" is skipped, so the confirmed total is only b's quote (with its incoming edge).
  assert.equal(plan.totalMicroUsd, imageMicroUsd(b, 1));
  assert.deepEqual(plan.reasons, []);
  assert.equal(plan.canRun, true);
});

test("blocks a fully succeeded group with nothingToRun instead of a no-op run", () => {
  const document = makeDocument({
    nodes: [imageNode("a"), imageNode("b")],
    groups: [group("g", ["a", "b"])],
    runs: [makeRun("a", "succeeded"), makeRun("b", "succeeded")],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.equal(plan.totalMicroUsd, 0);
  assert.deepEqual(plan.reasons, ["nothingToRun"]);
  assert.equal(plan.canRun, false);
});

test("a skipped succeeded member cannot poison the pending total with an unknown cost", () => {
  const invalid = imageNode("bad-image");
  invalid.draft.image = { model: "not-a-model" } as never;
  const document = makeDocument({
    nodes: [invalid, imageNode("b")],
    groups: [group("g", ["bad-image", "b"])],
    runs: [makeRun("bad-image", "succeeded")],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.equal(plan.steps[0]?.microUsd, null);
  assert.equal(plan.totalMicroUsd, imageMicroUsd(imageNode("b"), 0));
  assert.equal(plan.canRun, true);
});

test("exports the run status mapping the runner and hook share", () => {
  const statuses: Array<[string, ReturnType<typeof makeRun>["status"], string]> = [
    ["idle-node", "queued", "active"],
    ["succeeded-node", "succeeded", "succeeded"],
    ["failed-node", "failed", "failed"],
    ["unknown-node", "unknown", "unknown"],
    ["cancelled-node", "cancelled", "failed"],
  ];
  const document = makeDocument({
    nodes: [
      imageNode("idle-node"),
      imageNode("succeeded-node"),
      imageNode("failed-node"),
      imageNode("unknown-node"),
      imageNode("cancelled-node"),
    ],
    runs: statuses.map(([nodeId, status]) => makeRun(nodeId, status)),
  });
  assert.equal(readNodeFlowGroupExecutionRunStatus(document, "missing"), "idle");
  for (const [nodeId, , expected] of statuses) {
    assert.equal(readNodeFlowGroupExecutionRunStatus(document, nodeId), expected);
  }
});

test("quotes default first-frame video settings and allows an image-to-video dependency", () => {
  const image = imageNode("image");
  const video = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    { id: "video", title: "Node video", prompt: "Move" },
  );
  const document = makeDocument({
    nodes: [image, video],
    edges: [{ id: "image-video", source: "image", target: "video" }],
    groups: [group("g", ["image", "video"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.deepEqual(
    plan.steps.map((step) => step.nodeId),
    ["image", "video"],
  );
  // The pending image satisfies the frame input without affecting the video duration.
  assert.equal(plan.steps[1]?.microUsd, videoSettingsMicroUsd(video));
  assert.equal(plan.totalMicroUsd, imageMicroUsd(image, 0) + videoSettingsMicroUsd(video));
  assert.deepEqual(plan.reasons, []);
  assert.equal(plan.canRun, true);
});

test("blocks member input types that the paid run path rejects", () => {
  const target = imageNode("target");
  const audio = createNodeFlowNode(
    "audio",
    { x: 0, y: 0 },
    { id: "aud", title: "Audio", media: { id: "aud-1", url: "https://img.berryon.ai/aud.mp3" } },
  );
  const document = makeDocument({
    nodes: [target, audio],
    edges: [{ id: "audio-target", source: "aud", target: "target" }],
    groups: [group("g", ["target"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.deepEqual(plan.reasons, ["unsupportedInputType"]);
  assert.equal(plan.canRun, false);
});

test("accepts an external image source that already has media but blocks a media-less one", () => {
  const target = imageNode("target");
  const withMedia = createNodeFlowNode(
    "image",
    { x: -400, y: 0 },
    {
      id: "source",
      title: "Source",
      media: { id: "media-source", url: "https://img.berryon.ai/source.png" },
    },
  );
  const allowed = makeDocument({
    nodes: [target, imageNode("peer"), withMedia],
    edges: [{ id: "source-target", source: "source", target: "target" }],
    groups: [group("g", ["target", "peer"])],
  });
  const allowedPlan = planNodeFlowGroupExecution(allowed, "g");
  assert.ok(allowedPlan);
  assert.deepEqual(allowedPlan.reasons, []);
  assert.equal(allowedPlan.canRun, true);

  const emptySource = createNodeFlowNode(
    "image",
    { x: -400, y: 0 },
    { id: "empty-source", title: "Empty source" },
  );
  const blocked = makeDocument({
    nodes: [imageNode("target"), imageNode("peer"), emptySource],
    edges: [{ id: "empty-target", source: "empty-source", target: "target" }],
    groups: [group("g", ["target", "peer"])],
  });
  assert.deepEqual(planNodeFlowGroupExecution(blocked, "g")?.reasons, ["missingReference"]);
});

test("blocks video input modes that do not match the incoming media", () => {
  const firstFrame = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    { id: "first-frame", title: "First frame", prompt: "Move" },
  );
  const mismatch = makeDocument({
    nodes: [imageNode("a"), imageNode("b"), firstFrame],
    edges: [
      { id: "a-video", source: "a", target: "first-frame" },
      { id: "b-video", source: "b", target: "first-frame" },
    ],
    groups: [group("g", ["a", "b", "first-frame"])],
  });
  // Default first-frame mode needs exactly one input; two members are rejected as an unsupported
  // input shape at submit time (VI04: videoTooManyFrames maps to unsupportedInputType).
  assert.deepEqual(planNodeFlowGroupExecution(mismatch, "g")?.reasons, ["unsupportedInputType"]);

  const textMode = videoNode("text-video");
  const unsupported = makeDocument({
    nodes: [imageNode("image"), textMode],
    edges: [{ id: "image-video", source: "image", target: "text-video" }],
    groups: [group("g", ["image", "text-video"])],
  });
  assert.deepEqual(planNodeFlowGroupExecution(unsupported, "g")?.reasons, ["unsupportedInputType"]);
});

test("blocks more than two start-end frames as an unsupported input type", () => {
  const video = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    { id: "video", title: "Node video", prompt: "Move" },
  );
  video.draft.video = {
    model: "seedance-2.0",
    mode: "start-end",
    duration: 4,
    aspectRatio: "16:9",
    resolution: "720p",
    audio: true,
  };
  const document = makeDocument({
    nodes: [imageNode("a"), imageNode("b"), imageNode("c"), video],
    edges: [
      { id: "a-video", source: "a", target: "video", order: 0 },
      { id: "b-video", source: "b", target: "video", order: 1 },
      { id: "c-video", source: "c", target: "video", order: 2 },
    ],
    groups: [group("g", ["a", "b", "c", "video"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.equal(plan.canRun, false);
  assert.deepEqual(plan.reasons, ["unsupportedInputType"]);
  assert.equal(plan.reasons.includes("unknownCost"), false);
});

test("blocks an over-long prompt before confirmation", () => {
  const long = imageNode("long");
  long.draft.prompt = "x".repeat(12_001);
  const document = makeDocument({
    nodes: [long, imageNode("peer")],
    groups: [group("g", ["long", "peer"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.deepEqual(plan.reasons, ["promptTooLong"]);
  assert.equal(plan.canRun, false);
});

test("blocks confirmation while a pending member cost is unknown", () => {
  const invalid = imageNode("bad-image");
  invalid.draft.image = { model: "not-a-model" } as never;
  const document = makeDocument({
    nodes: [invalid, imageNode("peer")],
    groups: [group("g", ["bad-image", "peer"])],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.equal(plan.totalMicroUsd, null);
  assert.deepEqual(plan.reasons, ["unknownCost"]);
  assert.equal(plan.canRun, false);
});

test("a skipped succeeded member cannot block a resumed run with its own bad state", () => {
  const done = imageNode("done", "");
  done.media = { id: "media-done", url: "https://img.berryon.ai/done.png" };
  const caption = textNode("caption", "Caption");
  const document = makeDocument({
    nodes: [done, imageNode("next"), caption],
    // The skipped member has an unsupported input source and an empty prompt; neither matters.
    edges: [{ id: "caption-done", source: "caption", target: "done" }],
    groups: [group("g", ["done", "next"])],
    runs: [makeRun("done", "succeeded")],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.deepEqual(plan.reasons, []);
  assert.equal(plan.canRun, true);
  assert.equal(plan.totalMicroUsd, imageMicroUsd(imageNode("next"), 0));
});

test("blocks the group while another canvas node still has an unfinished run", () => {
  const document = makeDocument({
    nodes: [imageNode("a"), imageNode("b")],
    groups: [group("g", ["a", "b"])],
    runs: [makeRun("outside", "queued")],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.deepEqual(plan.reasons, ["otherNodeRunning"]);
  assert.equal(plan.canRun, false);
});

test("0-result succeeded runs count as failed, retryNodeId scopes unknown retry, and self-host still validates generation settings", () => {
  const emptyDoc = makeDocument({
    nodes: [imageNode("empty")],
    groups: [group("g", ["empty"])],
    runs: [makeRun("empty", "succeeded", [])],
  });
  assert.equal(readNodeFlowGroupExecutionRunStatus(emptyDoc, "empty"), "failed");

  const unknownDoc = makeDocument({
    nodes: [imageNode("a"), imageNode("b")],
    groups: [group("g", ["a", "b"])],
    runs: [makeRun("a", "unknown")],
  });
  assert.equal(planNodeFlowGroupExecution(unknownDoc, "g")?.reasons.includes("nodeUnknown"), true);
  assert.equal(planNodeFlowGroupExecution(unknownDoc, "g", { retryNodeId: "a" })?.canRun, true);

  const badModel = imageNode("bad");
  badModel.draft.image = { model: "not-a-model" } as never;
  const selfHostDoc = makeDocument({
    nodes: [badModel],
    groups: [group("g", ["bad"])],
  });
  assert.equal(
    planNodeFlowGroupExecution(selfHostDoc, "g", { billingEnabled: false })?.canRun,
    false,
  );
});

test("blocks out-of-range ready reference clip durations with unsupportedInputType instead of unknownCost", () => {
  const shortClip = videoNode("clip-src");
  shortClip.media = {
    id: "m-short",
    url: "https://img.berryon.ai/short.mp4",
    duration: 1.2,
  };
  const target = videoNode("target");
  target.draft.video = {
    model: "happywan",
    mode: "reference",
    duration: 5,
    aspectRatio: "16:9",
    resolution: "720p",
    audio: true,
  };
  const document = makeDocument({
    nodes: [shortClip, target],
    edges: [{ id: "clip-target", source: "clip-src", target: "target" }],
    groups: [group("g", ["target"])],
  });

  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.equal(plan.canRun, false);
  assert.deepEqual(plan.reasons, ["unsupportedInputType"]);
  assert.equal(plan.reasons.includes("unknownCost"), false);
});

test("passes preflight for a valid pending upstream video node and blocks when cumulative planned duration exceeds model max", () => {
  const upstream = videoNode("upstream", "Generate intro clip");
  upstream.draft.video = {
    model: "veo-3.1-fast-generate-preview",
    mode: "text",
    duration: 6,
    aspectRatio: "16:9",
  };
  const downstream = videoNode("downstream", "Extend clip");
  downstream.draft.video = {
    model: "happywan",
    mode: "reference",
    duration: 5,
    aspectRatio: "16:9",
    resolution: "720p",
    audio: true,
  };

  const validDoc = makeDocument({
    nodes: [upstream, downstream],
    edges: [{ id: "up-down", source: "upstream", target: "downstream" }],
    groups: [group("g", ["upstream", "downstream"])],
  });
  const validPlan = planNodeFlowGroupExecution(validDoc, "g");
  assert.ok(validPlan);
  assert.equal(validPlan.canRun, true);
  assert.deepEqual(validPlan.reasons, []);
  assert.equal(
    validPlan.steps[1].microUsd,
    quoteVideoMicroUsd({
      modelId: "happywan",
      duration: 5,
      resolution: "720p",
      referenceVideoSeconds: [6],
    }).microUsd,
  );

  // Adding an external ready 42s clip makes cumulative duration 42 + 6 = 48s > 45s HappyWan limit
  const longReadyClip = videoNode("long-ready");
  longReadyClip.media = {
    id: "m-long",
    url: "https://img.berryon.ai/long.mp4",
    duration: 42,
  };
  const overflowDoc = makeDocument({
    nodes: [longReadyClip, upstream, downstream],
    edges: [
      { id: "ready-down", source: "long-ready", target: "downstream", order: 0 },
      { id: "up-down", source: "upstream", target: "downstream", order: 1 },
    ],
    groups: [group("g", ["upstream", "downstream"])],
  });
  const overflowPlan = planNodeFlowGroupExecution(overflowDoc, "g");
  assert.ok(overflowPlan);
  assert.equal(overflowPlan.canRun, false);
  assert.deepEqual(overflowPlan.reasons, ["unsupportedInputType"]);
});

test("a retry of a failed parallel run relaxes the unknown blocker for all of its steps", () => {
  const document = makeDocument({
    nodes: [imageNode("a"), imageNode("b")],
    groups: [group("g", ["a", "b"])],
    runs: [makeRun("a", "unknown"), makeRun("b", "unknown")],
  });
  const blocked = planNodeFlowGroupExecution(document, "g", { retryNodeId: "a" });
  assert.equal(blocked?.reasons.includes("nodeUnknown"), true);
  const relaxed = planNodeFlowGroupExecution(document, "g", {
    retryNodeId: "a",
    retryNodeIds: ["a", "b"],
  });
  assert.equal(relaxed?.reasons.includes("nodeUnknown"), false);
});

test("one-click recovery ids cover failed and unknown steps together and unblock the group", () => {
  const document = makeDocument({
    nodes: [imageNode("a"), imageNode("b"), imageNode("c")],
    groups: [group("g", ["a", "b", "c"])],
    runs: [makeRun("a", "unknown"), makeRun("b", "failed"), makeRun("c", "succeeded")],
  });
  const blocked = planNodeFlowGroupExecution(document, "g");
  assert.ok(blocked);
  assert.equal(blocked.canRun, false);
  assert.deepEqual(blocked.reasons, ["nodeUnknown"]);

  const recoveryIds = collectNodeFlowGroupExecutionRecoveryNodeIds(blocked);
  assert.deepEqual(recoveryIds, ["a", "b"]);
  const recovered = planNodeFlowGroupExecution(document, "g", {
    retryNodeId: recoveryIds[0],
    retryNodeIds: recoveryIds,
  });
  assert.ok(recovered);
  assert.equal(recovered.canRun, true);
  assert.deepEqual(recovered.reasons, []);
});

test("recovery ids keep non-completed extras and never re-include succeeded or active steps", () => {
  const succeededC = imageNode("c");
  succeededC.media = { id: "m-c", url: "https://img.berryon.ai/c.png" };
  const document = makeDocument({
    nodes: [imageNode("a"), imageNode("b"), succeededC, imageNode("d")],
    groups: [group("g", ["a", "b", "c", "d"])],
    runs: [makeRun("a", "unknown"), makeRun("c", "succeeded"), makeRun("d", "running")],
  });
  const plan = planNodeFlowGroupExecution(document, "g");
  assert.ok(plan);
  assert.deepEqual(collectNodeFlowGroupExecutionRecoveryNodeIds(plan, ["b", "c", "d", "gone"]), [
    "a",
    "b",
  ]);
  // Excluding succeeded "c" ensures retryPlan does not double-quote completed nodes.
  const withoutC = makeDocument({
    nodes: [imageNode("a"), succeededC],
    groups: [group("g", ["a", "c"])],
    runs: [makeRun("a", "unknown"), makeRun("c", "succeeded")],
  });
  const singleUnknownPlan = planNodeFlowGroupExecution(withoutC, "g")!;
  const recIds = collectNodeFlowGroupExecutionRecoveryNodeIds(singleUnknownPlan, ["c"]);
  assert.deepEqual(recIds, ["a"]);
  const recovered = planNodeFlowGroupExecution(withoutC, "g", {
    retryNodeId: recIds[0],
    retryNodeIds: recIds,
  });
  assert.equal(recovered?.steps.find((s) => s.nodeId === "c")?.runStatus, "succeeded");
  assert.equal(recovered?.totalMicroUsd, recovered?.steps.find((s) => s.nodeId === "a")?.microUsd);
});

test("the plan freezes effective inputs and prices, ignoring geometry while detecting even same-cost prompt edits", () => {
  const target = imageNode("target");
  const doc = makeDocument({
    nodes: [target, imageNode("peer")],
    groups: [group("g", ["target", "peer"])],
  });
  const plan = planNodeFlowGroupExecution(doc, "g")!;
  const step = plan.steps[0];
  const old = structuredClone(step);
  target.position.x += 30;
  assert.equal(checkNodeFlowGroupStep(doc, step), null);
  target.draft.prompt = "Same cost but different";
  assert.equal(checkNodeFlowGroupStep(doc, step), "changed");
  target.draft.count = 4;
  assert.deepEqual(step, old);
  assert.notEqual(planNodeFlowGroupExecution(doc, "g")?.totalMicroUsd, plan.totalMicroUsd);
  assert.equal(checkNodeFlowGroupStep(doc, step), "changed");
});

test("a source removed along with its edge stays a missing dependency of the confirmed step", () => {
  const source = textNode("source", "caption");
  const doc = makeDocument({
    nodes: [source, imageNode("shot")],
    edges: [{ id: "edge", source: "source", target: "shot" }],
    groups: [group("g", ["source", "shot"])],
  });
  const step = planNodeFlowGroupExecution(doc, "g")!.steps[0];
  doc.nodes.shift();
  doc.edges = [];
  assert.equal(checkNodeFlowGroupStep(doc, step), "missing");
  assert.equal(isNodeFlowGroupExecutionNodeDone(doc, "source"), false);
});

test("retired nodes remain readable and explain why the group cannot run", () => {
  const image = imageNode("still");
  image.draft.image = {
    model: "gpt-image-1.5",
    aspectRatio: "1:1",
    imageSize: "1K",
    quality: "low",
  };
  const video = videoNode("motion");
  video.draft.video = {
    ...DEFAULT_NODE_FLOW_VIDEO_SETTINGS,
    mode: "text",
    model: "seedance-v1.5-pro",
  };
  for (const node of [image, video]) {
    const document = makeDocument({ nodes: [node], groups: [group("shots", [node.id])] });
    const plan = planNodeFlowGroupExecution(document, "shots");
    assert.equal(plan?.canRun, false);
    assert.ok(plan?.reasons.includes("modelRetired"));
  }
});
