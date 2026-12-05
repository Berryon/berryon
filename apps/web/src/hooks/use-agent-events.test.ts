import assert from "node:assert/strict";
import test from "node:test";
import type { AgentEvent } from "@repo/shared";

const event: AgentEvent = {
  id: "event-1",
  runId: "run-1",
  createdAt: "2026-05-29T10:00:00.000Z",
  type: "text_segment",
  payload: { role: "assistant", text: "Restored from DB" },
};

test("fetchAgentEvents loads persisted events for a project", async () => {
  const originalFetch = globalThis.fetch;
  const originalApiUrl = process.env.VITE_API_URL;
  process.env.VITE_API_URL = "http://localhost:3060";
  let requestedUrl = "";
  let credentials: RequestCredentials | undefined;
  globalThis.fetch = async (input, init) => {
    requestedUrl = String(input);
    credentials = init?.credentials;
    return new Response(JSON.stringify({ success: true, data: { events: [event] } }));
  };

  try {
    const { fetchAgentEvents } = await import("./use-agent-events");
    const events = await fetchAgentEvents("project-1");

    assert.equal(requestedUrl, "http://localhost:3060/api/agent/events?projectId=project-1");
    assert.equal(credentials, "include");
    assert.deepEqual(events, [event]);
  } finally {
    globalThis.fetch = originalFetch;
    process.env.VITE_API_URL = originalApiUrl;
  }
});
