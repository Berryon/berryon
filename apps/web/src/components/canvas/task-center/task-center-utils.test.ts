import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import {
  getAdjacentTaskResult,
  getInitialTaskSelection,
  getReadableTaskParams,
  getTaskActivityTimestamp,
  getTaskFeedGroups,
  getTaskMoodboardSnapshot,
  getTaskReferenceCount,
  getTaskResult,
  getTaskResultAspectRatio,
  getTaskResults,
  getTaskSelectionForTaskClick,
  getTaskWindowState,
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
        url: `https://img.berryon.ai/${id}-a.png`,
        mediaType: "image",
      },
      {
        mediaId: `${id.slice(0, -1)}b`,
        url: `https://img.berryon.ai/${id}-b.png`,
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
      startImageUrl: "https://img.berryon.ai/start.png",
      end_image_url: "https://img.berryon.ai/end.png",
      videoUrl: "https://img.berryon.ai/source.mp4",
    },
  });
  const tagged = createTask("0197d936-0d17-7d1d-a910-94642e2597f5", {
    requestPayload: {
      operation: "video_generate",
      payload: {
        reference_image_urls: ["a", "b", "c"],
        imageUrl: "https://img.berryon.ai/source.png",
      },
    },
  });

  assert.equal(getTaskReferenceCount(flat), 5);
  assert.equal(getTaskReferenceCount(tagged), 4);
});

test("getReadableTaskParams exposes image and video generation settings", () => {
  const imageTask = createTask("0197d936-0d17-7d1d-a910-94642e2597c1", {
    requestPayload: {
      operation: "generate",
      payload: {
        prompt: "portrait",
        model: "nano-banana-2",
        aspectRatio: "9:16",
        imageSize: "2K",
        quality: "high",
        width: 864,
        height: 1536,
        numberOfImages: 3,
        referenceImages: ["a", "b"],
      },
    },
  });
  const videoTask = createTask("0197d936-0d17-7d1d-a910-94642e2597c2", {
    type: "video_generate",
    requestPayload: {
      prompt: "motion",
      model: "kling-v3-pro",
      aspectRatio: "16:9",
      resolution: "1080p",
      duration: 8,
      referenceImages: ["a"],
    },
  });

  assert.deepEqual(getReadableTaskParams(imageTask), [
    { labelKey: "aspectRatio", value: "9:16" },
    { labelKey: "size", value: "864 x 1536" },
    { labelKey: "quality", value: "high" },
    { labelKey: "outputs", value: 3 },
    { labelKey: "refImages", value: 2 },
  ]);
  assert.deepEqual(getReadableTaskParams(videoTask), [
    { labelKey: "aspectRatio", value: "16:9" },
    { labelKey: "resolution", value: "1080p" },
    { labelKey: "duration", value: "8s" },
    { labelKey: "refImages", value: 1 },
  ]);
});

test("getTaskMoodboardSnapshot reads tagged generation metadata", () => {
  const task = createTask("0197d936-0d17-7d1d-a910-94642e2597c4", {
    requestPayload: {
      operation: "generate",
      metadata: {
        moodboard: {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Editorial Glass",
          styleSummary: "Soft daylight and reflective glass",
          sourceReferenceImages: ["https://img.berryon.ai/source.png"],
          appliedReferenceImages: ["https://img.berryon.ai/applied.png"],
          truncated: true,
        },
      },
      payload: {
        prompt: "portrait",
        model: "nano-banana-2",
      },
    },
  });

  assert.deepEqual(getTaskMoodboardSnapshot(task), {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Editorial Glass",
    styleSummary: "Soft daylight and reflective glass",
    sourceReferenceImages: ["https://img.berryon.ai/source.png"],
    appliedReferenceImages: ["https://img.berryon.ai/applied.png"],
    truncated: true,
  });
  assert.equal(getTaskMoodboardSnapshot(createTask("0197d936-0d17-7d1d-a910-94642e2597c5")), null);
});

test("getTaskResultAspectRatio prefers result dimensions and falls back to request payload", () => {
  const task = createTask("0197d936-0d17-7d1d-a910-94642e2597c3", {
    requestPayload: {
      prompt: "poster",
      aspectRatio: "9:16",
      model: "nano-banana-2",
      imageSize: "1K",
      numberOfImages: 1,
    },
  });
  const result = getTaskResults(task)[0];
  assert.ok(result);

  assert.equal(
    getTaskResultAspectRatio(task, { ...result, width: 1024, height: 1536 }),
    "1024 / 1536",
  );
  assert.equal(getTaskResultAspectRatio(task, result), "9 / 16");
});

