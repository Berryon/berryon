import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type GenerateVideo,
  type NodeFlowDocument,
  type NodeFlowMedia,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  type NodeFlowVideoDraft,
} from "@repo/shared";
import { createNodeFlowNode, createNodeFlowRun } from "./node-flow.ts";
import { buildNodeFlowStoryboard } from "./node-flow-storyboard.ts";

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";

const BASE_VIDEO: NodeFlowVideoDraft = {
  model: "veo-3.1-fast-generate-preview",
  mode: "text",
  duration: 4,
  aspectRatio: "16:9",
};

function videoNode(
  id: string,
  position: { x: number; y: number },
  options: {
    title?: string;
    prompt?: string;
    video?: NodeFlowVideoDraft;
    media?: NodeFlowMedia;
  } = {},
): NodeFlowNode {
  const node = createNodeFlowNode("video", position, {
    id,
    title: options.title ?? id,
    prompt: options.prompt ?? `Prompt ${id}`,
    video: options.video ?? BASE_VIDEO,
  });
  if (options.media) node.media = options.media;
  return node;
}

function documentWith(nodes: NodeFlowNode[], runs: NodeFlowRunRecord[] = []): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  document.runs.push(...runs);
  return document;
}

function frozenRun(
  document: NodeFlowDocument,
  nodeId: string,
  patch: {
    status?: NodeFlowRunRecord["status"];
    input?: Partial<GenerateVideo>;
    results?: NodeFlowRunRecord["results"];
    error?: string | null;
  } = {},
): NodeFlowRunRecord {
  const base = createNodeFlowRun(document, nodeId, PROJECT_ID);
  if (base.request.kind !== "video") throw new Error("expected a video run");
  return {
    ...base,
    ...(patch.status && { status: patch.status }),
    ...(patch.error !== undefined && { error: patch.error }),
    ...(patch.results && { results: patch.results }),
    request: {
      kind: "video",
      input: { ...base.request.input, ...patch.input },
    },
  };
}

function videoResult(url: string): NonNullable<NodeFlowRunRecord["results"]>[number] {
  return { mediaId: "11111111-1111-4111-8111-111111111111", url, mediaType: "video" };
}

test("an empty canvas has an empty storyboard", () => {
  const storyboard = buildNodeFlowStoryboard(createNodeFlowDocument());
  assert.deepEqual(storyboard.shots, []);
  assert.equal(storyboard.totalSeconds, 0);
  assert.equal(storyboard.videoCount, 0);
});

test("video nodes are numbered in canvas reading order (y, then x, then id)", () => {
  const document = documentWith([
    videoNode("bottom", { x: 100, y: 500 }),
    videoNode("top-right", { x: 700, y: 0 }),
    videoNode("top-left-b", { x: 100, y: 0 }),
    videoNode("top-left-a", { x: 100, y: 0 }),
  ]);
  const storyboard = buildNodeFlowStoryboard(document);
  assert.deepEqual(
    storyboard.shots.map((shot) => [shot.index, shot.nodeId]),
    [
      [1, "top-left-a"],
      [2, "top-left-b"],
      [3, "top-right"],
      [4, "bottom"],
    ],
  );
  assert.equal(storyboard.videoCount, 4);
});

test("non-video nodes never become shots", () => {
  const document = documentWith([
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "image", prompt: "Image" }),
    createNodeFlowNode("text", { x: 0, y: 0 }, { id: "text", text: "Text" }),
    createNodeFlowNode("audio", { x: 0, y: 0 }, { id: "audio" }),
    videoNode("video", { x: 0, y: 0 }),
  ]);
  const storyboard = buildNodeFlowStoryboard(document);
  assert.deepEqual(
    storyboard.shots.map((shot) => shot.nodeId),
    ["video"],
  );
});

