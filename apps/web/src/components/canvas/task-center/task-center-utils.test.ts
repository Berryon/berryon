import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import {
  getInitialTaskSelection,
  getTaskInspectorActionBarClassName,
  getTaskReferenceCount,
  getTaskResult,
  getTaskResults,
  getTaskSelectionForTaskClick,
  hasTaskResults,
  shouldPreventHorizontalSwipeNavigation,
} from "./task-center-utils";

const PROJECT_ID = "84ed6214-e383-4b12-93a1-5956bd17b9b5";

function createTask(
  id: string,
  overrides: Partial<GenerationTaskSummary> = {},
): GenerationTaskSummary {
  return {
    id,
    projectId: PROJECT_ID,
    userId: "dev-user-00000000-0000-0000-0000-000000000000",
    type: "image_generate",
    source: "ui",
    status: "succeeded",
    priority: 0,
    requestPayload: { prompt: `prompt-${id}` },
    provider: "fal",
    providerModel: "nano-banana-2",
    providerTaskId: null,
    providerRequestId: null,
    creditsReserved: 8,
    creditsReservationStatus: "consumed",
    errorCode: null,
    errorMessage: null,
    attemptCount: 1,
    queuePosition: null,
    etaSeconds: null,
    results: [
      {
        mediaId: `${id.slice(0, -1)}a`,
        url: `https://img.berryon.art/${id}-a.png`,
        mediaType: "image",
      },
      {
        mediaId: `${id.slice(0, -1)}b`,
        url: `https://img.berryon.art/${id}-b.png`,
        mediaType: "image",
      },
    ],
    startedAt: "2026-05-04T08:00:00.000Z",
    finishedAt: "2026-05-04T08:01:00.000Z",
    heartbeatAt: null,
    createdAt: "2026-05-04T08:00:00.000Z",
    updatedAt: "2026-05-04T08:01:00.000Z",
    ...overrides,
  };
}

test("task result helpers safely handle missing results", () => {
  const task = createTask("0197d936-0d17-7d1d-a910-94642e2597f1", { results: null });

  assert.equal(hasTaskResults(task), false);
  assert.deepEqual(getTaskResults(task), []);
  assert.equal(getTaskResult(task, "missing"), null);
});

test("getInitialTaskSelection honors preferred media when available", () => {
  const first = createTask("0197d936-0d17-7d1d-a910-94642e2597f1", { results: [] });
  const second = createTask("0197d936-0d17-7d1d-a910-94642e2597f2");
  const third = createTask("0197d936-0d17-7d1d-a910-94642e2597f3");

  assert.deepEqual(
    getInitialTaskSelection([first, second, third], third.id, third.results?.[1].mediaId),
    {
      taskId: third.id,
      mediaId: third.results?.[1].mediaId,
    },
  );
  assert.deepEqual(getInitialTaskSelection([first, second], first.id), {
    taskId: first.id,
    mediaId: null,
  });
  assert.deepEqual(getInitialTaskSelection([first, second], "missing"), {
    taskId: second.id,
    mediaId: second.results?.[0].mediaId,
  });
});

test("getTaskSelectionForTaskClick selects the task and defaults to its first media", () => {
  const first = createTask("0197d936-0d17-7d1d-a910-94642e2597f1");
  const second = createTask("0197d936-0d17-7d1d-a910-94642e2597f2");

  assert.deepEqual(getTaskSelectionForTaskClick([first, second], second.id), {
    taskId: second.id,
    mediaId: second.results?.[0].mediaId,
  });
});

test("getTaskReferenceCount counts common flat and tagged payload fields", () => {
  const flat = createTask("0197d936-0d17-7d1d-a910-94642e2597f4", {
    requestPayload: {
      referenceImages: ["a", "b"],
      startImageUrl: "https://img.berryon.art/start.png",
      end_image_url: "https://img.berryon.art/end.png",
      videoUrl: "https://img.berryon.art/source.mp4",
    },
  });
  const tagged = createTask("0197d936-0d17-7d1d-a910-94642e2597f5", {
    requestPayload: {
      operation: "video_generate",
      payload: {
        reference_image_urls: ["a", "b", "c"],
        imageUrl: "https://img.berryon.art/source.png",
      },
    },
  });

  assert.equal(getTaskReferenceCount(flat), 5);
  assert.equal(getTaskReferenceCount(tagged), 4);
});

test("shouldPreventHorizontalSwipeNavigation keeps vertical scrolling available", () => {
  assert.equal(shouldPreventHorizontalSwipeNavigation(4, 42), false);
  assert.equal(shouldPreventHorizontalSwipeNavigation(28, 8), true);
  assert.equal(shouldPreventHorizontalSwipeNavigation(-28, 8), true);
  assert.equal(shouldPreventHorizontalSwipeNavigation(0, 30), false);
});

test("task inspector action bar remains visible while preview content scrolls", () => {
  const className = getTaskInspectorActionBarClassName();

  assert.match(className, /\bsticky\b/);
  assert.match(className, /\btop-0\b/);
  assert.match(className, /\bz-10\b/);
  assert.match(className, /\bborder-b\b/);
});
