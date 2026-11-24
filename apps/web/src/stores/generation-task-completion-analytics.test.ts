import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import { useGenerationTaskStore } from "./use-generation-task-store";

const oldId = "20000000-0000-4000-8000-000000000001";
const newId = "20000000-0000-4000-8000-000000000002";
const projectId = "20000000-0000-4000-8000-000000000003";
const task: GenerationTaskSummary = {
  id: newId,
  retryOfTaskId: oldId,
  projectId,
  userId: "qa",
  source: "agent",
  type: "image_generate",
  status: "queued",
  priority: 0,
  requestPayload: { prompt: "test retry" },
  provider: "apimart",
  providerModel: "gpt-image-2",
  providerTaskId: null,
  providerRequestId: null,
  creditsReserved: 1,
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
  createdAt: "2026-09-15T00:00:00Z",
  updatedAt: "2026-09-15T00:00:00Z",
};

test("history, refresh and project return do not replay completion analytics", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  const events: unknown[][] = [];
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { gtag: (...args: unknown[]) => events.push(args) },
  });
  const store = useGenerationTaskStore;
  const complete = {
    ...task,
    status: "succeeded" as const,
    updatedAt: "2026-09-15T00:00:10Z",
    results: [],
  };
  try {
    store.setState({ currentProjectId: projectId, tasks: new Map() });
    store.getState().upsertTasks([complete]);
    assert.equal(
      store.getState().tasks.get(task.id)?.status,
      "succeeded",
      "history is still restored",
    );
    assert.equal(events.length, 0);
    store.setState({ tasks: new Map() }); // refresh
    store.getState().upsertTasks([complete]);
    store.getState().setProjectId("other-project");
    store.getState().upsertTasks([complete]); // stale response
    store.getState().setProjectId(projectId);
    store.getState().upsertTasks([complete]);
    assert.equal(events.length, 0);
    const fresh = { ...task, id: "fresh-task" };
    store.getState().upsertTasks([fresh]);
    const result = { ...complete, id: fresh.id };
    store.getState().upsertTasks([result, result]);
    store.getState().upsertTasks([result]);
    assert.equal(events.filter((event) => event[1] === "generation_completed").length, 1);
    store.getState().setProjectId("other-project");
    store.getState().setProjectId(projectId);
    store.getState().upsertTasks([result]);
    assert.equal(events.length, 1);
  } finally {
    store.setState({ tasks: new Map(), currentProjectId: null });
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
