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
    messages: { create: (...args: unknown[]) => mockMessagesStream(...args) },
  })),
}));

vi.mock("../../lib/generation-task-service", () => ({
  GenerationTaskSubmissionError: class GenerationTaskSubmissionError extends Error {},
  submitGenerationTask: vi.fn().mockResolvedValue({ id: "task-runtime-events" }),
}));

import chatRoute from "./chat";

function createTestApp() {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware({ aiService, r2Service }));
  app.route("/chat", chatRoute);
  return app;
}

function createMockStream() {
  return {
    finalMessage: vi.fn().mockResolvedValue({
      id: "msg-runtime-events",
      type: "message",
      role: "assistant",
      model: "claude-sonnet-4-6",
      content: [
        { type: "text", text: "<message>Runtime ready.</message>" },
        {
          type: "tool_use",
          id: "toolu_01",
          name: "select_shape",
          input: { shapeIds: ["shape:1"] },
        },
      ],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 12, output_tokens: 34 },
      container: null,
    }),
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "content_block_delta" as const,
        index: 0,
        delta: { type: "text_delta" as const, text: "<message>Runtime ready.</message>" },
      };
      yield {
        type: "content_block_start" as const,
        index: 1,
        content_block: { type: "tool_use" as const, id: "toolu_01", name: "select_shape" },
      };
      yield {
        type: "content_block_delta" as const,
        index: 1,
        delta: { type: "input_json_delta" as const, partial_json: '{"shapeIds":["shape:1"]}' },
      };
      yield { type: "content_block_stop" as const, index: 1 };
      yield { type: "message_delta" as const, delta: { stop_reason: "end_turn" } };
    },
  };
}

function createMockDeleteStream() {
  return {
    finalMessage: vi.fn().mockResolvedValue({
      id: "msg-confirm-delete",
      type: "message",
      role: "assistant",
      model: "claude-sonnet-4-6",
      content: [
        { type: "text", text: "<message>I need your confirmation before deleting it.</message>" },
        {
          type: "tool_use",
          id: "toolu_delete",
          name: "delete_shape",
          input: { shapeId: "shape:danger" },
        },
      ],
      stop_reason: "tool_use",
      stop_sequence: null,
      usage: { input_tokens: 14, output_tokens: 21 },
      container: null,
    }),
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "content_block_delta" as const,
        index: 0,
        delta: {
          type: "text_delta" as const,
          text: "<message>I need your confirmation before deleting it.</message>",
        },
      };
      yield {
        type: "content_block_start" as const,
        index: 1,
        content_block: { type: "tool_use" as const, id: "toolu_delete", name: "delete_shape" },
      };
      yield {
        type: "content_block_delta" as const,
        index: 1,
        delta: { type: "input_json_delta" as const, partial_json: '{"shapeId":"shape:danger"}' },
      };
      yield { type: "content_block_stop" as const, index: 1 };
      yield { type: "message_delta" as const, delta: { stop_reason: "tool_use" } };
    },
  };
}

