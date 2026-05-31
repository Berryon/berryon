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

const mockMessagesStream = vi.fn();

vi.mock("@anthropic-ai/sdk", () => ({
  default: vi.fn().mockImplementation(() => ({
    messages: { stream: (...args: unknown[]) => mockMessagesStream(...args) },
  })),
}));

vi.mock("../../lib/generation-task-service", () => ({
  GenerationTaskSubmissionError: class GenerationTaskSubmissionError extends Error {},
  submitGenerationTask: vi.fn().mockResolvedValue({ id: "task-arrange-events" }),
}));

import chatRoute from "./chat";

function createTestApp() {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware({ aiService, r2Service }));
  app.route("/chat", chatRoute);
  return app;
}

function createMockArrangeStream() {
  const input = {
    layout: "row",
    gap: 30,
    positions: [
      { shapeId: "image-a", x: 100, y: 120 },
      { shapeId: "shape:image-b", x: 450, y: 120 },
    ],
  };

  return {
    finalMessage: vi.fn().mockResolvedValue({
      id: "msg-arrange",
      type: "message",
      role: "assistant",
      model: "claude-sonnet-4-6",
      content: [
        { type: "text", text: "<message>I will arrange the images into a row.</message>" },
        {
          type: "tool_use",
          id: "toolu_arrange",
          name: "arrange_shapes",
          input,
        },
      ],
      stop_reason: "tool_use",
      stop_sequence: null,
      usage: { input_tokens: 18, output_tokens: 26 },
      container: null,
    }),
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "content_block_delta" as const,
        index: 0,
        delta: {
          type: "text_delta" as const,
          text: "<message>I will arrange the images into a row.</message>",
        },
      };
      yield {
        type: "content_block_start" as const,
        index: 1,
        content_block: {
          type: "tool_use" as const,
          id: "toolu_arrange",
          name: "arrange_shapes",
        },
      };
      yield {
        type: "content_block_delta" as const,
        index: 1,
        delta: { type: "input_json_delta" as const, partial_json: JSON.stringify(input) },
      };
      yield { type: "content_block_stop" as const, index: 1 };
      yield { type: "message_delta" as const, delta: { stop_reason: "tool_use" } };
    },
  };
}

function createMockDoneStream() {
  return {
    finalMessage: vi.fn().mockResolvedValue({
      id: "msg-arrange-done",
      type: "message",
      role: "assistant",
      model: "claude-sonnet-4-6",
      content: [{ type: "text", text: "<message>Done.</message>" }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 8, output_tokens: 5 },
      container: null,
    }),
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "content_block_delta" as const,
        index: 0,
        delta: { type: "text_delta" as const, text: "<message>Done.</message>" },
      };
      yield { type: "message_delta" as const, delta: { stop_reason: "end_turn" } };
    },
  };
}

describe("Agent chat arrange runtime events", () => {
  let projectId = "";

  beforeEach(async () => {
    await cleanupDatabase();
    await createTestUser({ id: "test-user-id", credits: 1000 });
    const project = await createTestProject("test-user-id");
    projectId = project.id;
    process.env.ANTHROPIC_API_KEY = "test-api-key";
    mockMessagesStream.mockReset();
    mockMessagesStream
      .mockImplementationOnce(() => createMockArrangeStream())
      .mockImplementation(() => createMockDoneStream());
  });

  it("executes non-destructive arrange shapes directly without confirmation", async () => {
    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId,
        message: "Arrange these images",
        canvasContext: {
          shapes: [
            { id: "shape:image-a", type: "image", x: 0, y: 0, w: 200, h: 120 },
            { id: "shape:image-b", type: "image", x: 300, y: 0, w: 200, h: 120 },
          ],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 1280, h: 720 },
        },
      }),
    });

    expect(res.status).toBe(200);
    const streamText = await res.text();
    expect(streamText).toContain("event: action");
    expect(streamText).toContain('"_type":"arrange_shapes"');

    const database = getDb();
    const runs = (await database.execute(sql`
      SELECT id, status
      FROM "agent_runs"
      WHERE project_id = ${projectId} AND user_id = 'test-user-id'
    `)) as unknown as Array<{ id: string; status: string }>;
    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe("completed");

    const events = (await database.execute(sql`
      SELECT type, payload
      FROM "agent_events"
      WHERE run_id = ${runs[0].id}
      ORDER BY created_at ASC, id ASC
    `)) as unknown as Array<{ type: string; payload: Record<string, unknown> }>;

    expect(events.map((event) => event.type)).not.toContain("confirmation_request");
    const arrangeStatus = events.find(
      (event) => event.type === "tool_status" && event.payload.toolName === "arrange_shapes",
    );
    const arrangeChange = events.find(
      (event) => event.type === "canvas_change" && event.payload.action === "arrange",
    );
    expect(arrangeStatus?.payload).toMatchObject({
      toolCallId: "toolu_arrange",
      toolName: "arrange_shapes",
      status: "success",
      requiresConfirmation: false,
    });
    expect(arrangeChange?.payload).toMatchObject({
      action: "arrange",
      shapeIds: ["image-a", "shape:image-b"],
    });
  });
});
