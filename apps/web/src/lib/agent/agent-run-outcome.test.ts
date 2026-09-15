import assert from "node:assert/strict";
import test from "node:test";
import { getActiveSubscriptionBlock } from "@/components/canvas/agent-subscription-notice";
import { useAgentStore } from "@/stores/use-agent-store";
import { processSSEEvent } from "./agent-sse-events";

const runId = "00000000-0000-4000-8000-000000000001";
const reason = {
  code: "SUBSCRIPTION_REQUIRED" as const,
  modelId: "nano-banana-pro",
  requiredTier: "starter" as const,
};
const editor = {} as Parameters<typeof processSSEEvent>[1];
function start() {
  useAgentStore.setState({
    chatHistory: [],
    activeProjectId: null,
    activeRunId: null,
    activeRequestId: null,
    abortController: null,
    isWorking: false,
    chatComposerMode: "agent",
  });
  const store = useAgentStore.getState();
  store.beginRequest("project", "request", new AbortController());
  store.addMessage("assistant", "");
  store.setActiveRunId(runId);
  return store;
}

test("done outcomes survive transport cleanup; EOF alone is not completion", async () => {
  for (const status of ["completed", "limit_reached", "blocked", "cancelled", "failed"] as const) {
    const store = start();
    await processSSEEvent(
      `event: done\ndata: ${JSON.stringify({ runId, status, ...(status === "blocked" ? { reason } : {}) })}`,
      editor,
      { request: { projectId: "project", requestId: "request" } },
    );
    store.finishRequest("request");
    assert.equal(useAgentStore.getState().chatHistory[0].run?.status, status);
  }
  const store = start();
  store.finishRequest("request");
  assert.equal(useAgentStore.getState().chatHistory[0].run?.status, "interrupted");
});

test("stop is message-owned and stale events cannot overwrite it or a newer request", async () => {
  const store = start();
  store.interrupt();
  store.beginRequest("project", "new-request", new AbortController());
  store.addMessage("assistant", "");
  await processSSEEvent(
    `event: done\ndata: ${JSON.stringify({ runId, status: "completed" })}`,
    editor,
    { request: { projectId: "project", requestId: "request" } },
  );
  assert.deepEqual(
    useAgentStore.getState().chatHistory.map((message) => message.run?.status),
    ["cancelled", "running"],
  );
});

test("paywall survives history hydration but never leaks into another mode, turn or project", () => {
  const store = start();
  store.finishRequest("request");
  store.hydrateMessages("project", [
    {
      id: "persisted",
      role: "assistant",
      content: [],
      createdAt: new Date().toISOString(),
      run: { runId, status: "blocked", reason },
    },
  ]);
  assert.equal(useAgentStore.getState().chatHistory.length, 1);
  assert.deepEqual(getActiveSubscriptionBlock(useAgentStore.getState(), "project"), reason);
  assert.equal(getActiveSubscriptionBlock(useAgentStore.getState(), "other"), null);
  useAgentStore.setState({ chatComposerMode: "generate-image" });
  assert.equal(getActiveSubscriptionBlock(useAgentStore.getState(), "project"), null);
  useAgentStore.setState({ chatComposerMode: "agent" });
  store.addMessage("user", "A new request");
  assert.equal(getActiveSubscriptionBlock(useAgentStore.getState(), "project"), null);
});