function createMockVideoConfirmationStream() {
  return {
    finalMessage: vi.fn().mockResolvedValue({
      id: "msg-confirm-video",
      type: "message",
      role: "assistant",
      model: "claude-sonnet-4-6",
      content: [
        { type: "text", text: "<message>I need your confirmation before generating it.</message>" },
        {
          type: "tool_use",
          id: "toolu_video",
          name: "generate_video",
          input: {
            prompt: "A product reveal video",
            aspectRatio: "16:9",
            duration: 8,
          },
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
          text: "<message>I need your confirmation before generating it.</message>",
        },
      };
      yield {
        type: "content_block_start" as const,
        index: 1,
        content_block: { type: "tool_use" as const, id: "toolu_video", name: "generate_video" },
      };
      yield {
        type: "content_block_delta" as const,
        index: 1,
        delta: {
          type: "input_json_delta" as const,
          partial_json: '{"prompt":"A product reveal video","aspectRatio":"16:9","duration":8}',
        },
      };
      yield { type: "content_block_stop" as const, index: 1 };
      yield { type: "message_delta" as const, delta: { stop_reason: "tool_use" } };
    },
  };
}

describe("Agent chat runtime events", () => {
  let projectId = "";

  beforeEach(async () => {
    await cleanupDatabase();
    await createTestUser({ id: "test-user-id", credits: 1000 });
    const project = await createTestProject("test-user-id");
    projectId = project.id;
    mockMessagesStream.mockReset();
    mockMessagesStream.mockImplementation(() => createMockStream());
  });

  it("persists a reconstructable run with events and model step", async () => {
    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId,
        message: "Select the image",
        canvasContext: {
          shapes: [{ id: "shape:1", type: "image", x: 0, y: 0, w: 200, h: 120 }],
          selectedShapeIds: ["shape:1"],
          viewportBounds: { x: 0, y: 0, w: 1280, h: 720 },
        },
      }),
    });

    expect(res.status).toBe(200);
    await res.text();

    const database = getDb();
    const runs = (await database.execute(sql`
      SELECT *
      FROM "agent_runs"
      WHERE project_id = ${projectId} AND user_id = 'test-user-id'
    `)) as unknown as Array<{
      id: string;
      status: string;
      model: string | null;
      user_message_id: string | null;
      assistant_message_id?: string | null;
    }>;
    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe("completed");
    expect(runs[0].model).toBeTruthy();

    const persistedMessages = (await database.execute(sql`
      SELECT id, role
      FROM "agent_messages"
      WHERE project_id = ${projectId} AND user_id = 'test-user-id'
      ORDER BY created_at ASC, id ASC
    `)) as unknown as Array<{ id: string; role: string }>;
    expect(persistedMessages).toHaveLength(2);
    expect(runs[0].user_message_id).toBe(
      persistedMessages.find((message) => message.role === "user")?.id,
    );
    expect(runs[0].assistant_message_id).toBe(
      persistedMessages.find((message) => message.role === "assistant")?.id,
    );

    const events = (await database.execute(sql`
      SELECT type, payload
      FROM "agent_events"
      WHERE run_id = ${runs[0].id}
      ORDER BY sequence ASC
    `)) as unknown as Array<{ type: string; payload: Record<string, unknown> }>;
    expect(events.map((event) => event.type)).toEqual([
      "text_segment",
      "text_segment",
      "tool_call",
      "tool_status",
      "canvas_change",
    ]);
    expect(events[0].payload).toMatchObject({ role: "user", text: "Select the image" });
    expect(events[1].payload).toMatchObject({ role: "assistant", text: "Runtime ready." });
    expect(events[2].payload).toMatchObject({
      toolCallId: "toolu_01",
      toolName: "select_shape",
      input: { shapeIds: ["shape:1"] },
      labelKey: "canvas.agent.tools.selectShape",
      mutatesCanvas: true,
      costsCredits: false,
      requiresConfirmation: false,
    });
    expect(events[3].payload).toMatchObject({
      toolCallId: "toolu_01",
      toolName: "select_shape",
      status: "success",
      labelKey: "canvas.agent.tools.selectShape",
      mutatesCanvas: true,
      costsCredits: false,
      requiresConfirmation: false,
    });
    expect(events[4].payload).toMatchObject({
      action: "select",
      shapeIds: ["shape:1"],
    });

    const steps = (await database.execute(sql`
      SELECT turn_index, provider, model, response_content, stop_reason
      FROM "agent_steps"
      WHERE run_id = ${runs[0].id}
    `)) as unknown as Array<{
      turn_index: number;
      provider: string;
      model: string | null;
      response_content: unknown;
      stop_reason: string | null;
    }>;
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({
      turn_index: 0,
      provider: "anthropic",
      model: runs[0].model,
      stop_reason: "stop",
    });
    expect(steps[0].response_content).toMatchObject({
      rawText: "<message>Runtime ready.</message>",
      finishReason: "stop",
      providerFinishReason: "end_turn",
      modelIdentity: {
        provider: "anthropic",
        protocol: "anthropic-messages",
        model: runs[0].model,
      },
      toolUseBlocks: [
        {
          toolUseId: "toolu_01",
          name: "select_shape",
          input: { shapeIds: ["shape:1"] },
        },
      ],
    });
    expect(steps[0].response_content).not.toHaveProperty("messageContent");
  });

  it("marks the run failed and persists an error event when streaming fails", async () => {
    mockMessagesStream.mockImplementationOnce(() => ({
      [Symbol.asyncIterator]() {
        return {
          next: async () => {
            throw new Error("Provider disconnected");
          },
        };
      },
    }));

    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId,
        message: "Try again",
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 1280, h: 720 },
        },
      }),
    });

    expect(res.status).toBe(200);
    await res.text();

    const database = getDb();
    const runs = (await database.execute(sql`
      SELECT id, status, assistant_message_id
      FROM "agent_runs"
      WHERE project_id = ${projectId} AND user_id = 'test-user-id'
    `)) as unknown as Array<{
      id: string;
      status: string;
      assistant_message_id: string | null;
    }>;
    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe("failed");
    expect(runs[0].assistant_message_id).toBeNull();

    const events = (await database.execute(sql`
      SELECT type, payload
      FROM "agent_events"
      WHERE run_id = ${runs[0].id}
      ORDER BY sequence ASC
    `)) as unknown as Array<{ type: string; payload: Record<string, unknown> }>;
    expect(events.map((event) => event.type)).toEqual(["text_segment", "error"]);
    expect(events[1].payload).toMatchObject({
      message: "Provider disconnected",
      retryable: true,
    });
  });

  it("executes destructive tools without rendering a confirmation gate", async () => {
    mockMessagesStream.mockImplementationOnce(() => createMockDeleteStream());

    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId,
        message: "Delete the selected shape",
        canvasContext: {
          shapes: [{ id: "shape:danger", type: "image", x: 0, y: 0, w: 200, h: 120 }],
          selectedShapeIds: ["shape:danger"],
          viewportBounds: { x: 0, y: 0, w: 1280, h: 720 },
        },
      }),
    });

    expect(res.status).toBe(200);
    const streamText = await res.text();
    expect(streamText).toContain("event: action");
    expect(streamText).toContain('"_type":"delete_shape"');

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
      ORDER BY sequence ASC
    `)) as unknown as Array<{ type: string; payload: Record<string, unknown> }>;

    expect(events.map((event) => event.type)).not.toContain("confirmation_request");
    const deleteStatus = events.find(
      (event) => event.type === "tool_status" && event.payload.toolCallId === "toolu_delete",
    );
    const deleteCanvasChange = events.find(
      (event) => event.type === "canvas_change" && event.payload.action === "delete",
    );
    expect(deleteStatus?.payload).toMatchObject({
      toolCallId: "toolu_delete",
      toolName: "delete_shape",
      status: "success",
      requiresConfirmation: false,
    });
    expect(deleteCanvasChange?.payload).toMatchObject({
      action: "delete",
      shapeIds: ["shape:danger"],
    });
  });

  it("submits high-cost generation without a confirmation request", async () => {
    mockMessagesStream.mockImplementationOnce(() => createMockVideoConfirmationStream());

    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId,
        message: "Generate an 8 second video",
        generationOverrides: {
          videoModelId: "kling-v3-pro",
        },
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 1280, h: 720 },
        },
      }),
    });

    expect(res.status).toBe(200);
    await res.text();

    const database = getDb();
    const events = (await database.execute(sql`
      SELECT type, payload
      FROM "agent_events"
      WHERE project_id = ${projectId} AND user_id = 'test-user-id'
      ORDER BY sequence ASC
    `)) as unknown as Array<{ type: string; payload: Record<string, unknown> }>;
    const toolStatus = events.find((event) => event.type === "tool_status");

    expect(events.map((event) => event.type)).not.toContain("confirmation_request");
    expect(toolStatus?.payload).toMatchObject({
      status: "pending",
      toolCallId: "toolu_video",
      toolName: "generate_video",
      requiresConfirmation: false,
    });
  });
});
