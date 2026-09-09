import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import {
  collectCanvasTaskPrompts,
  findGenerationResultShapeId,
  mergeProjectActivityMessages,
  toDirectGenerationMessages,
} from "./chat-direct-generation-history";

function task(overrides: Partial<GenerationTaskSummary> = {}): GenerationTaskSummary {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    projectId: "22222222-2222-4222-8222-222222222222",
    userId: "user-1",
    type: "image_generate",
    source: "ui",
    status: "succeeded",
    priority: 0,
    requestPayload: {
      operation: "generate",
      payload: {
        projectId: "22222222-2222-4222-8222-222222222222",
        prompt: "compiled prompt",
        aspectRatio: "1:1",
        imageSize: "1K",
        model: "nano-banana-2",
        numberOfImages: 1,
      },
    },
    provider: "apimart",
    providerModel: "nano-banana-2",
    providerTaskId: null,
    providerRequestId: null,
    creditsReserved: 1,
    creditsReservationStatus: "consumed",
    errorCode: null,
    errorMessage: null,
    attemptCount: 1,
    queuePosition: null,
    etaSeconds: null,
    results: [],
    startedAt: null,
    finishedAt: null,
    heartbeatAt: null,
    createdAt: "2026-08-23T01:00:00.000Z",
    updatedAt: "2026-08-23T01:01:00.000Z",
    ...overrides,
  };
}

test("restores the provider prompt on the direct generation task card", () => {
  const restored = toDirectGenerationMessages([task()]);
  assert.equal(restored.length, 2);
  assert.equal(restored[0]?.mode, "image");
  assert.deepEqual(restored[0]?.content[0], { type: "text", content: "compiled prompt" });
  assert.deepEqual(restored[1]?.content[0], {
    type: "generation_task",
    taskId: "11111111-1111-4111-8111-111111111111",
    mediaType: "image",
    status: "succeeded",
    prompt: "compiled prompt",
    aspectRatio: "1:1",
    results: [],
    error: undefined,
  });
});

test("restores legacy UI tasks with the original prompt kept on the canvas", () => {
  const references = ["https://example.com/one.png", "https://example.com/two.png"];
  const legacy = task({
    requestPayload: {
      prompt: "compiled legacy prompt",
      referenceImages: references,
    },
  });
  const prompts = collectCanvasTaskPrompts([
    { meta: { taskId: legacy.id, prompt: "canvas prompt" } },
  ]);
  const restored = toDirectGenerationMessages([legacy], prompts);
  assert.deepEqual(
    restored[0]?.content.map((segment) => segment.type),
    ["references", "text"],
  );
  assert.deepEqual(
    restored[0]?.content[0]?.type === "references"
      ? restored[0].content[0].items.map((item) => item.url)
      : [],
    references,
  );
  assert.deepEqual(restored[0]?.content[1], { type: "text", content: "canvas prompt" });
  assert.equal(restored[1]?.content[0]?.type, "generation_task");
  if (restored[1]?.content[0]?.type === "generation_task") {
    assert.equal(restored[1].content[0].prompt, "compiled legacy prompt");
  }
});

test("restores video start and end frames even without a canvas prompt", () => {
  const video = task({
    type: "video_generate",
    requestPayload: {
      prompt: "video prompt",
      startImage: "https://example.com/start.png",
      endImage: "https://example.com/end.png",
    },
  });
  const restored = toDirectGenerationMessages([video]);
  assert.deepEqual(
    restored.map((message) => message.mode),
    ["video", "video"],
  );
  assert.deepEqual(
    restored[0]?.content[0]?.type === "references"
      ? restored[0].content[0].items.map((item) => item.url)
      : [],
    ["https://example.com/start.png", "https://example.com/end.png"],
  );
  assert.equal(restored[1]?.content[0]?.type, "generation_task");
});

test("excludes Agent and non-generation UI tasks and keeps mixed history chronological", () => {
  const excludedAgent = task({ source: "agent" });
  const excludedEdit = task({ type: "video_edit" });
  assert.deepEqual(toDirectGenerationMessages([excludedAgent, excludedEdit]), []);

  const direct = toDirectGenerationMessages([task()]);
  const agent = {
    id: "agent-message",
    role: "assistant",
    content: [{ type: "text" as const, content: "later" }],
    createdAt: "2026-08-23T02:00:00.000Z",
  };
  assert.deepEqual(
    mergeProjectActivityMessages([agent], direct).map((message) => message.id),
    [direct[0]?.id, direct[1]?.id, agent.id],
  );
});

test("finds the canvas image bound to the clicked generation result", () => {
  const shapes = [
    {
      id: "shape:first",
      type: "image",
      meta: {
        generation: {
          version: 1,
          taskId: "task-1",
          outputIndex: 0,
          status: "succeeded",
          mediaType: "image",
          mediaId: "media-1",
        },
      },
    },
    {
      id: "shape:second",
      type: "image",
      meta: { taskId: "task-1", imageId: "media-2" },
    },
  ];

  assert.equal(findGenerationResultShapeId(shapes, "task-1", "media-1", 0), "shape:first");
  assert.equal(findGenerationResultShapeId(shapes, "task-1", "media-2", 1), "shape:second");
  assert.equal(findGenerationResultShapeId(shapes, "task-1", "missing", 2), null);
});

test("recovers the original prompt from a completed canvas binding without a legacy taskId", () => {
  const prompts = collectCanvasTaskPrompts([
    {
      meta: {
        prompt: "Add an apple here",
        generation: {
          version: 1,
          taskId: "task-1",
          outputIndex: 0,
          status: "applied",
          mediaType: "image",
          mediaId: "image-1",
        },
      },
    },
  ]);
  assert.equal(prompts.get("task-1"), "Add an apple here");
});