test("draft settings, media and trimmed title are used without a run", () => {
  const media = {
    id: "media-1",
    url: "https://cdn.example.com/result.mp4",
    width: 1280,
    height: 720,
  };
  const document = documentWith([
    videoNode(
      "video",
      { x: 0, y: 0 },
      {
        title: "  Opening shot  ",
        video: {
          ...BASE_VIDEO,
          mode: "first-frame",
          duration: 5,
          resolution: "720p",
          audio: true,
        },
        media,
      },
    ),
  ]);
  const [shot] = buildNodeFlowStoryboard(document).shots;
  assert.ok(shot);
  assert.equal(shot.title, "Opening shot");
  assert.equal(shot.status, "idle");
  assert.equal(shot.model, BASE_VIDEO.model);
  assert.equal(shot.mode, "first-frame");
  assert.equal(shot.duration, 5);
  assert.equal(shot.resolution, "720p");
  assert.equal(shot.aspectRatio, "16:9");
  assert.equal(shot.audio, true);
  assert.equal(shot.mediaUrl, media.url);
  assert.equal(shot.mediaType, "video");
  assert.equal(shot.error, null);
});

test("the latest frozen run overrides draft parameters and supplies the video result", () => {
  const document = documentWith([
    videoNode(
      "video",
      { x: 0, y: 0 },
      {
        prompt: "Draft prompt that was edited after the run",
        media: { id: "primary", url: "https://cdn.example.com/primary.mp4" },
      },
    ),
  ]);
  const run = frozenRun(document, "video", {
    status: "succeeded",
    input: {
      model: "kling-v3-pro",
      duration: 8,
      resolution: "1080p",
      aspectRatio: "9:16",
      audio: false,
      videoInputMode: "reference",
      prompt: "Frozen prompt used for this take",
    },
    results: [videoResult("https://cdn.example.com/frozen.mp4")],
  });
  document.runs.push(run);
  const [shot] = buildNodeFlowStoryboard(document).shots;
  assert.ok(shot);
  assert.equal(shot.status, "succeeded");
  assert.equal(shot.model, "kling-v3-pro");
  assert.equal(shot.mode, "reference");
  assert.equal(shot.duration, 8);
  assert.equal(shot.resolution, "1080p");
  assert.equal(shot.aspectRatio, "9:16");
  assert.equal(shot.audio, false);
  // The frozen request wins for parameters/prompt, while the canvas primary take wins for media.
  assert.equal(shot.prompt, "Frozen prompt used for this take");
  assert.equal(shot.mediaUrl, "https://cdn.example.com/primary.mp4");
  assert.equal(shot.mediaType, "video");
});

test("without a canvas primary media the latest video result is the fallback", () => {
  const document = documentWith([videoNode("video", { x: 0, y: 0 })]);
  document.runs.push(
    frozenRun(document, "video", {
      status: "succeeded",
      results: [videoResult("https://cdn.example.com/frozen.mp4")],
    }),
  );
  const [shot] = buildNodeFlowStoryboard(document).shots;
  assert.equal(shot?.mediaUrl, "https://cdn.example.com/frozen.mp4");
  assert.equal(shot?.mediaType, "video");
});

test("a failed run reports its lifecycle status and error copy", () => {
  const document = documentWith([videoNode("video", { x: 0, y: 0 })]);
  document.runs.push(
    frozenRun(document, "video", { status: "failed", error: "Provider rejected the prompt" }),
  );
  const [shot] = buildNodeFlowStoryboard(document).shots;
  assert.ok(shot);
  assert.equal(shot.status, "failed");
  assert.equal(shot.error, "Provider rejected the prompt");
});

test("total seconds sums every shot duration, ignoring missing values", () => {
  const document = documentWith([
    videoNode("a", { x: 0, y: 0 }, { video: { ...BASE_VIDEO, duration: 4 } }),
    videoNode("b", { x: 0, y: 200 }, { video: { ...BASE_VIDEO, duration: 8 } }),
    videoNode("c", { x: 0, y: 400 }),
  ]);
  // Strip the draft video from the third node so its duration falls back to null.
  const third = document.nodes.find((node) => node.id === "c");
  if (third) third.draft.video = undefined;
  const storyboard = buildNodeFlowStoryboard(document);
  assert.equal(storyboard.totalSeconds, 12);
  assert.equal(storyboard.shots[2]?.duration, null);
});
