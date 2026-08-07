import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import {
  RUNNING_CANCEL_AFTER_MS,
  isRunningCancelEligible,
  isTaskCancellable,
} from "./use-task-cancellable";

const NOW = Date.parse("2026-08-07T10:00:00.000Z");

function makeTask(overrides: Partial<GenerationTaskSummary> = {}): GenerationTaskSummary {
  return {
    id: randomUUID(),
    projectId: randomUUID(),
    userId: "user-1",
    type: "image_generate",
    source: "ui",
    status: "running",
    priority: 0,
    requestPayload: {
      prompt: "A quiet workspace",
      model: "gpt-image-2",
    },
    provider: "apimart",
    providerModel: "gpt-image-2",
    providerTaskId: "apimart-task-1",
    providerRequestId: null,
    creditsReserved: 50,
    creditsReservationStatus: "reserved",
    errorCode: null,
    errorMessage: null,
    attemptCount: 0,
    queuePosition: 0,
    etaSeconds: null,
    results: null,
    startedAt: new Date(NOW - 2 * 60 * 1000).toISOString(),
    finishedAt: null,
    heartbeatAt: new Date(NOW).toISOString(),
    createdAt: new Date(NOW - 2 * 60 * 1000).toISOString(),
    updatedAt: new Date(NOW).toISOString(),
    ...overrides,
  };
}

test("running task is not cancellable before 3 minutes", () => {
  const task = makeTask();
  assert.equal(isRunningCancelEligible(task, NOW), false);
  assert.equal(isTaskCancellable(task, NOW), false);
});

test("running task becomes cancellable at or past 3 minutes", () => {
  const atThreeMinutes = makeTask({
    startedAt: new Date(NOW - RUNNING_CANCEL_AFTER_MS).toISOString(),
  });
  assert.equal(isRunningCancelEligible(atThreeMinutes, NOW), true);
  assert.equal(isTaskCancellable(atThreeMinutes, NOW), true);

  const pastThreeMinutes = makeTask({
    startedAt: new Date(NOW - 4 * 60 * 1000).toISOString(),
  });
  assert.equal(isRunningCancelEligible(pastThreeMinutes, NOW), true);
  assert.equal(isTaskCancellable(pastThreeMinutes, NOW), true);
});

test("running cancel window flips after the running task crosses 3 minutes", () => {
  const task = makeTask();
  assert.equal(isRunningCancelEligible(task, NOW), false);
  assert.equal(
    isRunningCancelEligible(task, NOW + RUNNING_CANCEL_AFTER_MS),
    true,
  );
});

test("queued tasks are cancellable, missing tasks are not", () => {
  const queued = makeTask({ status: "queued", startedAt: null });
  assert.equal(isTaskCancellable(queued, NOW), true);
  assert.equal(isTaskCancellable(undefined, NOW), false);
});

test("running task without startedAt is never cancellable", () => {
  const task = makeTask({ startedAt: null });
  assert.equal(isRunningCancelEligible(task, NOW), false);
  assert.equal(isTaskCancellable(task, NOW), false);
});
