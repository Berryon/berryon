/**
 * Agent Chat Route Tests
 * Tests for POST /api/agent/chat SSE endpoint with structured output
 */

import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

// Mock the mock-session module
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: {
      id: "test-user-id",
      name: "Test User",
      email: "test@example.com",
    },
    session: {
      id: "test-session-id",
    },
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

/**
 * Creates a mock partialOutputStream that yields incremental partial objects.
 * Simulates how the AI SDK streams structured output.
 */
function createMockPartialOutputStream(actions: Array<Record<string, unknown>>) {
  return (async function* () {
    // Yield actions one by one, building up the array progressively
    for (let i = 0; i < actions.length; i++) {
      // For message actions, simulate character-by-character text streaming
      const action = actions[i];
      if (action._type === "message" && typeof action.text === "string") {
        const text = action.text;
        // Yield partial text in chunks
        for (let j = 5; j <= text.length; j += 5) {
          yield {
            actions: [...actions.slice(0, i), { ...action, text: text.slice(0, j) }],
          };
        }
        // Yield full text
        if (text.length % 5 !== 0) {
          yield {
            actions: [...actions.slice(0, i), { ...action, text }],
          };
        }
      }
      // Yield the complete action as part of the growing array
      yield { actions: actions.slice(0, i + 1) };
    }
  })();
}

// Mock the AI SDK
vi.mock("ai", () => ({
  streamText: vi.fn().mockImplementation(() => {
    const actions = [{ _type: "message", text: "I can see your canvas!" }];
    return Promise.resolve({
      partialOutputStream: createMockPartialOutputStream(actions),
      output: Promise.resolve({ actions }),
    });
  }),
  Output: {
    object: vi.fn().mockReturnValue({ type: "object" }),
  },
}));

// Mock @ai-sdk/anthropic
vi.mock("@ai-sdk/anthropic", () => ({
  createAnthropic: vi
    .fn()
    .mockReturnValue(vi.fn().mockReturnValue({ modelId: "claude-sonnet-4-5-20250514" })),
}));

// Import after mocks
import chatRoute from "./chat";

function createTestApp() {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware({ aiService, r2Service }));
  app.route("/chat", chatRoute);
  return app;
}

const validRequestBody = {
  projectId: "", // Will be set in beforeEach
  message: "What do you see on my canvas?",
  canvasContext: {
    shapes: [
      { id: "shape:1", type: "image", x: 100, y: 200, w: 300, h: 400 },
      {
        id: "shape:2",
        type: "character-card",
        x: 0,
        y: 0,
        w: 240,
        h: 320,
        props: { name: "Alice" },
      },
    ],
    selectedShapeIds: ["shape:1"],
    viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
    characterCards: [
      {
        id: "shape:2",
        name: "Alice",
        description: "A young adventurer",
        tags: ["female"],
        referenceImageUrls: [],
      },
    ],
  },
};