test("getTaskActivityTimestamp keeps active task time stable across refreshes", () => {
  const running = createTask("0197d936-0d17-7d1d-a910-94642e2597f6", {
    status: "running",
    startedAt: "2026-05-04T08:00:10.000Z",
    createdAt: "2026-05-04T08:00:00.000Z",
    updatedAt: "2026-05-04T08:02:30.000Z",
    finishedAt: null,
  });
  const queued = createTask("0197d936-0d17-7d1d-a910-94642e2597f7", {
    status: "queued",
    startedAt: null,
    createdAt: "2026-05-04T08:00:00.000Z",
    updatedAt: "2026-05-04T08:02:30.000Z",
    finishedAt: null,
  });
  const succeeded = createTask("0197d936-0d17-7d1d-a910-94642e2597f8", {
    status: "succeeded",
    startedAt: "2026-05-04T08:00:10.000Z",
    updatedAt: "2026-05-04T08:02:30.000Z",
    finishedAt: "2026-05-04T08:01:40.000Z",
  });

  assert.equal(getTaskActivityTimestamp(running), "2026-05-04T08:00:10.000Z");
  assert.equal(getTaskActivityTimestamp(queued), "2026-05-04T08:00:00.000Z");
  assert.equal(getTaskActivityTimestamp(succeeded), "2026-05-04T08:01:40.000Z");
});

test("getTaskFeedGroups groups tasks by activity calendar day", () => {
  // Groups follow the viewer's local calendar, so build the instants in local time.
  const local = (day: number, hour: number) => new Date(2026, 4, day, hour).toISOString();
  const today = createTask("0197d936-0d17-7d1d-a910-94642e2597f9", {
    finishedAt: local(28, 9),
    updatedAt: local(28, 9),
  });
  const yesterday = createTask("0197d936-0d17-7d1d-a910-94642e2597e1", {
    finishedAt: local(27, 22),
    updatedAt: local(27, 22),
  });
  const earlier = createTask("0197d936-0d17-7d1d-a910-94642e2597e2", {
    finishedAt: local(20, 22),
    updatedAt: local(20, 22),
  });

  assert.deepEqual(
    getTaskFeedGroups([earlier, today, yesterday], new Date(2026, 4, 28, 16)).map(
      (group) => ({
        key: group.key,
        taskIds: group.tasks.map((task) => task.id),
      }),
    ),
    [
      { key: "today", taskIds: [today.id] },
      { key: "yesterday", taskIds: [yesterday.id] },
      { key: "earlier", taskIds: [earlier.id] },
    ],
  );
});

test("getTaskWindowState keeps initial task rendering bounded while preserving a preferred task", () => {
  const tasks = [
    createTask("0197d936-0d17-7d1d-a910-94642e259711"),
    createTask("0197d936-0d17-7d1d-a910-94642e259712"),
    createTask("0197d936-0d17-7d1d-a910-94642e259713"),
    createTask("0197d936-0d17-7d1d-a910-94642e259714"),
  ];

  const state = getTaskWindowState(tasks, {
    visibleLimit: 2,
    nextCursor: "cursor:next",
    preferredTaskId: tasks[2]?.id ?? null,
  });

  assert.deepEqual(
    state.visibleTasks.map((task) => task.id),
    [tasks[0]?.id, tasks[1]?.id, tasks[2]?.id],
  );
  assert.equal(state.hiddenLoadedCount, 1);
  assert.equal(state.hasMoreLoadedTasks, true);
  assert.equal(state.hasMoreRemoteTasks, true);
  assert.equal(state.canLoadMore, true);
});

test("getAdjacentTaskResult wraps within the same task result batch", () => {
  const task = createTask("0197d936-0d17-7d1d-a910-94642e2597e3");
  const first = task.results?.[0].mediaId ?? "";
  const second = task.results?.[1].mediaId ?? "";

  assert.equal(getAdjacentTaskResult(task, first, "next")?.mediaId, second);
  assert.equal(getAdjacentTaskResult(task, second, "next")?.mediaId, first);
  assert.equal(getAdjacentTaskResult(task, first, "previous")?.mediaId, second);
  assert.equal(getAdjacentTaskResult({ ...task, results: [] }, first, "next"), null);
});

test("shouldPreventHorizontalSwipeNavigation keeps vertical scrolling available", () => {
  assert.equal(shouldPreventHorizontalSwipeNavigation(4, 42), false);
  assert.equal(shouldPreventHorizontalSwipeNavigation(28, 8), true);
  assert.equal(shouldPreventHorizontalSwipeNavigation(-28, 8), true);
  assert.equal(shouldPreventHorizontalSwipeNavigation(0, 30), false);
});
