import { agentMessageSegmentSchema } from "@repo/shared";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: { id: "test-user-id", name: "Test User", email: "test@example.com" },
    session: { id: "test-session-id" },
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

const mockMessagesStream = vi.fn();
const mockSubmitGenerationTask = vi.hoisted(() => vi.fn());

vi.mock("@anthropic-ai/sdk", () => ({
  default: vi.fn().mockImplementation(() => ({
    messages: { stream: (...args: unknown[]) => mockMessagesStream(...args) },
  })),
}));

vi.mock("../../lib/generation-task-service", () => ({
  GenerationTaskSubmissionError: class GenerationTaskSubmissionError extends Error {},
  submitGenerationTask: (...args: unknown[]) => mockSubmitGenerationTask(...args),
}));

import chatRoute from "./chat";

function createMockStreamWithImageTool(taskPrompt: string) {
  return {
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "content_block_delta" as const,
        index: 0,
        delta: {
          type: "text_delta" as const,
          text: "<message>我来生成一张防晒品牌图。</message>",
        },
      };
      yield {
        type: "content_block_start" as const,
        index: 1,
        content_block: { type: "tool_use" as const, id: "toolu_01", name: "generate_image" },
      };
      yield {
        type: "content_block_delta" as const,
        index: 1,
        delta: {
          type: "input_json_delta" as const,
          partial_json: JSON.stringify({ prompt: taskPrompt, aspectRatio: "1:1" }),
        },
      };
      yield { type: "content_block_stop" as const, index: 1 };
      yield { type: "message_delta" as const, delta: { stop_reason: "end_turn" } };
    },
  };
}

function createMockStreamWithImageToolOnly(taskPrompt: string) {
  return {
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "content_block_start" as const,
        index: 0,
        content_block: { type: "tool_use" as const, id: "toolu_01", name: "generate_image" },
      };
      yield {
        type: "content_block_delta" as const,
        index: 0,
        delta: {
          type: "input_json_delta" as const,
          partial_json: JSON.stringify({ prompt: taskPrompt, aspectRatio: "1:1" }),
        },
      };
      yield { type: "content_block_stop" as const, index: 0 };
      yield { type: "message_delta" as const, delta: { stop_reason: "tool_use" } };
    },
  };
}

function createTestApp() {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware({ aiService, r2Service }));
  app.route("/chat", chatRoute);
  return app;
}

describe("Agent chat message segments", () => {
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    const testUser = await createTestUser({ id: "test-user-id", credits: 1000 });
    testProject = await createTestProject(testUser.id);
    process.env.ANTHROPIC_API_KEY = "test-api-key";
    mockMessagesStream.mockReset();
    mockSubmitGenerationTask.mockReset();
  });

  it("persists generation task segments inside the assistant message", async () => {
    const taskId = "11111111-1111-4111-8111-111111111111";
    const prompt = "Premium sunscreen bottle on a sunlit beach";
    mockSubmitGenerationTask.mockResolvedValueOnce({ id: taskId });
    mockMessagesStream.mockImplementationOnce(() => createMockStreamWithImageTool(prompt));

    const res = await createTestApp().request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        message: "生成一个防晒品牌图片",
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
        },
      }),
    });

    expect(res.status).toBe(200);
    await res.text();

    const rows = (await getDb().execute(sql`
      SELECT content FROM "agent_messages"
      WHERE project_id = ${testProject.id} AND role = 'assistant'
      ORDER BY created_at ASC
    `)) as unknown as Array<{
      content: Array<Record<string, unknown>>;
    }>;

    expect(rows).toHaveLength(1);
    expect(rows[0].content).toContainEqual({
      type: "generation_task",
      taskId,
      mediaType: "image",
      status: "queued",
      prompt,
      aspectRatio: "1:1",
    });
    for (const segment of rows[0].content) {
      expect(() => agentMessageSegmentSchema.parse(segment)).not.toThrow();
    }
  });

  it("persists generation submission failures as assistant-owned action segments", async () => {
    const prompt = "Premium sunscreen bottle on a sunlit beach";
    mockSubmitGenerationTask.mockRejectedValueOnce(new Error("generation queue unavailable"));
    mockMessagesStream.mockImplementationOnce(() => createMockStreamWithImageTool(prompt));

    const res = await createTestApp().request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        message: "生成一个防晒品牌图片",
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
        },
      }),
    });

    expect(res.status).toBe(200);
    await res.text();

    const rows = (await getDb().execute(sql`
      SELECT content FROM "agent_messages"
      WHERE project_id = ${testProject.id} AND role = 'assistant'
      ORDER BY created_at ASC
    `)) as unknown as Array<{
      content: Array<Record<string, unknown>>;
    }>;

    expect(rows).toHaveLength(1);
    expect(rows[0].content).toContainEqual({
      type: "action",
      action: {
        type: "generate_image",
        label: "生成图片",
        status: "error",
        error: "generation queue unavailable",
      },
    });
    for (const segment of rows[0].content) {
      expect(() => agentMessageSegmentSchema.parse(segment)).not.toThrow();
    }
  });

  it("persists an English server fallback text segment when the model returns only tool_use", async () => {
    const taskId = "22222222-2222-4222-8222-222222222222";
    const prompt = "Premium sunscreen bottle on a sunlit beach";
    mockSubmitGenerationTask.mockResolvedValueOnce({ id: taskId });
    mockMessagesStream
      .mockImplementationOnce(() => createMockStreamWithImageToolOnly(prompt))
      .mockImplementationOnce(() => ({
        [Symbol.asyncIterator]: async function* () {
          yield {
            type: "content_block_delta" as const,
            index: 0,
            delta: {
              type: "text_delta" as const,
              text: "<message>图片任务已提交。</message>",
            },
          };
          yield { type: "message_delta" as const, delta: { stop_reason: "end_turn" } };
        },
      }));

    const res = await createTestApp().request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        message: "生成一个防晒品牌图片",
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
        },
      }),
    });

    expect(res.status).toBe(200);
    await res.text();

    const rows = (await getDb().execute(sql`
      SELECT content FROM "agent_messages"
      WHERE project_id = ${testProject.id} AND role = 'assistant'
      ORDER BY created_at ASC
    `)) as unknown as Array<{
      content: Array<Record<string, unknown>>;
    }>;

    expect(rows).toHaveLength(1);
    expect(rows[0].content[0]).toEqual({
      type: "text",
      content: "I'll generate an image.",
    });
    expect(rows[0].content).toContainEqual({
      type: "generation_task",
      taskId,
      mediaType: "image",
      status: "queued",
      prompt,
      aspectRatio: "1:1",
    });
    for (const segment of rows[0].content) {
      expect(() => agentMessageSegmentSchema.parse(segment)).not.toThrow();
    }
  });
});
