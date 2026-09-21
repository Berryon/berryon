import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import {
  getGenerationTaskActionKind,
  getGenerationTaskErrorMessage,
  getGenerationTaskStatusKey,
  getGenerationTaskStatusLabel,
  getRecentTaskSummary,
  isGenerationTaskSubmissionUnknown,
} from "./generation-task-panel-utils";

function createTask(id: string, overrides: Partial<GenerationTaskSummary>): GenerationTaskSummary {
  return {
    id,
    projectId: "84ed6214-e383-4b12-93a1-5956bd17b9b5",
    userId: "dev-user-00000000-0000-0000-0000-000000000000",
    type: "image_generate",
    source: "ui",
    status: "queued",
    priority: 0,
    requestPayload: { prompt: `prompt-${id}` },
    provider: "fal",
    providerModel: "nano-banana-2",
    providerTaskId: null,
    providerRequestId: null,
    creditsReserved: 50,
    creditsReservationStatus: "reserved",
    errorCode: null,
    errorMessage: null,
    attemptCount: 0,
    queuePosition: null,
    etaSeconds: null,
    results: null,
    startedAt: null,
    finishedAt: null,
    heartbeatAt: null,
    createdAt: "2026-03-22T15:00:00.000Z",
    updatedAt: "2026-03-22T15:00:00.000Z",
    ...overrides,
  };
}

test("getGenerationTaskActionKind exposes only the phase-2 actions we support", () => {
  assert.equal(getGenerationTaskActionKind("queued"), "cancel");
  assert.equal(getGenerationTaskActionKind("failed"), null);
  assert.equal(getGenerationTaskActionKind("running"), null);
  assert.equal(getGenerationTaskActionKind("succeeded"), null);
  assert.equal(getGenerationTaskActionKind("cancelled"), null);
});

test("recent task summaries prefer explicit outcome details", () => {
  assert.equal(
    getRecentTaskSummary(
      createTask("failed", { status: "failed", errorMessage: "provider timeout" }),
      {
        imageReady: "Image ready on canvas",
        videoReady: "Video ready on canvas",
        cancelled: "Task cancelled",
        contentPolicy: "This prompt was blocked by the generation safety policy.",
      },
    ),
    "provider timeout",
  );

  assert.equal(
    getRecentTaskSummary(createTask("cancelled", { status: "cancelled" }), {
      imageReady: "Image ready on canvas",
      videoReady: "Video ready on canvas",
      cancelled: "Task cancelled",
      contentPolicy: "This prompt was blocked by the generation safety policy.",
    }),
    "Task cancelled",
  );

  assert.equal(
    getRecentTaskSummary(createTask("done", { status: "succeeded", type: "video_generate" }), {
      imageReady: "Image ready on canvas",
      videoReady: "Video ready on canvas",
      cancelled: "Task cancelled",
      contentPolicy: "This prompt was blocked by the generation safety policy.",
    }),
    "Video ready on canvas",
  );
});

test("generation task error messages localize known provider error codes", () => {
  const task = createTask("failed-policy", {
    status: "failed",
    errorCode: "PROVIDER_CONTENT_POLICY",
    errorMessage: "Unprocessable Entity",
  });

  assert.equal(
    getGenerationTaskErrorMessage(task, {
      contentPolicy: "This prompt was blocked by the generation safety policy.",
    }),
    "This prompt was blocked by the generation safety policy.",
  );
});

test("delivery timeout describes our missed deadline instead of claiming a provider failure", () => {
  assert.equal(
    getGenerationTaskErrorMessage(
      { errorCode: "generation_delivery_timeout", errorMessage: "old provider error" },
      { contentPolicy: "Blocked", deliveryTimeout: "Delivery timed out; refunded." },
    ),
    "Delivery timed out; refunded.",
  );
  assert.equal(
    getGenerationTaskStatusKey({ status: "running", executionPhase: "materializing" }),
    "rail.taskPhases.materializing",
  );
  assert.equal(
    getGenerationTaskStatusKey({ status: "failed", executionPhase: "waiting_provider" }),
    "rail.taskStatuses.failed",
  );
});

test("status labels stay presentation-safe for the panel", () => {
  assert.equal(getGenerationTaskStatusLabel("awaiting_submission"), "Not generated");
  assert.equal(getGenerationTaskStatusLabel("queued"), "Queued");
  assert.equal(getGenerationTaskStatusLabel("running"), "Running");
  assert.equal(getGenerationTaskStatusLabel("succeeded"), "Done");
  assert.equal(getGenerationTaskStatusLabel("failed"), "Failed");
  assert.equal(getGenerationTaskStatusLabel("cancelled"), "Cancelled");
});

test("submission_unknown is only a running task state", () => {
  assert.equal(
    isGenerationTaskSubmissionUnknown(
      createTask("submission-unknown", {
        status: "running",
        executionPhase: "submission_unknown",
      }),
    ),
    true,
  );
  assert.equal(
    isGenerationTaskSubmissionUnknown(
      createTask("finished", { status: "failed", executionPhase: "submission_unknown" }),
    ),
    false,
  );
});
