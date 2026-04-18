import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import {
  canApplyTaskToCanvas,
  getGenerationTaskActionKind,
  getGenerationTaskStatusLabel,
  getRecentTaskSummary,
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
      },
    ),
    "provider timeout",
  );

  assert.equal(
    getRecentTaskSummary(createTask("cancelled", { status: "cancelled" }), {
      imageReady: "Image ready on canvas",
      videoReady: "Video ready on canvas",
      cancelled: "Task cancelled",
    }),
    "Task cancelled",
  );

  assert.equal(
    getRecentTaskSummary(createTask("done", { status: "succeeded", type: "video_generate" }), {
      imageReady: "Image ready on canvas",
      videoReady: "Video ready on canvas",
      cancelled: "Task cancelled",
    }),
    "Video ready on canvas",
  );
});

test("status labels stay presentation-safe for the panel", () => {
  assert.equal(getGenerationTaskStatusLabel("queued"), "Queued");
  assert.equal(getGenerationTaskStatusLabel("running"), "Running");
  assert.equal(getGenerationTaskStatusLabel("succeeded"), "Done");
  assert.equal(getGenerationTaskStatusLabel("failed"), "Failed");
  assert.equal(getGenerationTaskStatusLabel("cancelled"), "Cancelled");
});

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-04-18T12:00:00.000Z").getTime();

test("canApplyTaskToCanvas returns false when status is not succeeded", () => {
  for (const status of ["queued", "running", "failed", "cancelled"] as const) {
    const task = createTask("t1", {
      status,
      results: [
        { url: "https://cdn/x.png", mediaType: "image", mediaId: "m1" },
      ],
      finishedAt: new Date(NOW - 1000).toISOString(),
    });
    assert.equal(
      canApplyTaskToCanvas(task, new Set(), NOW),
      false,
      `status=${status}`,
    );
  }
});

test("canApplyTaskToCanvas returns false when results are null or empty", () => {
  const base = createTask("t1", {
    status: "succeeded",
    finishedAt: new Date(NOW - 1000).toISOString(),
  });
  assert.equal(
    canApplyTaskToCanvas({ ...base, results: null }, new Set(), NOW),
    false,
  );
  assert.equal(
    canApplyTaskToCanvas({ ...base, results: [] }, new Set(), NOW),
    false,
  );
});

test("canApplyTaskToCanvas returns false when finishedAt is older than 24h", () => {
  const task = createTask("t1", {
    status: "succeeded",
    results: [{ url: "https://cdn/x.png", mediaType: "image", mediaId: "m1" }],
    finishedAt: new Date(NOW - TWENTY_FOUR_HOURS_MS - 1).toISOString(),
  });
  assert.equal(canApplyTaskToCanvas(task, new Set(), NOW), false);
});

test("canApplyTaskToCanvas returns false when canvas already has a shape for the task", () => {
  const task = createTask("t1", {
    status: "succeeded",
    results: [{ url: "https://cdn/x.png", mediaType: "image", mediaId: "m1" }],
    finishedAt: new Date(NOW - 1000).toISOString(),
  });
  assert.equal(canApplyTaskToCanvas(task, new Set(["t1"]), NOW), false);
});

test("canApplyTaskToCanvas returns true when all conditions are satisfied", () => {
  const task = createTask("t1", {
    status: "succeeded",
    results: [{ url: "https://cdn/x.png", mediaType: "image", mediaId: "m1" }],
    finishedAt: new Date(NOW - 1000).toISOString(),
  });
  assert.equal(canApplyTaskToCanvas(task, new Set(), NOW), true);
});

test("canApplyTaskToCanvas falls back to updatedAt when finishedAt is null", () => {
  const task = createTask("t1", {
    status: "succeeded",
    results: [{ url: "https://cdn/x.png", mediaType: "image", mediaId: "m1" }],
    finishedAt: null,
    updatedAt: new Date(NOW - 1000).toISOString(),
  });
  assert.equal(canApplyTaskToCanvas(task, new Set(), NOW), true);
});
