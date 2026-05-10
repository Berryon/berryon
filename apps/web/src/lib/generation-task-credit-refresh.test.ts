import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import { shouldRefreshUserCreditsForTaskUpdate } from "./generation-task-credit-refresh";

const TASK_ID = "00000000-0000-4000-8000-000000000001";

function makeTask(overrides: Partial<GenerationTaskSummary> = {}): GenerationTaskSummary {
  return {
    id: TASK_ID,
    projectId: "00000000-0000-4000-8000-000000000002",
    userId: "user-1",
    type: "image_generate",
    source: "ui",
    status: "queued",
    priority: 0,
    requestPayload: {
      operation: "generate",
      payload: {},
    },
    provider: "fal",
    providerModel: "gpt-image-2",
    providerTaskId: null,
    providerRequestId: null,
    creditsReserved: 8,
    creditsReservationStatus: "reserved",
    errorCode: null,
    errorMessage: null,
    attemptCount: 0,
    queuePosition: 1,
    etaSeconds: 30,
    results: null,
    startedAt: null,
    finishedAt: null,
    heartbeatAt: null,
    createdAt: "2026-05-10T00:00:00.000Z",
    updatedAt: "2026-05-10T00:00:00.000Z",
    ...overrides,
  };
}

test("shouldRefreshUserCreditsForTaskUpdate refreshes when a new reserved task arrives", () => {
  assert.equal(shouldRefreshUserCreditsForTaskUpdate(undefined, makeTask()), true);
});

test("shouldRefreshUserCreditsForTaskUpdate refreshes when agent placeholder becomes reserved", () => {
  const pendingTask = makeTask({
    creditsReserved: 0,
    creditsReservationStatus: "pending",
  });
  const reservedTask = makeTask({
    creditsReserved: 8,
    creditsReservationStatus: "reserved",
  });

  assert.equal(shouldRefreshUserCreditsForTaskUpdate(pendingTask, reservedTask), true);
});

test("shouldRefreshUserCreditsForTaskUpdate refreshes when reserved credits are refunded", () => {
  const reservedTask = makeTask();
  const refundedTask = makeTask({
    status: "failed",
    creditsReservationStatus: "refunded",
  });

  assert.equal(shouldRefreshUserCreditsForTaskUpdate(reservedTask, refundedTask), true);
});

test("shouldRefreshUserCreditsForTaskUpdate does not refresh when reservation is consumed", () => {
  const reservedTask = makeTask({
    status: "running",
  });
  const consumedTask = makeTask({
    status: "succeeded",
    creditsReservationStatus: "consumed",
  });

  assert.equal(shouldRefreshUserCreditsForTaskUpdate(reservedTask, consumedTask), false);
});
