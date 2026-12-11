import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import type { TLImageShape } from "tldraw";
import { readGenerationBinding } from "@/lib/generation-binding";
import {
  type RemovedPlaceholderGeometry,
  readPlaceholderGeometry,
  restoreLateResultToCanvas,
} from "@/lib/generation-task-retry-canvas";
import { removePlaceholderShape } from "@/lib/image-assets";
import * as generationTaskSyncUtils from "./generation-task-sync-utils";
import {
  collectPendingGenerationBindings,
  findResolvedGenerationShapeId,
  getAgentMediaResultEventsForTask,
  getGenerationTaskAgentOrigin,
  getGenerationTaskResolutionToasts,
  getResultForBinding,
  isLateRecoveredTask,
} from "./generation-task-sync-utils";

const copy = {
  imageReady: "Image ready on canvas",
  videoReady: "Video ready on canvas",
  cancelled: "Task cancelled",
  imageFailed: "Image task failed",
  videoFailed: "Video task failed",
  contentPolicy: "The model service declined this request.",
  outputPolicy: "The generated result was withheld after platform review.",
  deliveryTimeout: "Delivery timed out; refunded.",
  recoveredResult: "Delayed result added to the canvas, with no new charge.",
};

// Stable UUIDs for test data
const TASK_QUEUED = "a0000001-0000-4000-8000-000000000001";
const TASK_DONE = "a0000001-0000-4000-8000-000000000002";
const TASK_FAILED = "a0000001-0000-4000-8000-000000000003";
const TASK_CANCELLED = "a0000001-0000-4000-8000-000000000004";
const TASK_FAILED_VIDEO = "a0000001-0000-4000-8000-000000000005";
const TASK_PENDING = "b0000001-0000-4000-8000-000000000001";
const TASK_SUCCEEDED = "b0000001-0000-4000-8000-000000000002";
const TASK_BATCH = "c0000001-0000-4000-8000-000000000001";
const TASK_SHORT = "c0000001-0000-4000-8000-000000000002";

test("generation task polling returns capped retry delays instead of a terminal stop", () => {
  const getPollDelay = (
    generationTaskSyncUtils as typeof generationTaskSyncUtils & {
      getGenerationTaskPollDelayMs?: (consecutiveFailures: number) => number;
    }
  ).getGenerationTaskPollDelayMs;

  assert.equal(typeof getPollDelay, "function");
  if (!getPollDelay) return;

  assert.deepEqual(
    [0, 1, 2, 3, 4, 20].map((failures) => getPollDelay(failures)),
    [2000, 4000, 8000, 16000, 30000, 30000],
  );
});

test("refunded recovery checks are slower and late success is not claimed to be on canvas", () => {
  assert.equal(generationTaskSyncUtils.getGenerationTaskPollDelayMs(0, false), 30_000);
  const recovered = createTask(TASK_DONE, {
    status: "succeeded",
    reservationStatus: "refunded",
  });
  assert.deepEqual(
    getGenerationTaskResolutionToasts([recovered], new Map([[TASK_DONE, "failed"]]), copy),
    [{ taskId: TASK_DONE, status: "succeeded", message: copy.recoveredResult }],
  );
  assert.deepEqual(getGenerationTaskResolutionToasts([recovered], new Map(), copy), []);
});

function createTask(
  id: string,
  overrides: Partial<GenerationTaskSummary> = {},
): GenerationTaskSummary {
  return {
    id,
    projectId: "84ed6214-e383-4b12-93a1-5956bd17b9b5",
    userId: "user-1",
    type: "image_generate",
    source: "ui",
    status: "queued",
    priority: 0,
    requestPayload: { prompt: "hello" },
    provider: "fal",
    providerModel: "nano-banana-2",
    providerTaskId: null,
    providerRequestId: null,
    reservedMicroUsd: 50,
    reservationStatus: "reserved",
    errorCode: null,
    errorMessage: null,
    attemptCount: 0,
    queuePosition: 0,
    etaSeconds: 90,
    results: null,
    startedAt: null,
    finishedAt: null,
    heartbeatAt: null,
    createdAt: "2026-03-22T00:00:00.000Z",
    updatedAt: "2026-03-22T00:00:00.000Z",
    ...overrides,
  };
}

