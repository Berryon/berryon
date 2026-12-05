import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  generateVideoSchema,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  type NodeFlowVideoDraft,
} from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import { NODE_FLOW_MUSIC_DEFAULTS, type NodeFlowTimelinePlan } from "./node-flow-timeline.ts";
import { buildNodeFlowVideoClipPlan } from "./node-flow-video-clip.ts";

/** D05 single-clip exporter plan: trim clamp + plan shape consumed by the film exporter. */

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";
const MEDIA_URL = "https://cdn.example.com/clip.mp4";

const BASE_VIDEO: NodeFlowVideoDraft = {
  model: "veo-3.1-fast-generate-preview",
  mode: "text",
  duration: 8,
  aspectRatio: "16:9",
};

function videoNode(
  id: string,
  options: { mediaUrl?: string | null; title?: string; video?: NodeFlowVideoDraft | null } = {},
): NodeFlowNode {
  const node = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id,
      title: options.title ?? id,
      prompt: `Prompt ${id}`,
      ...(options.video !== null && { video: options.video ?? BASE_VIDEO }),
    },
  );
  if (options.mediaUrl !== null)
    node.media = { id: `media-${id}`, url: options.mediaUrl ?? MEDIA_URL };
  return node;
}

function documentWith(nodes: NodeFlowNode[], runs: NodeFlowRunRecord[] = []): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  document.runs.push(...runs);
  return document;
}

function videoRun(
  nodeId: string,
  options: { duration?: number; status?: NodeFlowRunRecord["status"]; withResult?: boolean } = {},
): NodeFlowRunRecord {
  const input = generateVideoSchema.parse({
    projectId: PROJECT_ID,
    prompt: `Prompt ${nodeId}`,
    duration: options.duration ?? 6,
  });
  return {
    id: crypto.randomUUID(),
    nodeId,
    inputs: [],
    taskId: crypto.randomUUID(),
    status: options.status ?? "succeeded",
    results:
      options.withResult === false
        ? []
        : [
            {
              mediaId: crypto.randomUUID(),
              url: "https://cdn.example.com/frozen-result.mp4",
              mediaType: "video",
            },
          ],
    error: null,
    request: { kind: "video", input },
  };
}

function shotOf(plan: NodeFlowTimelinePlan) {
  assert.equal(plan.shots.length, 1);
  const shot = plan.shots[0];
  assert.ok(shot);
  return shot;
}

test("builds a single-shot plan from a trimmed window of a video node", () => {
  const document = documentWith([videoNode("a", { title: "  Opening  " })]);
  const before = JSON.stringify(document);

  const plan = buildNodeFlowVideoClipPlan(document, "a", 1, 4);
  assert.ok(plan);
  assert.equal(plan.transition, "cut");
  assert.equal(plan.totalSeconds, 3);
  assert.deepEqual(plan.audio, NODE_FLOW_MUSIC_DEFAULTS);
  assert.deepEqual(shotOf(plan), {
    nodeId: "a",
    title: "Opening",
    mediaUrl: MEDIA_URL,
    sourceDuration: 8,
    trimStart: 1,
    trimEnd: 4,
    duration: 3,
    status: "idle",
    narration: "",
    voiceoverUrl: null,
    voiceoverName: null,
    shotSize: null,
    dialogue: "",
  });
  assert.equal(JSON.stringify(document), before, "the document is not mutated");
});

test("a title override wins over the node title", () => {
  const plan = buildNodeFlowVideoClipPlan(documentWith([videoNode("a")]), "a", 0, 2, "  Clip A  ");
  assert.equal(shotOf(plan!).title, "  Clip A  ");
});

test("trims clamp to start 0 and the usable source duration", () => {
  const document = documentWith([videoNode("a")]);
  const plan = buildNodeFlowVideoClipPlan(document, "a", -3, 99);
  assert.ok(plan);
  const shot = shotOf(plan);
  assert.deepEqual([shot.trimStart, shot.trimEnd, shot.duration], [0, 8, 8]);
  assert.equal(plan.totalSeconds, 8);
});

test("invalid nodes and windows return null", () => {
  const document = documentWith([
    videoNode("a"),
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "img" }),
    videoNode("no-media", { mediaUrl: null }),
  ]);
  assert.equal(buildNodeFlowVideoClipPlan(document, "missing", 0, 1), null);
  assert.equal(buildNodeFlowVideoClipPlan(document, "img", 0, 1), null);
  assert.equal(buildNodeFlowVideoClipPlan(document, "no-media", 0, 1), null);
  for (const [start, end] of [
    [4, 4],
    [5, 4],
    [Number.NaN, 2],
    [0, Number.POSITIVE_INFINITY],
  ]) {
    assert.equal(buildNodeFlowVideoClipPlan(document, "a", start, end), null);
  }
});

test("the frozen run duration wins over the draft duration", () => {
  const document = documentWith([videoNode("a")], [videoRun("a", { duration: 6 })]);
  const plan = buildNodeFlowVideoClipPlan(document, "a", 0, 99);
  assert.ok(plan);
  const shot = shotOf(plan);
  assert.equal(shot.sourceDuration, 6);
  assert.equal(shot.trimEnd, 6);
  assert.equal(shot.status, "succeeded");
  assert.equal(plan.totalSeconds, 6);
});

test("without a run the draft duration is used, then the 5s fallback", () => {
  const draft = buildNodeFlowVideoClipPlan(documentWith([videoNode("a")]), "a", 0, 99);
  assert.equal(shotOf(draft!).sourceDuration, 8);

  const bareNode = videoNode("bare", { video: null });
  const bare = buildNodeFlowVideoClipPlan(documentWith([bareNode]), "bare", 0, 99);
  assert.ok(bare);
  assert.deepEqual(
    [shotOf(bare).sourceDuration, shotOf(bare).trimStart, shotOf(bare).trimEnd],
    [5, 0, 5],
  );
});

test("failed runs still report lifecycle status and clip windows", () => {
  const document = documentWith(
    [videoNode("a")],
    [videoRun("a", { status: "failed", withResult: false })],
  );
  const plan = buildNodeFlowVideoClipPlan(document, "a", 0.5, 2);
  assert.ok(plan);
  assert.equal(shotOf(plan).status, "failed");
  assert.equal(plan.totalSeconds, 1.5);
});

test("exact media duration wins over the rounded draft duration", () => {
  const document = createNodeFlowDocument();
  const node = videoNode("clip-duration");
  node.media = { ...(node.media as NonNullable<typeof node.media>), duration: 5.077333 };
  document.nodes.push(node);
  const plan = buildNodeFlowVideoClipPlan(document, node.id, 0, 5.077333);
  assert.ok(plan);
  assert.equal(plan.shots[0]?.sourceDuration, 5.077333);
  assert.equal(plan.totalSeconds, 5.077333);
});
