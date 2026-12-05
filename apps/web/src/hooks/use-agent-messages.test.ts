import assert from "node:assert/strict";
import test from "node:test";

const page = {
  messages: [
    {
      id: "db-message-1",
      role: "user",
      content: [{ type: "text", content: "Hello" }],
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ],
  nextCursor: null,
  hasMore: false,
};

test("fetchAgentMessagePage requests a paginated messages page", async () => {
  const originalFetch = globalThis.fetch;
  const originalApiUrl = process.env.VITE_API_URL;
  process.env.VITE_API_URL = "http://localhost:3060";
  let requestedUrl = "";
  let credentials: RequestCredentials | undefined;
  globalThis.fetch = async (input, init) => {
    requestedUrl = String(input);
    credentials = init?.credentials;
    return new Response(JSON.stringify({ success: true, data: page }));
  };

  try {
    const { fetchAgentMessagePage } = await import("./use-agent-messages");
    const result = await fetchAgentMessagePage("project-1", {
      direction: "older",
      cursor: { createdAt: "2026-01-01T00:00:00.000Z", id: "db-message-1" },
      limit: 20,
    });

    const url = new URL(requestedUrl);
    assert.equal(url.origin + url.pathname, "http://localhost:3060/api/agent/messages");
    assert.equal(url.searchParams.get("projectId"), "project-1");
    assert.equal(url.searchParams.get("direction"), "older");
    assert.equal(url.searchParams.get("limit"), "20");
    assert.deepEqual(JSON.parse(url.searchParams.get("cursor") ?? "null"), {
      createdAt: "2026-01-01T00:00:00.000Z",
      id: "db-message-1",
    });
    assert.equal(credentials, "include");
    assert.deepEqual(result, page);
  } finally {
    globalThis.fetch = originalFetch;
    process.env.VITE_API_URL = originalApiUrl;
  }
});

test("fetchAgentMessagePage defaults to the newest page when no options are given", async () => {
  const originalFetch = globalThis.fetch;
  const originalApiUrl = process.env.VITE_API_URL;
  process.env.VITE_API_URL = "http://localhost:3060";
  let requestedUrl = "";
  globalThis.fetch = async (input) => {
    requestedUrl = String(input);
    return new Response(JSON.stringify({ success: true, data: page }));
  };

  try {
    const { fetchAgentMessagePage } = await import("./use-agent-messages");
    await fetchAgentMessagePage("project-1");

    const url = new URL(requestedUrl);
    assert.equal(url.searchParams.get("direction"), "older");
    assert.equal(url.searchParams.get("cursor"), null);
    assert.equal(url.searchParams.get("limit"), null);
  } finally {
    globalThis.fetch = originalFetch;
    process.env.VITE_API_URL = originalApiUrl;
  }
});