describe("Agent Chat Route", () => {
  let testUser: { id: string };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    testUser = await createTestUser({ id: "test-user-id", credits: 1000 });
    testProject = await createTestProject(testUser.id);
    validRequestBody.projectId = testProject.id;

    // Set API key for tests
    process.env.ANTHROPIC_API_KEY = "test-api-key";
  });

  describe("POST /chat", () => {
    it("should return 401 when not authenticated", async () => {
      const { getSessionOrMock } = await import("../../lib/mock-session");
      (getSessionOrMock as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);

      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validRequestBody),
      });

      expect(res.status).toBe(401);
    });

    it("should return 400 for invalid request body", async () => {
      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invalid: true }),
      });

      expect(res.status).toBe(400);
    });

    it("should return 400 for empty message", async () => {
      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...validRequestBody, message: "" }),
      });

      expect(res.status).toBe(400);
    });

    it("should return 404 for non-existent project", async () => {
      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...validRequestBody,
          projectId: "00000000-0000-0000-0000-000000000000",
        }),
      });

      expect(res.status).toBe(404);
    });

    it("should return 403 for project owned by another user", async () => {
      const otherUser = await createTestUser({ id: "other-user-id" });
      const otherProject = await createTestProject(otherUser.id);

      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...validRequestBody, projectId: otherProject.id }),
      });

      expect(res.status).toBe(403);
    });

    it("should return 503 when ANTHROPIC_API_KEY is not set", async () => {
      process.env.ANTHROPIC_API_KEY = "";

      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validRequestBody),
      });

      expect(res.status).toBe(503);
      const json = (await res.json()) as { error: { message: string } };
      expect(json.error.message).toContain("not configured");
    });

    it("should return SSE stream with message_delta events", async () => {
      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validRequestBody),
      });

      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/event-stream");

      const text = await res.text();
      expect(text).toContain("event: message_delta");
      expect(text).toContain("event: done");
    });

    it("should stream action events for non-message actions", async () => {
      const { streamText } = await import("ai");
      const mockStreamText = streamText as ReturnType<typeof vi.fn>;

      const actions = [
        { _type: "message", text: "Creating card." },
        { _type: "create_character_card", name: "Alice", description: "A hero" },
      ];
      mockStreamText.mockImplementationOnce(() =>
        Promise.resolve({
          partialOutputStream: createMockPartialOutputStream(actions),
          output: Promise.resolve({ actions }),
        }),
      );

      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validRequestBody),
      });

      const text = await res.text();
      expect(text).toContain("event: message_delta");
      expect(text).toContain("event: action");
      expect(text).toContain("create_character_card");
      expect(text).toContain("Alice");
      expect(text).toContain("event: done");
    });

    it("should handle multiple action sequence", async () => {
      const { streamText } = await import("ai");
      const mockStreamText = streamText as ReturnType<typeof vi.fn>;

      const actions = [
        { _type: "message", text: "OK" },
        { _type: "delete_shape", shapeId: "shape:1" },
        { _type: "select_shape", shapeIds: ["shape:2"] },
      ];
      mockStreamText.mockImplementationOnce(() =>
        Promise.resolve({
          partialOutputStream: createMockPartialOutputStream(actions),
          output: Promise.resolve({ actions }),
        }),
      );

      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validRequestBody),
      });

      const text = await res.text();
      // Should have message_delta for "OK" and action events for delete + select
      expect(text).toContain("event: message_delta");
      expect(text).toContain("delete_shape");
      expect(text).toContain("select_shape");
      expect(text).toContain("event: done");
    });

    it("should pass canvas context and output to streamText", async () => {
      const { streamText } = await import("ai");
      const mockStreamText = streamText as ReturnType<typeof vi.fn>;
      mockStreamText.mockClear();

      const app = createTestApp();
      await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validRequestBody),
      });

      expect(mockStreamText).toHaveBeenCalledTimes(1);
      const call = mockStreamText.mock.calls[0][0];
      // System prompt should contain canvas info
      expect(call.system).toContain("2 shapes");
      expect(call.system).toContain("image");
      expect(call.system).toContain("character-card");
      // Should include output schema
      expect(call.output).toBeDefined();
      // Messages should include user message
      const lastMessage = call.messages[call.messages.length - 1];
      expect(lastMessage.content).toContain("What do you see on my canvas?");
    });

    it("should handle empty canvas context", async () => {
      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...validRequestBody,
          canvasContext: {
            shapes: [],
            selectedShapeIds: [],
            viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
            characterCards: [],
          },
        }),
      });

      expect(res.status).toBe(200);
    });

    it("should handle stream errors gracefully", async () => {
      const { streamText } = await import("ai");
      const mockStreamText = streamText as ReturnType<typeof vi.fn>;
      const outputPromise = Promise.reject(new Error("Connection lost"));
      // Prevent unhandled rejection warning — error is handled by the route
      outputPromise.catch(() => {});

      mockStreamText.mockImplementationOnce(() =>
        Promise.resolve({
          partialOutputStream: (async function* () {
            yield { actions: [{ _type: "message", text: "Start" }] };
            throw new Error("Connection lost");
          })(),
          output: outputPromise,
        }),
      );

      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validRequestBody),
      });

      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).toContain("event: error");
      expect(text).toContain("Connection lost");
    });

    it("should load chat history from DB and include in messages", async () => {
      // Insert prior messages into DB
      const database = getDb();
      await database.execute(sql`
        INSERT INTO "agent_messages" (project_id, user_id, role, content, created_at)
        VALUES
          (${testProject.id}, ${testUser.id}, 'user', 'Hi', NOW() - interval '2 minutes'),
          (${testProject.id}, ${testUser.id}, 'assistant', 'Hello! How can I help?', NOW() - interval '1 minute')
      `);

      const { streamText } = await import("ai");
      const mockStreamText = streamText as ReturnType<typeof vi.fn>;
      mockStreamText.mockClear();

      const app = createTestApp();
      await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validRequestBody),
      });

      const call = mockStreamText.mock.calls[0][0];
      // Should have 2 history + 1 current = 3 messages
      expect(call.messages).toHaveLength(3);
      expect(call.messages[0].content).toBe("Hi");
      expect(call.messages[1].content).toBe("Hello! How can I help?");
    });

    it("should persist user and assistant messages to DB", async () => {
      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validRequestBody),
      });

      // Wait for stream to complete
      await res.text();

      // Check DB for persisted messages
      const database = getDb();
      const rows = (await database.execute(sql`
        SELECT role, content FROM "agent_messages"
        WHERE project_id = ${testProject.id}
        ORDER BY created_at ASC
      `)) as unknown as Array<{ role: string; content: string }>;

      expect(rows).toHaveLength(2);
      expect(rows[0].role).toBe("user");
      expect(rows[0].content).toBe("What do you see on my canvas?");
      expect(rows[1].role).toBe("assistant");
      expect(rows[1].content).toBe("I can see your canvas!");
    });
  });
});
