import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import {
  getGenerationTaskActionKind,
  getGenerationTaskStatusLabel,
  getRecentTaskSummary,
  splitGenerationTasksForPanel,
} from "./generation-task-panel-utils";

function createTask(id: string, overrides: Partial<GenerationTaskSummary>): GenerationTaskSummary {
  return {
    id,
    projectId: "84ed6214-e383-4b12-93a1-5956bd17b9b5",
    userId: "dev-user-00000000-0000-0000-0000-000000000000",
    type: "image_generate",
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
    resultImageId: null,
    resultVideoId: null,
    resultUrl: null,
    startedAt: null,
    finishedAt: null,
    heartbeatAt: null,
    createdAt: "2026-03-22T15:00:00.000Z",
    updatedAt: "2026-03-22T15:00:00.000Z",
    ...overrides,
  };
}

test("splitGenerationTasksForPanel separates active and recent tasks", () => {
  const queued = createTask("queued", {
    status: "queued",
    updatedAt: "2026-03-22T15:00:01.000Z",
  });
  const running = createTask("running", {
    status: "running",
    updatedAt: "2026-03-22T15:00:02.000Z",
  });
  const succeeded = createTask("succeeded", {
    status: "succeeded",
    updatedAt: "2026-03-22T15:00:03.000Z",
  });
  const failed = createTask("failed", {
    status: "failed",
    updatedAt: "2026-03-22T15:00:04.000Z",
  });

  const sections = splitGenerationTasksForPanel([queued, running, succeeded, failed]);

  assert.deepEqual(
    sections.active.map((task) => task.id),
    ["running", "queued"],
  );
  assert.deepEqual(
    sections.recent.map((task) => task.id),
    ["failed", "succeeded"],
  );
});

test("splitGenerationTasksForPanel caps recent tasks to the requested limit", () => {
  const tasks = Array.from({ length: 5 }, (_, index) =>
    createTask(`done-${index}`, {
      status: "succeeded",
      updatedAt: `2026-03-22T15:00:0${index}.000Z`,
    }),
  );

  const sections = splitGenerationTasksForPanel(tasks, { recentLimit: 3 });

  assert.deepEqual(
    sections.recent.map((task) => task.id),
    ["done-4", "done-3", "done-2"],
  );
});

test("getGenerationTaskActionKind exposes only the phase-2 actions we support", () => {
  assert.equal(getGenerationTaskActionKind("queued"), "cancel");
  assert.equal(getGenerationTaskActionKind("failed"), "retry");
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
