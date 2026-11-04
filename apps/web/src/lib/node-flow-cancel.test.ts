import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import {
  interpretNodeFlowCancelTasks,
  type NodeFlowCancelServerOutcome,
} from "./node-flow-cancel.ts";

const TASK_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "22222222-2222-4222-8222-222222222222";

function task(
  status: GenerationTaskSummary["status"],
  overrides: Partial<GenerationTaskSummary> = {},
): GenerationTaskSummary {
  return {
    id: TASK_ID,
    projectId: "33333333-3333-4333-8333-333333333333",
    userId: "user-1",
    type: "image_generate",
    source: "ui",
    status,
    priority: 0,
    queuePosition: null,
    etaSeconds: null,
    requestPayload: { prompt: "prompt" },
    provider: "apimart",
    providerModel: "gpt-image-2.5-flare",
    providerTaskId: null,
    providerRequestId: null,
    creditsReserved: 8,
    creditsReservationStatus: "reserved",
    errorCode: null,
    errorMessage: null,
    attemptCount: 1,
    results: null,
    startedAt: null,
    finishedAt: null,
    heartbeatAt: null,
    createdAt: "2026-10-21T00:00:00.000Z",
    updatedAt: "2026-10-21T00:00:00.000Z",
    ...overrides,
  };
}

function interpret(
  tasks: readonly GenerationTaskSummary[],
  taskId = TASK_ID,
): NodeFlowCancelServerOutcome {
  return interpretNodeFlowCancelTasks(tasks, taskId);
}

test("an empty response reports unavailable rather than assuming a successful cancel", () => {
  assert.equal(interpret([]), "unavailable");
});

test("a response without the requested task reports unavailable and ignores other tasks", () => {
  assert.equal(interpret([task("cancelled", { id: OTHER_ID })]), "unavailable");
  assert.equal(interpret([task("running", { id: OTHER_ID })]), "unavailable");
});

test("a server-terminal cancelled task reports cancelled", () => {
  assert.equal(interpret([task("cancelled")]), "cancelled");
  assert.equal(
    interpret([task("cancelled", { creditsReservationStatus: "refunded" })]),
    "cancelled",
  );
});

test("in-flight statuses report requested, including a prior cancellation request", () => {
  assert.equal(interpret([task("queued")]), "requested");
  assert.equal(interpret([task("running")]), "requested");
  assert.equal(
    interpret([task("running", { cancellationRequestedAt: "2026-10-21T00:00:01.000Z" })]),
    "requested",
  );
  // Legacy read-compatibility status; still in flight, so cancellation is only requested.
  assert.equal(interpret([task("awaiting_submission")]), "requested");
});

test("terminal non-cancelled statuses report unavailable instead of a pretend success", () => {
  assert.equal(interpret([task("succeeded")]), "unavailable");
  assert.equal(interpret([task("failed")]), "unavailable");
});

test("matching uses task id even when several tasks are returned in server order", () => {
  const tasks = [task("cancelled", { id: OTHER_ID }), task("cancelled")];
  assert.equal(interpret(tasks), "cancelled");
  assert.equal(interpret(tasks, OTHER_ID), "cancelled");
  assert.equal(interpret(tasks, "55555555-5555-4555-8555-555555555555"), "unavailable");
});
