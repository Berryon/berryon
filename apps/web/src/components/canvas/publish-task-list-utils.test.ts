import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import {
  getDefaultCoverMediaId,
  getPublishableTasks,
  parsePublishTags,
  togglePublishAsset,
} from "./publish-task-list-utils";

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
    creditsReserved: 50,
    creditsReservationStatus: "consumed",
    errorCode: null,
    errorMessage: null,
    attemptCount: 1,
    queuePosition: null,
    etaSeconds: null,
    results: [
      {
        mediaId: "0197d936-0d17-7d1d-a910-94642e2597fb",
        url: "https://img.berryon.art/result-a.png",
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

test("getPublishableTasks returns only succeeded tasks with results", () => {
  const tasks = [
    createTask("0197d936-0d17-7d1d-a910-94642e2597f1", { status: "running" }),
    createTask("0197d936-0d17-7d1d-a910-94642e2597f2", { results: [] }),
    createTask("0197d936-0d17-7d1d-a910-94642e2597f3", { results: null }),
    createTask("0197d936-0d17-7d1d-a910-94642e2597f4"),
  ];

  assert.deepEqual(
    getPublishableTasks(tasks).map((task) => task.id),
    ["0197d936-0d17-7d1d-a910-94642e2597f4"],
  );
});

test("togglePublishAsset only selects results from publishable tasks", () => {
  const publishableTask = createTask("0197d936-0d17-7d1d-a910-94642e2597f4");
  const runningTask = createTask("0197d936-0d17-7d1d-a910-94642e2597f5", {
    status: "running",
    results: [
      {
        mediaId: "0197d936-0d17-7d1d-a910-94642e2597fc",
        url: "https://img.berryon.art/running.png",
        mediaType: "image",
      },
    ],
  });

  const selected = togglePublishAsset(
    [publishableTask, runningTask],
    [],
    publishableTask.id,
    "0197d936-0d17-7d1d-a910-94642e2597fb",
  );

  assert.deepEqual(selected, [
    {
      taskId: publishableTask.id,
      mediaId: "0197d936-0d17-7d1d-a910-94642e2597fb",
    },
  ]);

  assert.deepEqual(
    togglePublishAsset(
      [publishableTask, runningTask],
      selected,
      runningTask.id,
      "0197d936-0d17-7d1d-a910-94642e2597fc",
    ),
    selected,
  );
  assert.deepEqual(
    togglePublishAsset(
      [publishableTask],
      selected,
      publishableTask.id,
      "0197d936-0d17-7d1d-a910-94642e2597fd",
    ),
    selected,
  );
  assert.deepEqual(
    togglePublishAsset(
      [publishableTask],
      selected,
      publishableTask.id,
      "0197d936-0d17-7d1d-a910-94642e2597fb",
    ),
    [],
  );
});

test("publish payload helpers keep tags tidy and default cover to the first selection", () => {
  assert.deepEqual(parsePublishTags("  cinematic, matte painting  concept  cinematic "), [
    "cinematic",
    "matte",
    "painting",
    "concept",
  ]);
  assert.equal(
    getDefaultCoverMediaId([
      {
        taskId: "0197d936-0d17-7d1d-a910-94642e2597f4",
        mediaId: "0197d936-0d17-7d1d-a910-94642e2597fb",
      },
    ]),
    "0197d936-0d17-7d1d-a910-94642e2597fb",
  );
  assert.equal(getDefaultCoverMediaId([]), undefined);
});
