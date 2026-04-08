import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import {
  collectPendingGenerationBindings,
  getGenerationTaskResolutionToasts,
  getResultForBinding,
} from "./generation-task-sync-utils";

const copy = {
  imageReady: "Image ready on canvas",
  videoReady: "Video ready on canvas",
  cancelled: "Task cancelled",
  imageFailed: "Image task failed",
  videoFailed: "Video task failed",
};

function createTask(
  id: string,
  overrides: Partial<GenerationTaskSummary> = {},
): GenerationTaskSummary {
  return {
    id,
    projectId: "84ed6214-e383-4b12-93a1-5956bd17b9b5",
    userId: "user-1",
    type: "image_generate",
    status: "queued",
    priority: 0,
    requestPayload: { prompt: "hello" },
    provider: "fal",
    providerModel: "nano-banana-2",
    providerTaskId: null,
    creditsReserved: 50,
    creditsReservationStatus: "reserved",
    errorCode: null,
    errorMessage: null,
    attemptCount: 0,
    queuePosition: 0,
    etaSeconds: 90,
    resultImageId: null,
    resultImageIds: null,
    resultVideoId: null,
    resultUrl: null,
    resultUrls: null,
    startedAt: null,
    finishedAt: null,
    heartbeatAt: null,
    createdAt: "2026-03-22T00:00:00.000Z",
    updatedAt: "2026-03-22T00:00:00.000Z",
    ...overrides,
  };
}

test("getGenerationTaskResolutionToasts ignores first observation and unchanged statuses", () => {
  const tasks = [createTask("queued-1"), createTask("done-1", { status: "succeeded" })];
  const previousStatuses = new Map<string, GenerationTaskSummary["status"]>([
    ["queued-1", "queued"],
  ]);

  const toasts = getGenerationTaskResolutionToasts(tasks, previousStatuses, copy);

  assert.deepEqual(toasts, []);
});

test("getGenerationTaskResolutionToasts emits success, failure, and cancellation messages", () => {
  const previousStatuses = new Map<string, GenerationTaskSummary["status"]>([
    ["done-1", "running"],
    ["failed-1", "queued"],
    ["cancelled-1", "queued"],
  ]);
  const tasks = [
    createTask("done-1", {
      status: "succeeded",
      type: "video_generate",
      resultVideoId: "6e9eff1d-6496-4ff1-9eff-0aa4ef14d739",
    }),
    createTask("failed-1", {
      status: "failed",
      errorMessage: "provider timeout",
    }),
    createTask("cancelled-1", {
      status: "cancelled",
    }),
  ];

  const toasts = getGenerationTaskResolutionToasts(tasks, previousStatuses, copy);

  assert.deepEqual(toasts, [
    {
      taskId: "done-1",
      status: "succeeded",
      message: "Video ready on canvas",
    },
    {
      taskId: "failed-1",
      status: "failed",
      message: "provider timeout",
    },
    {
      taskId: "cancelled-1",
      status: "cancelled",
      message: "Task cancelled",
    },
  ]);
});

test("getGenerationTaskResolutionToasts falls back to generic failure copy when needed", () => {
  const previousStatuses = new Map<string, GenerationTaskSummary["status"]>([
    ["failed-video", "running"],
  ]);
  const tasks = [
    createTask("failed-video", {
      type: "video_generate",
      status: "failed",
      errorMessage: null,
    }),
  ];

  const toasts = getGenerationTaskResolutionToasts(tasks, previousStatuses, copy);

  assert.deepEqual(toasts, [
    {
      taskId: "failed-video",
      status: "failed",
      message: "Video task failed",
    },
  ]);
});

test("collectPendingGenerationBindings only returns shapes with pending generation bindings", () => {
  const bindings = collectPendingGenerationBindings([
    {
      id: "shape:pending-image",
      type: "image",
      meta: {
        source: "generating",
        generation: {
          version: 1,
          taskId: "task-1",
          outputIndex: 0,
          status: "pending",
          mediaType: "image",
        },
      },
    },
    {
      id: "shape:done-image",
      type: "image",
      meta: {
        source: "ai-generated",
        generation: {
          version: 1,
          taskId: "task-2",
          outputIndex: 0,
          status: "succeeded",
          mediaType: "image",
          mediaId: "image-2",
        },
      },
    },
    {
      id: "shape:uploaded",
      type: "image",
      meta: {
        source: "uploaded",
      },
    },
  ]);

  assert.deepEqual(bindings, [
    {
      shapeId: "shape:pending-image",
      taskId: "task-1",
      outputIndex: 0,
      mediaType: "image",
    },
  ]);
});

test("collectPendingGenerationBindings skips inpaint shapes without generation binding", () => {
  const bindings = collectPendingGenerationBindings([
    {
      id: "shape:inpaint",
      type: "image",
      meta: {
        source: "generating",
        modelId: "inpaint",
        prompt: "fix background",
      },
    },
  ]);
  assert.deepEqual(bindings, []);
});

test("getResultForBinding selects the correct batch result by output index", () => {
  const result = getResultForBinding(
    createTask("task-batch", {
      status: "succeeded",
      resultImageId: "image-0",
      resultImageIds: ["image-0", "image-1", "image-2"],
      resultUrl: "https://example.com/0.png",
      resultUrls: [
        "https://example.com/0.png",
        "https://example.com/1.png",
        "https://example.com/2.png",
      ],
    }),
    {
      shapeId: "shape:second",
      taskId: "task-batch",
      outputIndex: 1,
      mediaType: "image",
    },
  );

  assert.deepEqual(result, {
    kind: "image",
    mediaId: "image-1",
    resultUrl: "https://example.com/1.png",
  });
});

test("getResultForBinding returns null when a pending binding points past available results", () => {
  const result = getResultForBinding(
    createTask("task-short", {
      status: "succeeded",
      resultImageId: "image-0",
      resultImageIds: ["image-0"],
      resultUrl: "https://example.com/0.png",
      resultUrls: ["https://example.com/0.png"],
    }),
    {
      shapeId: "shape:missing",
      taskId: "task-short",
      outputIndex: 3,
      mediaType: "image",
    },
  );

  assert.equal(result, null);
});
