import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import {
  collectCanvasTaskPrompts,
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
  assert.equal(restored.length, 1);
  assert.deepEqual(restored[0]?.content[0], {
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
  const legacy = task({ requestPayload: { prompt: "compiled legacy prompt" } });
  const prompts = collectCanvasTaskPrompts([
    { meta: { taskId: legacy.id, prompt: "canvas prompt" } },
  ]);
  assert.equal(toDirectGenerationMessages([legacy], prompts)[0]?.content[0]?.type, "text");
  const restored = toDirectGenerationMessages([legacy], prompts);
  assert.deepEqual(restored[0]?.content, [{ type: "text", content: "canvas prompt" }]);
  assert.equal(restored[1]?.content[0]?.type, "generation_task");
  if (restored[1]?.content[0]?.type === "generation_task") {
    assert.equal(restored[1].content[0].prompt, "compiled legacy prompt");
  }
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
    [direct[0]?.id, agent.id],
  );
});
