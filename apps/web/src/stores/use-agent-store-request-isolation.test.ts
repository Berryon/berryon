import assert from "node:assert/strict";
import test from "node:test";
import { useAgentStore } from "./use-agent-store";

function resetRequestState() {
  useAgentStore.getState().abortController?.abort();
  useAgentStore.setState({
    activeProjectId: null,
    activeRequestId: null,
    abortController: null,
    isWorking: false,
  });
}

test("project changes abort old work and stale completion cannot finish newer work", () => {
  resetRequestState();
  const firstController = new AbortController();
  useAgentStore.getState().beginRequest("project-a", "request-a", firstController);
  useAgentStore.getState().setActiveProject("project-b");

  assert.equal(firstController.signal.aborted, true);
  assert.equal(useAgentStore.getState().activeProjectId, "project-b");
  assert.equal(useAgentStore.getState().activeRequestId, null);

  useAgentStore.getState().beginRequest("project-b", "request-b", new AbortController());
  useAgentStore.getState().finishRequest("request-a");
  assert.equal(useAgentStore.getState().activeRequestId, "request-b");
  assert.equal(useAgentStore.getState().isWorking, true);
});

test("stale project hydration cannot populate the active project", () => {
  resetRequestState();
  useAgentStore.getState().setActiveProject("project-b");

  useAgentStore.getState().hydrateMessages("project-a", [
    {
      id: "project-a-message",
      role: "assistant",
      content: [{ type: "text", content: "wrong project" }],
      createdAt: "2026-08-26T00:00:00.000Z",
    },
  ]);
  useAgentStore.getState().hydrateAgentEvents("project-a", [
    {
      id: "project-a-event",
      runId: "project-a-run",
      type: "text_segment",
      payload: { text: "wrong project" },
      createdAt: "2026-08-26T00:00:00.000Z",
    },
  ]);

  assert.deepEqual(useAgentStore.getState().chatHistory, []);
  assert.deepEqual(useAgentStore.getState().agentEventsByRunId, {});
});
