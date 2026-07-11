import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import { buildCanvasRemixDraft } from "./canvas-remix";

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";
const TASK_ID = "00000000-0000-4000-8000-000000000002";
const RESULT_URL = "https://img.berryon.art/results/generated.png";
const REFERENCE_URL = "https://img.berryon.art/references/source.png";

function makeTask(overrides: Partial<GenerationTaskSummary> = {}): GenerationTaskSummary {
  return {
    id: TASK_ID,
    projectId: PROJECT_ID,
    userId: "user-1",
    type: "image_generate",
    source: "ui",
    status: "succeeded",
    priority: 0,
    requestPayload: {
      operation: "generate",
      payload: {
        projectId: PROJECT_ID,
        prompt: "compiled mountain house prompt",
        negativePrompt: "blurred text",
        model: "gpt-image-2",
        aspectRatio: "3:2",
        imageSize: "1K",
        numberOfImages: 2,
        referenceImages: [REFERENCE_URL],
        quality: "high",
        width: 1536,
        height: 1024,
      },
    },
    provider: "apimart",
    providerModel: "gpt-image-2",
    providerTaskId: null,
    providerRequestId: null,
    creditsReserved: 12,
    creditsReservationStatus: "consumed",
    errorCode: null,
    errorMessage: null,
    attemptCount: 0,
    queuePosition: null,
    etaSeconds: null,
    results: [
      { mediaId: "00000000-0000-4000-8000-000000000003", url: RESULT_URL, mediaType: "image" },
    ],
    startedAt: null,
    finishedAt: "2026-07-11T08:00:00.000Z",
    heartbeatAt: null,
    createdAt: "2026-07-11T07:59:00.000Z",
    updatedAt: "2026-07-11T08:00:00.000Z",
    ...overrides,
  };
}

test("buildCanvasRemixDraft preserves the complete source generation recipe", () => {
  const result = buildCanvasRemixDraft(makeTask(), "shape:result");

  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.deepEqual(result.draft, {
    sourceTaskId: TASK_ID,
    sourceShapeId: "shape:result",
    prompt: "compiled mountain house prompt",
    negativePrompt: "blurred text",
    model: "gpt-image-2",
    aspectRatio: "3:2",
    imageSize: "1K",
    numberOfImages: 2,
    referenceImages: [REFERENCE_URL],
    quality: "high",
    width: 1536,
    height: 1024,
  });
  assert.equal(result.draft.referenceImages.includes(RESULT_URL), false);
});

test("buildCanvasRemixDraft copies reference images instead of retaining task payload state", () => {
  const task = makeTask();
  const result = buildCanvasRemixDraft(task, "shape:result");
  assert.equal(result.ok, true);
  if (!result.ok) return;

  result.draft.referenceImages.push("https://img.berryon.art/references/new.png");
  const payload = task.requestPayload as {
    payload: { referenceImages?: string[] };
  };
  assert.deepEqual(payload.payload.referenceImages, [REFERENCE_URL]);
});

for (const operation of ["upscale", "bg_remove", "expand", "decompose"] as const) {
  test(`buildCanvasRemixDraft rejects ${operation} tasks`, () => {
    const task = makeTask({
      requestPayload: {
        operation,
        payload: {},
      } as GenerationTaskSummary["requestPayload"],
    });

    assert.deepEqual(buildCanvasRemixDraft(task, "shape:result"), {
      ok: false,
      reason: "not-generate",
    });
  });
}

test("buildCanvasRemixDraft rejects video tasks", () => {
  const task = makeTask({
    type: "video_generate",
    requestPayload: {
      operation: "video_generate",
      payload: {
        projectId: PROJECT_ID,
        prompt: "camera move",
        model: "seedance-2.0",
        aspectRatio: "16:9",
        duration: 5,
      },
    },
  });

  assert.deepEqual(buildCanvasRemixDraft(task, "shape:result"), {
    ok: false,
    reason: "not-generate",
  });
});

test("buildCanvasRemixDraft rejects malformed generate payloads after unwrapping", () => {
  const task = makeTask({
    requestPayload: {
      operation: "generate",
      payload: {
        projectId: PROJECT_ID,
        prompt: 42,
        model: "gpt-image-2",
        aspectRatio: "3:2",
        imageSize: "1K",
        numberOfImages: 1,
      },
    } as unknown as GenerationTaskSummary["requestPayload"],
  });

  assert.deepEqual(buildCanvasRemixDraft(task, "shape:result"), {
    ok: false,
    reason: "invalid-payload",
  });
});

test("buildCanvasRemixDraft rejects source settings that are no longer executable", () => {
  const task = makeTask({
    requestPayload: {
      operation: "generate",
      payload: {
        projectId: PROJECT_ID,
        prompt: "compiled mountain house prompt",
        model: "gpt-image-2",
        aspectRatio: "3:2",
        imageSize: "1K",
        numberOfImages: 1,
      },
    },
  });

  assert.deepEqual(buildCanvasRemixDraft(task, "shape:result"), {
    ok: false,
    reason: "unsupported-settings",
  });
});
