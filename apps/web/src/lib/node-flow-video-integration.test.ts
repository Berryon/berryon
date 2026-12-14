import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowVideoDraft,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import {
  parseNodeFlowClipboard,
  serializeNodeFlowClipboard,
} from "../pages/node-flow/node-flow-clipboard.ts";
import {
  applyNodeFlowTask,
  beginNodeFlowRun,
  createNodeFlowNode,
  createNodeFlowRun,
} from "./node-flow.ts";
import { restoreNodeFlowAppliedResultDraft, selectNodeFlowResult } from "./node-flow-results.ts";

const projectId = "11111111-1111-4111-8111-111111111111";
function fixture(settings: NodeFlowVideoDraft | undefined, count: number) {
  const document = createNodeFlowDocument();
  for (let i = 0; i < count; i++) {
    document.nodes.push(
      createNodeFlowNode(
        "image",
        { x: i * 200, y: 0 },
        {
          id: `image-${i}`,
          media: { id: `media-${i}`, url: `https://img.berryon.ai/frame-${i}.jpg` },
        },
      ),
    );
    document.edges.push({
      id: `edge-${i}`,
      source: `image-${i}`,
      target: "video",
      order: count - i,
    });
  }
  document.nodes.push(
    createNodeFlowNode(
      "video",
      { x: 500, y: 0 },
      {
        id: "video",
        prompt: "Slow camera movement",
        video: settings,
      },
    ),
  );
  return document;
}

test("unconfigured video nodes use text without images and first-frame with one image", () => {
  const text = createNodeFlowRun(fixture(undefined, 0), "video", projectId);
  assert.equal(text.request.kind, "video");
  assert.deepEqual(text.request.input, {
    projectId,
    prompt: "Slow camera movement",
    model: "veo-3.1-fast-generate-preview",
    aspectRatio: "16:9",
    duration: 4,
  });
  const firstFrame = createNodeFlowRun(fixture(undefined, 1), "video", projectId);
  assert.ok(firstFrame.request.kind === "video");
  assert.equal(firstFrame.request.input.videoInputMode, "first-frame");
  assert.equal(firstFrame.request.input.startImage, "https://img.berryon.ai/frame-0.jpg");
  assert.throws(
    () => createNodeFlowRun(fixture(undefined, 2), "video", projectId),
    /videoTooManyFrames/,
  );
});

test("video settings survive persisted documents and portable clipboard", () => {
  const settings: NodeFlowVideoDraft = {
    model: "seedance-2.0",
    mode: "start-end",
    duration: 8,
    aspectRatio: "9:16",
    resolution: "1080p",
    audio: true,
  };
  const document = fixture(settings, 2);
  const restored = nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(document)));
  assert.deepEqual(restored.nodes.at(-1)?.draft.video, settings);
  const text = serializeNodeFlowClipboard(
    restored,
    restored.nodes.map((node) => node.id),
  );
  assert.ok(text);
  assert.deepEqual(parseNodeFlowClipboard(text)?.document.nodes.at(-1)?.draft.video, settings);
  const run = createNodeFlowRun(restored, "video", projectId);
  assert.equal(run.request.kind, "video");
  if (run.request.kind !== "video") throw new Error("Expected video");
  assert.equal(run.request.input.startImage, "https://img.berryon.ai/frame-1.jpg");
  assert.equal(run.request.input.endImage, "https://img.berryon.ai/frame-0.jpg");
  assert.equal(run.request.input.resolution, settings.resolution);
});

test("selecting and applying historical video restores its full generation configuration", () => {
  for (const mode of ["text", "first-frame", "start-end", "reference"] as const) {
    const count = { text: 0, "first-frame": 1, "start-end": 2, reference: 3 }[mode];
    const settings: NodeFlowVideoDraft = {
      model: "seedance-2.0",
      mode,
      duration: 8,
      aspectRatio: "9:16",
      resolution: "1080p",
      audio: true,
    };
    const document = fixture(settings, count);
    const run = createNodeFlowRun(document, "video", projectId);
    const mediaId = crypto.randomUUID();
    const completed = applyNodeFlowTask(beginNodeFlowRun(document, run), run.id, {
      id: crypto.randomUUID(),
      projectId,
      status: "succeeded",
      errorMessage: null,
      results: [
        {
          mediaId,
          mediaType: "video",
          url: "https://img.berryon.ai/result.mp4",
          width: 720,
          height: 1280,
        },
      ],
    });
    const node = completed.nodes.find((item) => item.id === "video")!;
    node.draft = {
      ...node.draft,
      prompt: "Different next prompt",
      video: {
        model: "veo-3.1-fast-generate-preview",
        mode: "first-frame",
        duration: 4,
        aspectRatio: "16:9",
      },
    };
    const frozen = JSON.stringify(completed.runs);
    const selected = selectNodeFlowResult(completed, node.id, run.id, mediaId);
    assert.deepEqual(
      selected.nodes.find((item) => item.id === node.id)?.draft.video,
      settings,
      mode,
    );
    assert.deepEqual(
      restoreNodeFlowAppliedResultDraft(completed, node, completed.runs[0])?.video,
      settings,
      mode,
    );
    assert.equal(JSON.stringify(selected.runs), frozen);
    assert.equal(nodeFlowDocumentSchema.safeParse(selected).success, true, mode);
  }
});

test("video history keeps repeated URLs in distinct frame roles and reference positions", () => {
  for (const mode of ["start-end", "reference"] as const) {
    for (const richSnapshot of [true, false]) {
      const settings: NodeFlowVideoDraft = {
        model: "seedance-2.0",
        mode,
        duration: 4,
        aspectRatio: "16:9",
        resolution: "720p",
        audio: true,
      };
      const document = fixture(settings, 2);
      document.nodes[1].media!.url = document.nodes[0].media!.url;
      const run = createNodeFlowRun(document, "video", projectId);
      if (!richSnapshot) delete run.promptParts;
      const mediaId = crypto.randomUUID();
      const completed = applyNodeFlowTask(beginNodeFlowRun(document, run), run.id, {
        id: crypto.randomUUID(),
        projectId,
        status: "succeeded",
        errorMessage: null,
        results: [{ mediaId, mediaType: "video", url: "https://img.berryon.ai/loop.mp4" }],
      });
      const node = completed.nodes.at(-1)!;
      node.draft.video = {
        model: "veo-3.1-fast-generate-preview",
        mode: "first-frame",
        duration: 4,
        aspectRatio: "16:9",
      };
      assert.deepEqual(
        selectNodeFlowResult(completed, node.id, run.id, mediaId).nodes.at(-1)?.draft.video,
        settings,
      );
      assert.deepEqual(
        restoreNodeFlowAppliedResultDraft(completed, node, completed.runs[0])?.video,
        settings,
      );
      assert.equal(completed.runs[0].inputs.length, 0);
      const restored = nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(completed)));
      const selected = selectNodeFlowResult(restored, node.id, run.id, mediaId);
      const retry = createNodeFlowRun(selected, node.id, projectId);
      assert.equal(retry.inputs.length, 2);
      assert.deepEqual(retry.request, run.request);
    }
  }
});
