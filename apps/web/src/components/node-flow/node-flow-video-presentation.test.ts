import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import {
  createNodeFlowNode,
  createNodeFlowRun,
  FLOW_VIDEO_DURATION,
  FLOW_VIDEO_MODEL,
} from "@/lib/node-flow";
import { getNodeFlowVideoPresentation } from "./node-flow-video-presentation";

function fixture() {
  const document = createNodeFlowDocument();
  const source = createNodeFlowNode(
    "image",
    { x: 0, y: 0 },
    {
      id: "source",
      media: { id: "chosen-result", url: "https://img.berryon.art/chosen-result.png" },
    },
  );
  const node = createNodeFlowNode(
    "video",
    { x: 400, y: 0 },
    {
      id: "video",
      prompt: "Move the camera slowly",
    },
  );
  document.nodes.push(source, node);
  document.edges.push({ id: "first-frame", source: source.id, target: node.id });
  const run = createNodeFlowRun(document, node.id, "00000000-0000-4000-8000-000000000001");
  return { node, run };
}

test("manual video presentation matches the submitted first-frame request", () => {
  const { node, run } = fixture();
  assert.equal(run.request.kind, "video");
  if (run.request.kind !== "video") throw new Error("Expected video request");
  assert.equal(run.request.input.startImage, "https://img.berryon.art/chosen-result.png");
  assert.deepEqual(getNodeFlowVideoPresentation(node), {
    prompt: run.request.input.prompt,
    model: FLOW_VIDEO_MODEL,
    duration: FLOW_VIDEO_DURATION,
    aspectRatio: "16:9",
    mode: "first-frame",
    resolution: undefined,
    unsupportedAssets: false,
  });
});

test("configured drafts and frozen runs retain independent model, mode, and resolution", () => {
  const { node, run } = fixture();
  if (run.request.kind !== "video") throw new Error("Expected video request");
  node.draft.video = {
    model: "seedance-2.0",
    mode: "start-end",
    duration: 12,
    aspectRatio: "auto",
    resolution: "1080p",
  };
  assert.equal(getNodeFlowVideoPresentation(node).mode, "start-end");
  assert.equal(getNodeFlowVideoPresentation(node).resolution, "1080p");
  run.request.input = {
    ...run.request.input,
    model: "seedance-2.0-fast",
    resolution: "480p",
    videoInputMode: "reference",
    startImage: undefined,
    referenceImages: ["https://img.berryon.art/frozen.png"],
  };
  const frozen = getNodeFlowVideoPresentation(node, { ...run, status: "unknown" });
  assert.equal(frozen.model, "seedance-2.0-fast");
  assert.equal(frozen.mode, "reference");
  assert.equal(frozen.resolution, "480p");
  const completed = getNodeFlowVideoPresentation(node, { ...run, status: "succeeded" });
  assert.equal(completed.model, "seedance-2.0");
  assert.equal(completed.mode, "start-end");
  assert.equal(completed.resolution, "1080p");
});

test("active and recovering runs display frozen values while finished runs display the editable draft", () => {
  const { node, run } = fixture();
  if (run.request.kind !== "video") throw new Error("Expected video request");
  node.draft.prompt = "A newer draft";
  run.request.input.duration = 8;
  run.request.input.aspectRatio = "9:16";
  for (const status of ["submitting", "unknown", "queued", "running"] as const) {
    const presentation = getNodeFlowVideoPresentation(node, { ...run, status });
    assert.equal(presentation.prompt, "Move the camera slowly");
    assert.equal(presentation.duration, 8);
    assert.equal(presentation.aspectRatio, "9:16");
  }
  for (const status of ["succeeded", "failed", "cancelled"] as const) {
    const presentation = getNodeFlowVideoPresentation(node, { ...run, status });
    assert.equal(presentation.prompt, "A newer draft");
    assert.equal(presentation.duration, FLOW_VIDEO_DURATION);
    assert.equal(presentation.aspectRatio, "16:9");
  }
});

test("asset chips cannot masquerade as the one linked video first frame", () => {
  const { node, run } = fixture();
  node.draft.promptParts = [
    {
      type: "asset",
      assetId: "00000000-0000-4000-8000-000000000002",
      title: "Asset",
      media: { url: "https://img.berryon.art/unbound.png" },
    },
  ];
  assert.equal(getNodeFlowVideoPresentation(node).unsupportedAssets, true);
  assert.equal(getNodeFlowVideoPresentation(node, run).unsupportedAssets, false);
});
