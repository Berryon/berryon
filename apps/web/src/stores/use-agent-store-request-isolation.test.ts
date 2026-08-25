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
