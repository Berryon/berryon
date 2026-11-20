import assert from "node:assert/strict";
import test from "node:test";
import { useAgentStore } from "./use-agent-store";

function resetRequestState() {
  useAgentStore.getState().abortController?.abort();
  useAgentStore.setState({
    activeProjectId: null,
    activeUserId: null,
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

test("switching accounts on the same project clears and rejects the previous owner's history", () => {
  resetRequestState();
  const store = useAgentStore.getState();
  const projectId = "project";
  const controller = new AbortController();
  const message = {
    id: "old-message",
    role: "assistant",
    content: [{ type: "text" as const, content: "Private to the previous account" }],
    createdAt: "2026-08-26T00:00:00.000Z",
  };
  store.setActiveProject(projectId, "first-account");
  store.hydrateMessages(projectId, [message], "first-account");
  store.beginRequest(projectId, "first-request", controller);
  store.setActiveProject(projectId, "second-account");
  assert.equal(controller.signal.aborted, true);
  assert.deepEqual(useAgentStore.getState().chatHistory, []);
  store.hydrateMessages(projectId, [message], "first-account");
  store.prependOlderMessages(projectId, [message], "first-account");
  store.appendNewerMessages(projectId, [message], "first-account");
  assert.deepEqual(useAgentStore.getState().chatHistory, []);
  store.hydrateMessages(projectId, [{ ...message, id: "new-message" }], "second-account");
  assert.deepEqual(
    useAgentStore.getState().chatHistory.map((item) => item.id),
    ["new-message"],
  );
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

test("rapid project switches reject every interleaved stale response", () => {
  resetRequestState();

  for (let index = 0; index < 100; index++) {
    const activeProjectId = index % 2 === 0 ? "project-a" : "project-b";
    const staleProjectId = activeProjectId === "project-a" ? "project-b" : "project-a";
    useAgentStore.getState().setActiveProject(activeProjectId);

    useAgentStore.getState().hydrateMessages(staleProjectId, [
      {
        id: `stale-message-${index}`,
        role: "assistant",
        content: [{ type: "text", content: `stale-${index}` }],
        createdAt: `2026-08-26T00:00:${String(index % 60).padStart(2, "0")}.000Z`,
      },
    ]);
    useAgentStore.getState().hydrateMessages(activeProjectId, [
      {
        id: `active-message-${index}`,
        role: "assistant",
        content: [{ type: "text", content: `active-${index}` }],
        createdAt: `2026-08-26T00:01:${String(index % 60).padStart(2, "0")}.000Z`,
      },
    ]);

    const state = useAgentStore.getState();
    assert.equal(state.activeProjectId, activeProjectId);
    assert.deepEqual(
      state.chatHistory.map((message) => message.id),
      [`active-message-${index}`],
    );
  }
});
