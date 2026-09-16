import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { GenerationTaskStatusUpdate, GenerationTaskSummary } from "@repo/shared";
import {
  type CanvasGenerationTask,
  mergeTask,
  shouldIncludeTaskPayload,
} from "./generation-task-store-utils";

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

test("mergeTask preserves fields and identity for lightweight status updates", () => {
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
  assert.equal(mergeTask(merged, update), merged);
});

test("payload hydration is retried after failure and stops after a full task succeeds", () => {
  const legacyTask = makeTask();
  assert.equal(
    shouldIncludeTaskPayload(new Map([[legacyTask.id, legacyTask]]), [legacyTask.id]),
    false,
  );

  const videoTask = makeTask({
    requestPayload: {
      projectId: randomUUID(),
      prompt: "Animate the product reveal",
      model: "seedance-2.0",
      aspectRatio: "16:9",
      duration: 5,
      referenceImages: ["data:image/png;base64,AAAA"],
    },
  });
  assert.equal(
    shouldIncludeTaskPayload(new Map([[videoTask.id, videoTask]]), [videoTask.id]),
    false,
  );

  const videoEditTask = makeTask({
    requestPayload: {
      projectId: randomUUID(),
      prompt: "Add the campaign logo",
      videoUrl: "https://cdn.example.com/source.mp4",
      inputDuration: 5,
      inputWidth: 1280,
      inputHeight: 720,
      referenceImages: ["data:image/png;base64,AAAA"],
      resolution: "720p",
      model: "happy-horse",
    },
  });
  assert.equal(
    shouldIncludeTaskPayload(new Map([[videoEditTask.id, videoEditTask]]), [videoEditTask.id]),
    false,
  );

  const synthetic = makeTask({ requestPayload: {} });
  const tasks = new Map([[synthetic.id, synthetic]]);

  assert.equal(shouldIncludeTaskPayload(tasks, [synthetic.id]), true);
  assert.equal(shouldIncludeTaskPayload(tasks, [synthetic.id]), true);

  const hydrated = mergeTask(synthetic, {
    ...synthetic,
    requestPayload: {
      operation: "generate",
      payload: {
        projectId: synthetic.projectId,
        prompt: "A quiet workspace",
        model: "midjourney-v8.2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 4,
      },
    },
  });
  assert.ok(hydrated);
  tasks.set(synthetic.id, hydrated);

  assert.equal(shouldIncludeTaskPayload(tasks, [synthetic.id]), false);
  assert.equal(shouldIncludeTaskPayload(tasks, [synthetic.id], false), false);
});
