/**
 * Agent Chat Multi-Turn Tests
 * Tests for the multi-turn agent loop with XML format
 */

import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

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

function createMockXMLStream(xmlText: string) {
  return {
    [Symbol.asyncIterator]: async function* () {
      const chunkSize = 10;
      for (let i = 0; i < xmlText.length; i += chunkSize) {
        yield {
          type: "content_block_delta" as const,
          index: 0,
          delta: { type: "text_delta" as const, text: xmlText.slice(i, i + chunkSize) },
        };
      }
      yield {
        type: "message_delta" as const,
        delta: { stop_reason: "end_turn" },
      };
    },
  };
}

const mockMessagesStream = vi.fn();

vi.mock("@anthropic-ai/sdk", () => ({
  default: vi.fn().mockImplementation(() => ({
    messages: { stream: (...args: unknown[]) => mockMessagesStream(...args) },
  })),
}));

import chatRoute from "./chat";

function createTestApp() {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware({ aiService, r2Service }));
  app.route("/chat", chatRoute);
  return app;
}

const validRequestBody = {
  projectId: "",
  message: "Create 3 character cards",
  canvasContext: {
    shapes: [],
    selectedShapeIds: [],
    viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
    characterCards: [],
  },
};

describe("Agent Chat - Multi-Turn Loop", () => {
  let testUser: { id: string };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    testUser = await createTestUser({ id: "test-user-id", credits: 1000 });
    testProject = await createTestProject(testUser.id);
    validRequestBody.projectId = testProject.id;
    process.env.ANTHROPIC_API_KEY = "test-api-key";
    mockMessagesStream.mockReset();
    mockMessagesStream.mockImplementation(() =>
      createMockXMLStream('<message>Hello</message>\n<done value="true" />'),
    );
  });

  it("should execute multiple turns when done=false", async () => {
    let callCount = 0;
    mockMessagesStream.mockImplementation(() => {
      callCount++;
      if (callCount === 1) {
        return createMockXMLStream(
          '<message>Creating first card...</message>\n<done value="false" />',
        );
      }
      return createMockXMLStream(
        '<message>All done!</message>\n<done value="true" />',
      );
    });

    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validRequestBody),
    });

    const text = await res.text();
    expect(text).toContain("event: done");
    expect(mockMessagesStream).toHaveBeenCalledTimes(2);
  });

  it("should stop after MAX_TURNS even if done=false", async () => {
    mockMessagesStream.mockImplementation(() =>
      createMockXMLStream(
        '<message>Still working...</message>\n<done value="false" />',
      ),
    );

    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validRequestBody),
    });

    const text = await res.text();
    expect(text).toContain("event: done");
    // MAX_TURNS is 20 but the test shouldn't run that many; it should hit the limit
    expect(mockMessagesStream.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("should merge all turn messages into one assistant DB record", async () => {
    let callCount = 0;
    mockMessagesStream.mockImplementation(() => {
      callCount++;
      if (callCount === 1) {
        return createMockXMLStream(
          '<message>Turn 1</message>\n<done value="false" />',
        );
      }
      return createMockXMLStream(
        '<message>Turn 2</message>\n<done value="true" />',
      );
    });

    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validRequestBody),
    });

    await res.text();

    const database = getDb();
    const rows = (await database.execute(sql`
      SELECT role, content FROM "agent_messages"
      WHERE project_id = ${testProject.id} AND role = 'assistant'
      ORDER BY created_at ASC
    `)) as unknown as Array<{ role: string; content: string }>;

    expect(rows).toHaveLength(1);
    expect(rows[0].content).toContain("Turn 1");
    expect(rows[0].content).toContain("Turn 2");
  });

  it("should pass feedback message to next turn", async () => {
    let callCount = 0;
    mockMessagesStream.mockImplementation((...args: unknown[]) => {
      callCount++;
      if (callCount === 1) {
        return createMockXMLStream(
          '<message>Moving shape...</message>\n<move_shape shapeId="shape:1" x="100" y="200" />\n<done value="false" />',
        );
      }
      // Verify feedback was passed in the messages
      const callArgs = args[0] as {
        messages: Array<{ role: string; content: string | unknown[] }>;
      };
      const lastMsg = callArgs.messages[callArgs.messages.length - 1];
      expect(lastMsg.role).toBe("user");
      expect(String(lastMsg.content)).toContain("[System: Turn completed");
      expect(String(lastMsg.content)).toContain("Moved shape shape:1");

      return createMockXMLStream(
        '<message>Done!</message>\n<done value="true" />',
      );
    });

    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validRequestBody),
    });

    await res.text();
    expect(mockMessagesStream).toHaveBeenCalledTimes(2);
  });
});
