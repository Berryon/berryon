/**
 * Agent Chat Multi-Turn Tests
 * Tests for the multi-turn agent loop with tool_use continuation
 * Loop continues when stop_reason="tool_use" and tool blocks are present.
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

function createMockStreamWithTools(
  xmlText: string,
  tools: Array<{ id: string; name: string; input: Record<string, unknown> }> = [],
  stopReason = "end_turn",
) {
  return {
    [Symbol.asyncIterator]: async function* () {
      if (xmlText) {
        const chunkSize = 10;
        for (let i = 0; i < xmlText.length; i += chunkSize) {
          yield {
            type: "content_block_delta" as const,
            index: 0,
            delta: { type: "text_delta" as const, text: xmlText.slice(i, i + chunkSize) },
          };
        }
      }
      for (let i = 0; i < tools.length; i++) {
        const tool = tools[i];
        yield {
          type: "content_block_start" as const,
          index: xmlText ? i + 1 : i,
          content_block: { type: "tool_use" as const, id: tool.id, name: tool.name },
        };
        yield {
          type: "content_block_delta" as const,
          index: xmlText ? i + 1 : i,
          delta: { type: "input_json_delta" as const, partial_json: JSON.stringify(tool.input) },
        };
        yield {
          type: "content_block_stop" as const,
          index: xmlText ? i + 1 : i,
        };
      }
      yield {
        type: "message_delta" as const,
        delta: { stop_reason: stopReason },
      };
    },
  };
}

function createMockXMLStream(xmlText: string) {
  return createMockStreamWithTools(xmlText, [], "end_turn");
}

function createMockStreamWithFinalMessage(
  xmlText: string,
  tools: Array<{ id: string; name: string; input: Record<string, unknown> }>,
  finalContent: unknown[],
  stopReason = "tool_use",
  usage: Record<string, number> = { input_tokens: 10, output_tokens: 20 },
) {
  return {
    ...createMockStreamWithTools(xmlText, tools, stopReason),
    finalMessage: vi.fn().mockResolvedValue({
      id: "msg-final",
      type: "message",
      role: "assistant",
      model: "claude-sonnet-4-6",
      content: finalContent,
      stop_reason: stopReason,
      stop_sequence: null,
      usage,
      container: null,
    }),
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
    mockMessagesStream.mockImplementation(() => createMockXMLStream("<message>Hello</message>"));
  });

  it("should execute multiple turns when stop_reason=tool_use", async () => {
    let callCount = 0;
    mockMessagesStream.mockImplementation(() => {
      callCount++;
      if (callCount === 1) {
        // First turn: tool_use triggers continuation
        return createMockStreamWithTools(
          "<message>Creating first card...</message>",
          [
            {
              id: "toolu_01",
              name: "create_script",
              input: { title: "Card 1", content: "Content 1" },
            },
          ],
          "tool_use",
        );
      }
      // Second turn: end_turn stops the loop
      return createMockXMLStream("<message>All done!</message>");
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

  it("should stop after MAX_TURNS even if tool_use continues", async () => {
    // Always return tool_use to trigger continuation
    mockMessagesStream.mockImplementation(() =>
      createMockStreamWithTools(
        "<message>Still working...</message>",
        [
          {
            id: `toolu_${Date.now()}`,
            name: "create_script",
            input: { title: "Script", content: "Content" },
          },
        ],
        "tool_use",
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
    // Should hit MAX_TURNS limit
    expect(mockMessagesStream.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("should merge all turn messages into one assistant DB record", async () => {
    let callCount = 0;
    mockMessagesStream.mockImplementation(() => {
      callCount++;
      if (callCount === 1) {
        return createMockStreamWithTools(
          "<message>Turn 1</message>",
          [
            {
              id: "toolu_01",
              name: "create_script",
              input: { title: "Script", content: "Content" },
            },
          ],
          "tool_use",
        );
      }
      return createMockXMLStream("<message>Turn 2</message>");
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
    `)) as unknown as Array<{ role: string; content: Array<{ type: string; content: string }> }>;

    expect(rows).toHaveLength(1);
    const combined = rows[0].content.map((s) => s.content).join("");
    expect(combined).toContain("Turn 1");
    expect(combined).toContain("Turn 2");
  });

  it("should pass tool_result to next turn", async () => {
    let callCount = 0;
    mockMessagesStream.mockImplementation((...args: unknown[]) => {
      callCount++;
      if (callCount === 1) {
        return createMockStreamWithTools(
          "<message>Moving shape...</message>",
          [
            {
              id: "toolu_01",
              name: "move_shape",
              input: { shapeId: "shape:1", x: 100, y: 200 },
            },
          ],
          "tool_use",
        );
      }
      // Verify tool_result was passed in the messages
      const callArgs = args[0] as {
        messages: Array<{ role: string; content: string | unknown[] }>;
      };
      const lastMsg = callArgs.messages[callArgs.messages.length - 1];
      expect(lastMsg.role).toBe("user");
      // tool_result content should contain feedback about the move
      const content = lastMsg.content;
      expect(Array.isArray(content)).toBe(true);
      const toolResult = (content as Array<{ type: string; tool_use_id?: string }>).find(
        (b) => b.type === "tool_result",
      );
      expect(toolResult).toBeDefined();

      return createMockXMLStream("<message>Done!</message>");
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

  it("should pass full final message content to the next assistant turn", async () => {
    const finalContent = [
      { type: "text", text: "<message>Canonical final content.</message>" },
      {
        type: "tool_use",
        id: "toolu_01",
        name: "move_shape",
        input: { shapeId: "shape:1", x: 100, y: 200 },
      },
    ];
    let callCount = 0;
    mockMessagesStream.mockImplementation((...args: unknown[]) => {
      callCount++;
      if (callCount === 1) {
        return createMockStreamWithFinalMessage(
          "<message>Streamed partial content.</message>",
          [
            {
              id: "toolu_01",
              name: "move_shape",
              input: { shapeId: "shape:1", x: 100, y: 200 },
            },
          ],
          finalContent,
        );
      }

      const callArgs = args[0] as {
        messages: Array<{ role: string; content: string | unknown[] }>;
      };
      const assistantMessage = callArgs.messages.find((message) => message.role === "assistant");
      expect(assistantMessage?.content).toEqual(finalContent);
      return createMockXMLStream("<message>Done!</message>");
    });

    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validRequestBody),
    });

    const text = await res.text();
    expect(text).toContain("event: done");
    expect(text).not.toContain("event: error");
    expect(mockMessagesStream).toHaveBeenCalledTimes(2);
  });

  it("should continue multiple tool results with matching ids and persist step metadata", async () => {
    const firstTurnContent = [
      { type: "text", text: "<message>Updating the canvas.</message>" },
      {
        type: "tool_use",
        id: "toolu_move",
        name: "move_shape",
        input: { shapeId: "shape:1", x: 100, y: 200 },
      },
      {
        type: "tool_use",
        id: "toolu_select",
        name: "select_shape",
        input: { shapeIds: ["shape:1"] },
      },
    ];
    const secondTurnContent = [{ type: "text", text: "<message>Done!</message>" }];
    let callCount = 0;
    mockMessagesStream.mockImplementation((...args: unknown[]) => {
      callCount++;
      if (callCount === 1) {
        return createMockStreamWithFinalMessage(
          "<message>Updating the canvas.</message>",
          [
            {
              id: "toolu_move",
              name: "move_shape",
              input: { shapeId: "shape:1", x: 100, y: 200 },
            },
            {
              id: "toolu_select",
              name: "select_shape",
              input: { shapeIds: ["shape:1"] },
            },
          ],
          firstTurnContent,
          "tool_use",
          {
            input_tokens: 111,
            output_tokens: 222,
            cache_creation_input_tokens: 7,
            cache_read_input_tokens: 13,
          },
        );
      }

      const callArgs = args[0] as {
        messages: Array<{ role: string; content: string | unknown[] }>;
      };
      const lastMessage = callArgs.messages[callArgs.messages.length - 1];
      expect(lastMessage.role).toBe("user");
      expect(lastMessage.content).toEqual([
        expect.objectContaining({ type: "tool_result", tool_use_id: "toolu_move" }),
        expect.objectContaining({ type: "tool_result", tool_use_id: "toolu_select" }),
      ]);
      return createMockStreamWithFinalMessage(
        "<message>Done!</message>",
        [],
        secondTurnContent,
        "end_turn",
        { input_tokens: 333, output_tokens: 444 },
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
    expect(text).not.toContain("event: error");

    const database = getDb();
    const steps = (await database.execute(sql`
      SELECT turn_index, model, request_hash, stop_reason, usage
      FROM "agent_steps"
      WHERE run_id = (
        SELECT id FROM "agent_runs"
        WHERE project_id = ${testProject.id} AND user_id = ${testUser.id}
        LIMIT 1
      )
      ORDER BY turn_index ASC
    `)) as unknown as Array<{
      turn_index: number;
      model: string | null;
      request_hash: string | null;
      stop_reason: string | null;
      usage: Record<string, unknown> | null;
    }>;
    expect(steps).toHaveLength(2);
    expect(steps.map((step) => step.turn_index)).toEqual([0, 1]);
    expect(steps.map((step) => step.stop_reason)).toEqual(["tool_use", "end_turn"]);
    expect(steps[0].usage).toMatchObject({
      input_tokens: 111,
      output_tokens: 222,
      cache_creation_input_tokens: 7,
      cache_read_input_tokens: 13,
      estimated_context_tokens: expect.any(Number),
    });
    expect(steps[1].usage).toMatchObject({ input_tokens: 333, output_tokens: 444 });
    for (const step of steps) {
      expect(step.model).toBeTruthy();
      expect(step.request_hash).toMatch(/^[a-f0-9]{64}$/);
    }
  });
});
