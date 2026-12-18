import assert from "node:assert/strict";
import test from "node:test";
import { generateImageSchema, IMAGE_MODEL_LIST, IMAGE_MODEL_PRICING_MAP } from "@repo/shared";
import { env } from "@/env";
import { createNodeFlowNode, getNodeFlowNodeSize } from "./node-flow.ts";
import { getNodeFlowImageModelDefaults, NODE_FLOW_IMAGE_MODELS } from "./node-flow-image-models.ts";
import { resolveNodeFlowImageGeneration } from "./node-flow-image-settings.ts";

test("the node canvas lists every registry image model its draft can send, and nothing else", () => {
  // Long images need options unavailable in node drafts. Cloud also requires a price binding.
  assert.deepEqual(
    NODE_FLOW_IMAGE_MODELS.map((model) => model.id),
    IMAGE_MODEL_LIST.filter(
      (model) => !model.longImage && (env.VITE_SELF_HOST_MODE || IMAGE_MODEL_PRICING_MAP[model.id]),
    ).map((model) => model.id),
  );
  assert.equal(getNodeFlowImageModelDefaults("kling-v4-long-image"), null);
});

test("every self-host image model's defaults pass the node check and API schema without a price", (t) => {
  const previous = env.VITE_SELF_HOST_MODE;
  t.after(() => {
    env.VITE_SELF_HOST_MODE = previous;
  });
  env.VITE_SELF_HOST_MODE = true;
  for (const model of IMAGE_MODEL_LIST) {
    if (model.longImage) continue;
    const image = getNodeFlowImageModelDefaults(model.id);
    assert.ok(image, model.id);
    const result = resolveNodeFlowImageGeneration({ draft: { prompt: "", count: 1, image } }, 0);
    assert.equal(result.input.model, model.id);
    assert.equal(result.microUsd, 0, model.id);
    const request = generateImageSchema.safeParse({
      projectId: "00000000-0000-4000-8000-000000000000",
      ...result.input,
      prompt: "a lighthouse",
      referenceImages: [],
    });
    assert.equal(request.success, true, `${model.id}: ${request.error?.message}`);
  }
});

test("Midjourney models start from their plain (non-HD) options", () => {
  const image = getNodeFlowImageModelDefaults("midjourney-v8.2");
  assert.deepEqual(image?.midjourneyOptions, { hd: false, raw: false, referenceStrength: 1 });
  assert.equal(image?.imageSize, "1K");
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

test("image preflight respects the API's reference limit even when the provider accepts more", () => {
  const image = getNodeFlowImageModelDefaults("gpt-image-2.6-flare")!;
  const node = { draft: { prompt: "Draw", count: 1 as const, image } };
  assert.equal(resolveNodeFlowImageGeneration(node, 14).maxReferenceImages, 14);
  assert.throws(() => resolveNodeFlowImageGeneration(node, 15), /tooManyInputs/);
});