test("getGenerationTaskResolutionToasts ignores first observation and unchanged statuses", () => {
  const tasks = [createTask(TASK_QUEUED), createTask(TASK_DONE, { status: "succeeded" })];
  const previousStatuses = new Map<string, GenerationTaskSummary["status"]>([
    [TASK_QUEUED, "queued"],
  ]);

  const toasts = getGenerationTaskResolutionToasts(tasks, previousStatuses, copy);

  assert.deepEqual(toasts, []);
});

test("getGenerationTaskResolutionToasts emits failure and cancellation but never claims an unplaced success", () => {
  const previousStatuses = new Map<string, GenerationTaskSummary["status"]>([
    [TASK_DONE, "running"],
    [TASK_FAILED, "queued"],
    [TASK_CANCELLED, "queued"],
  ]);
  const tasks = [
    createTask(TASK_DONE, {
      status: "succeeded",
      type: "video_generate",
      results: [
        {
          mediaId: "6e9eff1d-6496-4ff1-9eff-0aa4ef14d739",
          url: "https://example.com/video.mp4",
          mediaType: "video",
        },
      ],
    }),
    createTask(TASK_FAILED, {
      status: "failed",
      errorCode: "provider_failed",
      errorMessage: "provider timeout",
    }),
    createTask(TASK_CANCELLED, {
      status: "cancelled",
    }),
  ];

  const toasts = getGenerationTaskResolutionToasts(tasks, previousStatuses, copy);

  assert.deepEqual(toasts, [
    {
      taskId: TASK_FAILED,
      status: "failed",
      message: "Image task failed",
    },
    {
      taskId: TASK_CANCELLED,
      status: "cancelled",
      message: "Task cancelled",
    },
  ]);
});

test("getGenerationTaskResolutionToasts falls back to generic failure copy when needed", () => {
  const previousStatuses = new Map<string, GenerationTaskSummary["status"]>([
    [TASK_FAILED_VIDEO, "running"],
  ]);
  const tasks = [
    createTask(TASK_FAILED_VIDEO, {
      type: "video_generate",
      status: "failed",
      errorMessage: null,
    }),
  ];

  const toasts = getGenerationTaskResolutionToasts(tasks, previousStatuses, copy);

  assert.deepEqual(toasts, [
    {
      taskId: TASK_FAILED_VIDEO,
      status: "failed",
      message: "Video task failed",
    },
  ]);
});

test("getGenerationTaskResolutionToasts localizes provider and output review failures", () => {
  const previousStatuses = new Map<string, GenerationTaskSummary["status"]>([
    [TASK_FAILED, "running"],
    [TASK_FAILED_VIDEO, "running"],
  ]);
  const tasks = [
    createTask(TASK_FAILED, {
      status: "failed",
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: "Unprocessable Entity",
    }),
    createTask(TASK_FAILED_VIDEO, {
      status: "failed",
      errorCode: "GENERATION_OUTPUT_BLOCKED",
      errorMessage: "raw output verdict",
    }),
  ];

  const toasts = getGenerationTaskResolutionToasts(tasks, previousStatuses, copy);

  assert.deepEqual(toasts, [
    {
      taskId: TASK_FAILED,
      status: "failed",
      message: copy.contentPolicy,
    },
    {
      taskId: TASK_FAILED_VIDEO,
      status: "failed",
      message: copy.outputPolicy,
    },
  ]);
});

test("getGenerationTaskResolutionToasts treats video_edit as video copy", () => {
  const previousStatuses = new Map<string, GenerationTaskSummary["status"]>([
    [TASK_DONE, "running"],
    [TASK_FAILED_VIDEO, "running"],
  ]);
  const tasks = [
    createTask(TASK_DONE, {
      type: "video_edit",
      status: "succeeded",
      results: [
        {
          mediaId: "6e9eff1d-6496-4ff1-9eff-0aa4ef14d739",
          url: "https://example.com/video-edit.mp4",
          mediaType: "video",
        },
      ],
    }),
    createTask(TASK_FAILED_VIDEO, {
      type: "video_edit",
      status: "failed",
      errorMessage: null,
    }),
  ];

  const toasts = getGenerationTaskResolutionToasts(tasks, previousStatuses, copy);

  assert.deepEqual(toasts, [
    {
      taskId: TASK_FAILED_VIDEO,
      status: "failed",
      message: "Video task failed",
    },
  ]);
});

