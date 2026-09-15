import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import { useAgentStore } from "./use-agent-store";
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
function reset() {
  useGenerationTaskStore.setState({
    currentProjectId: projectId,
    tasks: new Map(),
    retryingTaskIds: new Set(),
  });
  useAgentStore.setState({
    editorRef: null,
    activeProjectId: projectId,
    chatHistory: [
      {
        id: "message",
        role: "assistant",
        mode: "agent",
        timestamp: 1,
        segments: [
          {
            type: "generation_task",
            taskId: oldId,
            status: "failed",
            mediaType: "image",
            error: "old failure",
          },
        ],
      },
    ],
  });
}

test("retry owns pending state, rejects duplicate clicks, and rebinds the same message to the accepted task", async () => {
  reset();
  const nativeFetch = globalThis.fetch;
  let accept!: (response: Response) => void;
  const response = new Promise<Response>((resolve) => {
    accept = resolve;
  });
  globalThis.fetch = async () => response;
  try {
    const pending = useGenerationTaskStore.getState().retryTasks([oldId]);
    assert.equal(useGenerationTaskStore.getState().retryingTaskIds.has(oldId), true);
    await assert.rejects(useGenerationTaskStore.getState().retryTasks([oldId]));
    accept(Response.json({ success: true, data: { tasks: [task] } }));
    await pending;
    assert.equal(useGenerationTaskStore.getState().retryingTaskIds.size, 0);
    const segment = useAgentStore.getState().chatHistory[0].segments[0];
    assert.equal(segment.type, "generation_task");
    if (segment.type !== "generation_task") return;
    assert.equal(segment.taskId, newId);
    assert.equal(segment.status, "queued");
    assert.equal(segment.error, undefined);
    useAgentStore
      .getState()
      .updateGenerationTaskByTaskId(newId, { status: "succeeded", results: [] });
    assert.equal(useAgentStore.getState().chatHistory.length, 1);
  } finally {
    globalThis.fetch = nativeFetch;
  }
});

test("rejected retry preserves the failed card and releases its pending state", async () => {
  reset();
  const nativeFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    Response.json({ success: false, error: { message: "retry rejected" } });
  try {
    await assert.rejects(useGenerationTaskStore.getState().retryTasks([oldId]), /retry rejected/);
    assert.equal(useGenerationTaskStore.getState().retryingTaskIds.size, 0);
    assert.deepEqual(useAgentStore.getState().chatHistory[0].segments[0], {
      type: "generation_task",
      taskId: oldId,
      status: "failed",
      mediaType: "image",
      error: "old failure",
    });
  } finally {
    globalThis.fetch = nativeFetch;
  }
});

test("an accepted retry response cannot leak into another project after navigation", async () => {
  reset();
  const nativeFetch = globalThis.fetch;
  let accept!: (response: Response) => void;
  const response = new Promise<Response>((resolve) => {
    accept = resolve;
  });
  globalThis.fetch = async () => response;
  try {
    const pending = useGenerationTaskStore.getState().retryTasks([oldId]);
    useGenerationTaskStore.getState().setProjectId("another-project");
    accept(Response.json({ success: true, data: { tasks: [task] } }));
    await pending;
    assert.equal(useGenerationTaskStore.getState().tasks.size, 0);
    assert.equal(useGenerationTaskStore.getState().retryingTaskIds.size, 0);
  } finally {
    globalThis.fetch = nativeFetch;
  }
});
