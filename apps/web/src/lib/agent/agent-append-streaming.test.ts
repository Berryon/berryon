import assert from "node:assert/strict";
import test from "node:test";
import { useAgentStore } from "@/stores/use-agent-store";
import { processSSEEvent } from "./agent-sse-events";

const projectId = "00000000-0000-4000-8000-000000000001";
const runId = "00000000-0000-4000-8000-000000000002";
const fakeEditor = {} as Parameters<typeof processSSEEvent>[1];

function start() {
  useAgentStore.setState({
    chatHistory: [],
    activeProjectId: null,
    activeRequestId: null,
    activeRunId: null,
    abortController: null,
    isWorking: false,
  });
  const store = useAgentStore.getState();
  store.beginRequest(projectId, "request", new AbortController());
  const id = store.addMessage("assistant", "before");
  store.setActiveRunId(runId);
  return { store, id };
}

test("all assistant mutations stay request-owned after a steering user row", () => {
  const { store, id } = start();
  const userId = store.addMessage("user", "steer");
  store.appendToLastAssistant(" after");
  store.startTextSegment();
  store.addActionToLastAssistant({
    type: "read_canvas",
    label: "Read",
    status: "pending",
    toolCallId: "tool",
  });
  assert.equal(
    store.updateLastAssistantAction("read_canvas", { status: "success", toolCallId: "tool" }),
    true,
  );
  store.addErrorToLastAssistant({ type: "error", message: "error" });
  store.setLastAssistantBrandKit({
    type: "brand_kit",
    status: "applied",
    brandKitId: runId,
    brandNameAtGeneration: "Brand",
  });
  store.addGenerationTaskToLastAssistant({
    taskId: "task",
    mediaType: "image",
    status: "queued",
    prompt: "test",
  });
  const history = useAgentStore.getState().chatHistory;
  assert.deepEqual(history.find((message) => message.id === userId)?.segments, [
    { type: "text", content: "steer" },
  ]);
  const assistant = history.find((message) => message.id === id)!;
  assert.deepEqual(
    assistant.segments.map((segment) => segment.type),
    ["text", "text", "action", "error", "brand_kit", "generation_task"],
  );
  assert.deepEqual(assistant.segments[0], { type: "text", content: "before after" });
});

test("history merge preserves active assistant identity and live segments", () => {
  const { store, id } = start();
  store.appendNewerMessages(projectId, [
    {
      id: "persisted-assistant",
      role: "assistant",
      content: [{ type: "text", content: "stale" }],
      createdAt: "2026-01-01T00:00:00Z",
      run: { runId, status: "running" },
    },
    {
      id: "persisted-steer",
      role: "user",
      content: [{ type: "text", content: "steer" }],
      createdAt: "2099-01-01T00:00:00Z",
    },
  ]);
  store.appendToLastAssistant(" live");
  const assistant = useAgentStore.getState().chatHistory.find((message) => message.id === id)!;
  assert.equal(assistant.requestId, "request");
  assert.deepEqual(assistant.segments, [{ type: "text", content: "before live" }]);
  store.hydrateAgentEvents(projectId, [
    {
      id: "old",
      runId: "old-run",
      type: "text_segment",
      createdAt: "2026-01-01T00:00:00Z",
      payload: { text: "old" },
    },
  ]);
  assert.equal(useAgentStore.getState().activeRunId, runId);
});

test("steering_applied upserts exact user message and stale SSE cannot steal chunks", async () => {
  const { store, id } = start();
  const data = {
    inputId: "00000000-0000-4000-8000-000000000003",
    clientSubmissionId: "00000000-0000-4000-8000-000000000004",
    userMessageId: "00000000-0000-4000-8000-000000000005",
    stepIndex: 1,
    content: [{ type: "text", content: "steer" }],
    createdAt: "2099-01-01T00:00:00Z",
  };
  const raw = `event: steering_applied\ndata: ${JSON.stringify(data)}`;
  await processSSEEvent(raw, fakeEditor, { request: { projectId, requestId: "request" } });
  await processSSEEvent(raw, fakeEditor, { request: { projectId, requestId: "request" } });
  assert.equal(
    useAgentStore.getState().chatHistory.filter((message) => message.id === data.userMessageId)
      .length,
    1,
  );
  await processSSEEvent('event: message_delta\ndata: {"text":" live"}', fakeEditor, {
    request: { projectId, requestId: "request" },
  });
  store.interrupt();
  await processSSEEvent('event: message_delta\ndata: {"text":" stale"}', fakeEditor, {
    request: { projectId, requestId: "request" },
  });
  assert.deepEqual(
    useAgentStore.getState().chatHistory.find((message) => message.id === id)?.segments,
    [{ type: "text", content: "before live" }],
  );
});
