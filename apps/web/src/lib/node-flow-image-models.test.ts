import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowNode, getNodeFlowNodeSize } from "./node-flow.ts";
import {
  getNodeFlowImageModelDefaults,
  NODE_FLOW_IMAGE_CATALOG,
} from "./node-flow-image-models.ts";
import { resolveNodeFlowImageGeneration } from "./node-flow-image-settings.ts";

test("catalogue never aliases missing source models to a nearby backend version", () => {
  assert.equal(NODE_FLOW_IMAGE_CATALOG.length, 27);
  assert.equal(new Set(NODE_FLOW_IMAGE_CATALOG.map((entry) => entry.id)).size, 27);
  for (const id of [
    "nano-banana-flash-lite",
    "doubao-seedream-4.0",
    "flux-kontext-max",
    "flux-kontext-pro",
    "midjourney-niji7",
  ]) {
    const entry = NODE_FLOW_IMAGE_CATALOG.find((item) => item.id === id);
    assert.ok(entry);
    assert.equal("model" in entry, false);
  }
  assert.equal(getNodeFlowImageModelDefaults("nano-banana-pro"), null);
  assert.equal(getNodeFlowImageModelDefaults("midjourney-v8.2"), null);
});

test("all enabled catalogue defaults satisfy the actual generation contract", () => {
  let enabled = 0;
  for (const entry of NODE_FLOW_IMAGE_CATALOG) {
    if (!("model" in entry) || "pending" in entry) continue;
    const image = getNodeFlowImageModelDefaults(entry.model);
    assert.ok(image);
    const result = resolveNodeFlowImageGeneration({ draft: { prompt: "", count: 1, image } }, 0);
    assert.equal(result.input.model, entry.model);
    assert.ok(result.microUsd > 0);
    enabled++;
  }
  assert.equal(enabled, 10);
});

test("new image geometry uses its own initial ratio without moving the placement anchor", () => {
  const image = {
    ...getNodeFlowImageModelDefaults("seedream-5-lite")!,
    aspectRatio: "3:4" as const,
  };
  const position = { x: 480, y: 125.5 };
  const node = createNodeFlowNode("image", position, { image, count: 2 });
  assert.deepEqual(getNodeFlowNodeSize(node), { width: 250, height: 333 });
  assert.deepEqual(node.position, position);
  assert.deepEqual(node.draft, { prompt: "", count: 2, image });
  const media = {
    id: "upload",
    url: "https://img.berryon.ai/upload.png",
    width: 1600,
    height: 900,
  };
  const uploaded = createNodeFlowNode("image", position, { image, media });
  assert.equal(uploaded.size, undefined);
  assert.deepEqual(getNodeFlowNodeSize(uploaded), { width: 444, height: 250 });
});

test("new preferences do not backfill legacy nodes or change non-image defaults", () => {
  const legacy = createNodeFlowNode("image", { x: 0, y: 0 }, { count: 3 });
  assert.equal(legacy.draft.image, undefined);
  assert.equal(legacy.size, undefined);
  assert.equal(resolveNodeFlowImageGeneration(legacy, 0).input.quality, "medium");
  const image = getNodeFlowImageModelDefaults("seedream-5-lite")!;
  const video = createNodeFlowNode("video", { x: 0, y: 0 }, { image });
  assert.equal(video.draft.image, undefined);
  assert.deepEqual(getNodeFlowNodeSize(video), { width: 444, height: 250 });
});