test("getAgentMediaResultEventsForTask maps successful agent task results into media events", () => {
  const task = createTask(TASK_DONE, {
    source: "agent",
    status: "succeeded",
    providerModel: "nano-banana-2",
    requestPayload: { prompt: "Minimal coffee logo" },
    finishedAt: "2026-05-29T10:01:00.000Z",
    results: [
      {
        mediaId: "6e9eff1d-6496-4ff1-9eff-0aa4ef14d739",
        url: "https://cdn.berryon.ai/result.webp",
        mediaType: "image",
      },
    ],
  });

  const events = getAgentMediaResultEventsForTask(task, "run-1");

  assert.deepEqual(events, [
    {
      id: `${task.id}:media_result:6e9eff1d-6496-4ff1-9eff-0aa4ef14d739`,
      runId: "run-1",
      createdAt: "2026-05-29T10:01:00.000Z",
      type: "media_result",
      payload: {
        mediaType: "image",
        url: "https://cdn.berryon.ai/result.webp",
        taskId: task.id,
        mediaId: "6e9eff1d-6496-4ff1-9eff-0aa4ef14d739",
        prompt: "Minimal coffee logo",
        model: "nano-banana-2",
      },
    },
  ]);
});

test("getAgentMediaResultEventsForTask ignores non-agent or unresolved tasks", () => {
  assert.deepEqual(getAgentMediaResultEventsForTask(createTask(TASK_DONE), "run-1"), []);
  assert.deepEqual(
    getAgentMediaResultEventsForTask(
      createTask(TASK_DONE, {
        source: "agent",
        status: "running",
        results: [
          {
            mediaId: "6e9eff1d-6496-4ff1-9eff-0aa4ef14d739",
            url: "https://cdn.berryon.ai/result.webp",
            mediaType: "image",
          },
        ],
      }),
      "run-1",
    ),
    [],
  );
});

test("getGenerationTaskAgentOrigin reads correlated image and video task metadata", () => {
  const agent = {
    runId: "22222222-2222-4222-8222-222222222222",
    toolCallId: "tool-image",
    toolName: "generate_image",
  };
  const imageTask = createTask(TASK_DONE, {
    source: "agent",
    requestPayload: {
      operation: "generate",
      metadata: { agent },
      payload: { prompt: "Camera paperweight" },
    },
  });
  const videoTask = createTask(TASK_SUCCEEDED, {
    source: "agent",
    type: "video_generate",
    requestPayload: {
      operation: "video_generate",
      metadata: { agent: { ...agent, toolName: "generate_video" } },
      payload: { prompt: "Slow orbit" },
    },
  });

  assert.deepEqual(getGenerationTaskAgentOrigin(imageTask), agent);
  assert.equal(getGenerationTaskAgentOrigin({ ...imageTask, retryOfTaskId: TASK_FAILED }), null);
  assert.deepEqual(getGenerationTaskAgentOrigin(videoTask), {
    ...agent,
    toolName: "generate_video",
  });
  assert.equal(
    getGenerationTaskAgentOrigin(createTask(TASK_FAILED, { source: "agent", requestPayload: {} })),
    null,
  );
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
          taskId: TASK_PENDING,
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
          taskId: TASK_SUCCEEDED,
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
      taskId: TASK_PENDING,
      outputIndex: 0,
      mediaType: "image",
    },
  ]);
});

