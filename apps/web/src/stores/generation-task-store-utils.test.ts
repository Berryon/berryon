import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { GenerationTaskStatusUpdate, GenerationTaskSummary } from "@repo/shared";
import { type CanvasGenerationTask, mergeTask } from "./generation-task-store-utils";

function makeTask(overrides: Partial<GenerationTaskSummary> = {}): CanvasGenerationTask {
  const id = overrides.id ?? randomUUID();
  return {
    id,
    projectId: randomUUID(),
    userId: "user-1",
    type: "image_generate",
    source: "ui",
    status: "queued",
    priority: 0,
    requestPayload: {
      prompt: "A quiet workspace",
      model: "nano-banana-2",
      projectId: randomUUID(),
    },
    provider: "fal",
    providerModel: "nano-banana-2",
    providerTaskId: null,
    providerRequestId: null,
    creditsReserved: 50,
    creditsReservationStatus: "reserved",
    errorCode: null,
    errorMessage: null,
    attemptCount: 0,
    queuePosition: 2,
    etaSeconds: 90,
    results: null,
    startedAt: null,
    finishedAt: null,
    heartbeatAt: null,
    createdAt: "2026-06-25T00:00:00.000Z",
    updatedAt: "2026-06-25T00:00:00.000Z",
    shapeIds: ["shape:1"],
    ...overrides,
  };
}

test("mergeTask preserves full task fields when applying lightweight status updates", () => {
  const existing = makeTask();
  const update: GenerationTaskStatusUpdate = {
    id: existing.id,
    projectId: existing.projectId,
    userId: existing.userId,
    type: existing.type,
    source: existing.source,
    status: "succeeded",
    priority: existing.priority,
    provider: existing.provider,
    providerModel: existing.providerModel,
    providerTaskId: "fal-task-1",
    providerRequestId: "fal-request-1",
    creditsReserved: existing.creditsReserved,
    creditsReservationStatus: "consumed",
    errorCode: null,
    errorMessage: null,
    attemptCount: 1,
    queuePosition: null,
    etaSeconds: null,
    results: [
      {
        mediaId: randomUUID(),
        url: "https://cdn.example.com/result.png",
        mediaType: "image",
      },
    ],
    startedAt: "2026-06-25T00:00:01.000Z",
    finishedAt: "2026-06-25T00:00:10.000Z",
    heartbeatAt: "2026-06-25T00:00:09.000Z",
    createdAt: existing.createdAt,
    updatedAt: "2026-06-25T00:00:10.000Z",
  };

  const merged = mergeTask(existing, update);

  assert.ok(merged);
  assert.equal(merged.status, "succeeded");
  assert.deepEqual(merged.requestPayload, existing.requestPayload);
  assert.deepEqual(merged.shapeIds, existing.shapeIds);
  assert.equal(merged.queuePosition, existing.queuePosition);
  assert.equal(merged.results?.length, 1);
});
