import assert from "node:assert/strict";
import test from "node:test";
import { nodeFlowDocumentSchema } from "@repo/shared";
import type { StudioTask } from "./studio-api";
import { createStudioFlowDocument } from "./studio-flow-document";

const MEDIA_ID = "00000000-0000-4000-8000-000000000101";
const URL = "https://img.berryon.ai/generation-results/task/0";

function task(overrides: Partial<StudioTask>): StudioTask {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    type: "video_generate",
    generation: null,
    results: [{ mediaId: MEDIA_ID, url: URL, mediaType: "video", width: 1280, height: 720 }],
    ...overrides,
  } as StudioTask;
}

test("a Studio video opens as one valid video node with its media", () => {
  const document = createStudioFlowDocument(task({}), MEDIA_ID, "Video");
  assert.ok(document);
  assert.equal(nodeFlowDocumentSchema.safeParse(document).success, true);
  assert.equal(document.nodes.length, 1);
  assert.equal(document.nodes[0]?.type, "video");
  assert.equal(document.nodes[0]?.title, "Video");
  assert.deepEqual(document.nodes[0]?.media, { id: MEDIA_ID, url: URL, width: 1280, height: 720 });
});

test("long prompts are cut to the node title limit", () => {
  const generation = { kind: "image", prompt: "word ".repeat(100) } as StudioTask["generation"];
  const document = createStudioFlowDocument(task({ generation }), MEDIA_ID, "Image");
  assert.equal(document?.nodes[0]?.title.length, 200);
  assert.equal(nodeFlowDocumentSchema.safeParse(document).success, true);
});

test("a result that is not part of the task is rejected", () => {
  assert.equal(createStudioFlowDocument(task({}), "missing", "Video"), null);
  assert.equal(createStudioFlowDocument(task({ results: [] }), MEDIA_ID, "Video"), null);
});