test("collectPendingGenerationBindings skips optimistic IDs while keeping server task bindings", () => {
  const shapes = [
    { id: "shape:background-remove", taskId: "pending-background-remove:123" },
    { id: "shape:asset", taskId: "asset-123-0" },
    { id: "shape:submitted", taskId: TASK_PENDING },
  ].map(({ id, taskId }) => ({
    id,
    type: "image",
    meta: {
      source: "generating",
      generation: { version: 1, taskId, outputIndex: 0, status: "pending", mediaType: "image" },
    },
  }));

  assert.deepEqual(collectPendingGenerationBindings(shapes), [
    { shapeId: "shape:submitted", taskId: TASK_PENDING, outputIndex: 0, mediaType: "image" },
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
    createTask(TASK_BATCH, {
      status: "succeeded",
      results: [
        { mediaId: "image-0", url: "https://example.com/0.png", mediaType: "image" },
        { mediaId: "image-1", url: "https://example.com/1.png", mediaType: "image" },
        { mediaId: "image-2", url: "https://example.com/2.png", mediaType: "image" },
      ],
    }),
    {
      shapeId: "shape:second",
      taskId: TASK_BATCH,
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
    createTask(TASK_SHORT, {
      status: "succeeded",
      results: [{ mediaId: "image-0", url: "https://example.com/0.png", mediaType: "image" }],
    }),
    {
      shapeId: "shape:missing",
      taskId: TASK_SHORT,
      outputIndex: 3,
      mediaType: "image",
    },
  );

  assert.equal(result, null);
});

test("canvas completion recognizes applied results and legacy succeeded bindings, never pending or another output", () => {
  for (const status of ["applied", "succeeded"]) {
    const generation = {
      version: 1,
      taskId: TASK_DONE,
      outputIndex: 1,
      mediaType: "image",
      status,
    };
    const shapes = [{ id: "shape:result", meta: { generation } }];
    assert.equal(
      findResolvedGenerationShapeId(shapes, { taskId: TASK_DONE, outputIndex: 1 }),
      "shape:result",
    );
    assert.equal(
      findResolvedGenerationShapeId(shapes, { taskId: TASK_DONE, outputIndex: 0 }),
      undefined,
    );
    assert.equal(
      findResolvedGenerationShapeId(shapes, { taskId: TASK_FAILED, outputIndex: 1 }),
      undefined,
    );
    assert.equal(
      findResolvedGenerationShapeId(
        [{ id: "pending", meta: { generation: { ...generation, status: "pending" } } }],
        { taskId: TASK_DONE, outputIndex: 1 },
      ),
      undefined,
    );
  }
});

function lateCanvas() {
  const shapes = new Map<string, TLImageShape>();
  return {
    shapes,
    editor: {
      getCurrentPageShapes: () => [...shapes.values()],
      getZoomLevel: () => 1,
      getViewportPageBounds: () => ({ x: 0, y: 0, w: 2000, h: 1000 }),
      getShapePageBounds: (id: string) => {
        const shape = shapes.get(id);
        return shape && { x: shape.x, y: shape.y, w: shape.props.w, h: shape.props.h };
      },
      getShape: (id: string) => shapes.get(id),
      createAssets: () => {},
      createShape: (shape: TLImageShape) => shapes.set(shape.id, shape),
      deleteShape: (id: string) => shapes.delete(id),
    },
  };
}

const lateResult = (index: number) => ({
  mediaType: "image" as const,
  mediaId: `media-${index}`,
  url: `https://example.com/${index}.png`,
  width: 1024,
  height: 1024,
});

const lateUiTask = createTask(TASK_DONE, {
  status: "succeeded",
  reservationStatus: "refunded",
  requestPayload: {
    operation: "generate",
    payload: { prompt: "blueberry cake", model: "nano-banana-2", aspectRatio: "1:1" },
  },
  results: [lateResult(0), lateResult(1), lateResult(2), lateResult(3)],
});

test("isLateRecoveredTask only matches failed → succeeded with results", () => {
  assert.equal(isLateRecoveredTask(lateUiTask, "failed"), true);
  assert.equal(isLateRecoveredTask(lateUiTask, "running"), false);
  assert.equal(isLateRecoveredTask(lateUiTask, undefined), false);
  assert.equal(isLateRecoveredTask({ ...lateUiTask, status: "failed" }, "failed"), false);
  assert.equal(isLateRecoveredTask({ ...lateUiTask, results: [] }, "failed"), false);
  assert.equal(
    isLateRecoveredTask(
      { ...lateUiTask, requestPayload: { operation: "decompose", payload: {} } },
      "failed",
    ),
    false,
  );
});

test("failed then succeeded places every result once at the removed placeholder slots", async () => {
  const { editor, shapes } = lateCanvas();
  const removed = new Map<number, RemovedPlaceholderGeometry>(
    [0, 1, 2, 3].map((index) => [index, { x: 100 + index * 340, y: 50, width: 320, height: 320 }]),
  );

  const ids = restoreLateResultToCanvas(editor as never, lateUiTask, removed);
  assert.equal(ids.length, 4);
  assert.deepEqual(
    collectPendingGenerationBindings([...shapes.values()]).map((b) => b.outputIndex),
    [0, 1, 2, 3],
  );
  for (const [index, id] of ids.entries()) {
    assert.deepEqual(readPlaceholderGeometry(editor as never, id), removed.get(index));
  }

  // The resolve pass fills each placeholder; a second restore (e.g. another effect run) adds nothing.
  for (const binding of collectPendingGenerationBindings([...shapes.values()])) {
    const result = getResultForBinding(lateUiTask, binding);
    assert.ok(result);
    // updatePlaceholderWithImage needs a DOM image loader; the binding is what matters here.
    shapes.get(binding.shapeId)!.meta = {
      generation: {
        version: 1,
        taskId: lateUiTask.id,
        outputIndex: binding.outputIndex,
        status: "applied",
        mediaType: "image",
        mediaId: result.mediaId,
      },
    };
  }
  assert.deepEqual(restoreLateResultToCanvas(editor as never, lateUiTask, removed), []);
  assert.equal(shapes.size, 4);
});

test("a result already on the canvas after a reload or another tab is not duplicated", () => {
  const { editor, shapes } = lateCanvas();
  const [first] = restoreLateResultToCanvas(editor as never, lateUiTask);
  // Another tab placed output 0 already; only the missing outputs are created.
  const ids = restoreLateResultToCanvas(editor as never, lateUiTask);
  assert.equal(shapes.size, 4);
  assert.deepEqual(ids, []);
  assert.ok(shapes.has(first));
});

test("without a remembered slot the late result gets normal non-overlapping placement", () => {
  const { editor, shapes } = lateCanvas();
  const ids = restoreLateResultToCanvas(editor as never, lateUiTask);
  assert.equal(ids.length, 4);
  const boxes = ids.map((id) => readPlaceholderGeometry(editor as never, id));
  assert.equal(new Set(boxes.map((box) => `${box?.x},${box?.y}`)).size, 4);
  assert.equal(shapes.size, 4);
});

test("Agent tasks restore the same way, even when the payload cannot be parsed", () => {
  const { editor, shapes } = lateCanvas();
  const agentTask = createTask(TASK_BATCH, {
    source: "agent",
    status: "succeeded",
    reservationStatus: "refunded",
    requestPayload: {},
    providerModel: "",
    results: [lateResult(0)],
  });
  assert.equal(isLateRecoveredTask(agentTask, "failed"), true);
  const removed = new Map([[0, { x: 10, y: 20, width: 400, height: 300 }]]);
  const ids = restoreLateResultToCanvas(editor as never, agentTask, removed);
  assert.equal(ids.length, 1);
  assert.deepEqual(readPlaceholderGeometry(editor as never, ids[0]), removed.get(0));
  assert.deepEqual(readGenerationBinding(shapes.get(ids[0])?.meta), {
    version: 1,
    taskId: agentTask.id,
    outputIndex: 0,
    status: "pending",
    mediaType: "image",
  });
  assert.deepEqual(restoreLateResultToCanvas(editor as never, agentTask, removed), []);
});

test("a removed placeholder's geometry can be read back before deletion", () => {
  const { editor, shapes } = lateCanvas();
  const [id] = restoreLateResultToCanvas(
    editor as never,
    { ...lateUiTask, results: [lateResult(0)] },
    new Map([[0, { x: 5, y: 6, width: 200, height: 100 }]]),
  );
  assert.deepEqual(readPlaceholderGeometry(editor as never, id), {
    x: 5,
    y: 6,
    width: 200,
    height: 100,
  });
  removePlaceholderShape(editor as never, id);
  assert.equal(shapes.size, 0);
  assert.equal(readPlaceholderGeometry(editor as never, id), undefined);
});
