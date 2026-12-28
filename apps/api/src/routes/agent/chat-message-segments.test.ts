import "./output-review.test-support";

// This suite covers task/route business behavior; resource ownership is exercised in media-upload-service.test.ts.
vi.mock("../../lib/media-resource-access", async (original) => ({
  ...(await original<typeof import("../../lib/media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
  readVerifiedImageDimensions: vi.fn(async () => ({ width: 1, height: 1 })),
}));

import { agentMessageSegmentSchema } from "@repo/shared";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { agentRuns } from "../../db/schema";
import { grantGenerationClearance } from "../../lib/generation-clearance-service";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { createMockStreamWithTools } from "./chat.test-helpers";
import {
  createMockStreamWithImageTool,
  createMockStreamWithImageToolOnly,
  createMockStreamWithText,
  parseSSE,
} from "./chat-message-segments.test-helpers";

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
  default: vi.fn().mockImplementation(function MockAnthropic() {
    return {
      messages: { create: (...args: unknown[]) => mockMessagesStream(...args) },
    };
  }),
}));

vi.mock("../../lib/generation-task-service", () => ({
  GenerationTaskSubmissionError: class GenerationTaskSubmissionError extends Error {},
  submitGenerationTask: (...args: unknown[]) => mockSubmitGenerationTask(...args),
}));

import chatRoute from "./chat";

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
    // These legacy-engine tests model a self-host deployment configured with only an Anthropic key.
    vi.stubEnv("SELF_HOST_MODE", "true");
    const testUser = await createTestUser({ id: "test-user-id", balanceMicroUsd: 10_000_000 });
    await grantGenerationClearance({ userId: "test-user-id", sessionId: "test-session-id" });
    testProject = await createTestProject(testUser.id);
    mockMessagesStream.mockReset();
    mockSubmitGenerationTask.mockReset();
  });

  it("reconciles an accepted submission before any model or generation work", async () => {
    const clientSubmissionId = "ba118164-9788-48e8-9b17-3132ad2d6495";
    const [run] = await getDb()
      .insert(agentRuns)
      .values({
        projectId: testProject.id,
        userId: "test-user-id",
        model: "previous-provider",
        status: "completed",
        clientSubmissionId,
      })
      .returning({ id: agentRuns.id });
    const response = await createTestApp().request("/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        clientSubmissionId,
        message: "Retry the same request",
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 100, h: 100 },
        },
      }),
    });
    expect(await response.json()).toMatchObject({
      success: true,
      data: { runId: run.id, duplicate: true },
    });
    expect(mockMessagesStream).not.toHaveBeenCalled();
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
  });

  it("streams a generation task contract while persisting message-owned task data", async () => {
    const taskId = "33333333-3333-4333-8333-333333333333";
    const prompt = "Premium sunscreen bottle on a sunlit beach";
    mockSubmitGenerationTask.mockResolvedValueOnce({ id: taskId, status: "queued" });
    mockMessagesStream.mockImplementationOnce(() => createMockStreamWithImageTool(prompt));
    const res = await createTestApp().request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentEngine: "legacy",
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
    const streamText = await res.text();
    const sseEvents = parseSSE(streamText);

    expect(sseEvents.map((event) => event.event)).toEqual([
      "run_started",
      "text_segment_start",
      "message_delta",
      "text_segment_end",
      "action_status",
      "action",
      "done",
    ]);
    expect(sseEvents.find((event) => event.event === "action_status")?.data).toMatchObject({
      type: "generate_image",
      status: "pending",
      taskId,
    });
    expect(sseEvents.find((event) => event.event === "action")?.data).toMatchObject({
      _type: "generation_task_submitted",
      taskId,
      projectId: testProject.id,
      mediaType: "image",
      prompt,
      aspectRatio: "1:1",
      outputCount: 1,
    });
    expect(mockSubmitGenerationTask).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          model: "nano-banana-2",
          imageSize: "1K",
          aspectRatio: "1:1",
        }),
        source: "agent",
      }),
      expect.objectContaining({ idempotencyKey: expect.stringContaining("agent:") }),
    );

    const database = getDb();
    const messageRows = (await database.execute(sql`
      SELECT content FROM "agent_messages"
      WHERE project_id = ${testProject.id} AND role = 'assistant'
      ORDER BY created_at ASC
    `)) as unknown as Array<{ content: Array<Record<string, unknown>> }>;
    expect(messageRows).toHaveLength(1);
    expect(messageRows[0].content).toEqual([
      { type: "text", content: "我来生成一张防晒品牌图。" },
      {
        type: "generation_task",
        taskId,
        mediaType: "image",
        status: "queued",
        prompt,
        aspectRatio: "1:1",
      },
      {
        type: "action",
        action: {
          type: "generate_image",
          toolCallId: "toolu_01",
          label: "生成图片",
          labelKey: "canvas.agent.tools.generateImage",
          status: "success",
          taskId,
        },
      },
    ]);
    for (const segment of messageRows[0].content) {
      expect(() => agentMessageSegmentSchema.parse(segment)).not.toThrow();
    }

    const eventRows = (await database.execute(sql`
      SELECT type, payload FROM "agent_events"
      WHERE project_id = ${testProject.id}
      ORDER BY sequence ASC
    `)) as unknown as Array<{ type: string; payload: Record<string, unknown> }>;
    expect(eventRows.map((event) => event.type)).toEqual([
      "text_segment",
      "text_segment",
      "tool_call",
      "tool_status",
    ]);
    expect(eventRows[2].payload).toMatchObject({
      toolName: "generate_image",
      input: { prompt, aspectRatio: "1:1" },
    });
    expect(eventRows[3].payload).toMatchObject({
      toolName: "generate_image",
      status: "pending",
      taskId,
    });
  });

  it("withholds image edit narration when the model selects a missing edit base", async () => {
    mockMessagesStream.mockImplementationOnce(() =>
      createMockStreamWithTools("<message>I’ll recolor the photo.</message>", [
        {
          id: "toolu_missing",
          name: "generate_image",
          input: { prompt: "Recolor the photo", visibleCopy: [], baseReferenceId: "shape:missing" },
        },
      ]),
    );
    const response = await createTestApp().request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentEngine: "legacy",
        projectId: testProject.id,
        message: "Recolor this photo.",
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
        },
      }),
    });
    const events = parseSSE(await response.text());
    expect(events.some(({ event }) => event === "message_delta")).toBe(false);
    expect(events.find(({ event }) => event === "error")?.data).toMatchObject({
      code: "MODEL_REFERENCE_NOT_FOUND",
    });
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
  });

  it("persists user reference segments for attached references and selected canvas shapes", async () => {
    mockMessagesStream.mockImplementationOnce(() => createMockStreamWithText());

    const res = await createTestApp().request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentEngine: "legacy",
        projectId: testProject.id,
        message: "Use this prompt direction and make another country.",
        referenceImages: ["https://cdn.berryon.ai/attached-reference.webp"],
        canvasContext: {
          shapes: [
            {
              id: "shape:selected",
              type: "image",
              x: 0,
              y: 0,
              w: 512,
              h: 288,
              props: {
                assetUrl: "https://cdn.berryon.ai/selected-reference.webp",
                mediaType: "image",
                source: "ai-generated",
                prompt: "A candid live TV broadcast still for Brazil fans",
              },
            },
          ],
          selectedShapeIds: ["shape:selected"],
          viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
        },
      }),
    });

    expect(res.status).toBe(200);
    await res.text();

    const rows = (await getDb().execute(sql`
      SELECT content FROM "agent_messages"
      WHERE project_id = ${testProject.id} AND role = 'user'
      ORDER BY created_at ASC
    `)) as unknown as Array<{
      content: Array<Record<string, unknown>>;
    }>;

    expect(rows).toHaveLength(1);
    expect(rows[0].content).toEqual([
      {
        type: "text",
        content: "Use this prompt direction and make another country.",
        conversationLanguage: { tag: "en", explicit: false },
      },
      {
        type: "references",
        items: [
          {
            id: "attached:1",
            source: "attached",
            mediaType: "image",
            url: "https://cdn.berryon.ai/attached-reference.webp",
            label: "Reference 1",
          },
          {
            id: "shape:selected",
            source: "selected_shape",
            mediaType: "image",
            shapeId: "shape:selected",
            url: "https://cdn.berryon.ai/selected-reference.webp",
            label: "image",
          },
        ],
      },
    ]);
    for (const segment of rows[0].content) {
      expect(() => agentMessageSegmentSchema.parse(segment)).not.toThrow();
    }
  });

  it("normalizes GPT Image 2.5 dimensions for agent image tasks", async () => {
    const taskId = "77777777-7777-4777-8777-777777777777";
    const prompt = "Wide cinematic sunscreen campaign";
    mockSubmitGenerationTask.mockResolvedValueOnce({ id: taskId, status: "queued" });
    mockMessagesStream.mockImplementationOnce(() =>
      createMockStreamWithImageTool(prompt, "16:9", "gpt-image-2.6-flare"),
    );

    const res = await createTestApp().request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentEngine: "legacy",
        projectId: testProject.id,
        message: "生成一张 16:9 的防晒品牌图片",
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
        },
      }),
    });

    expect(res.status).toBe(200);
    const streamText = await res.text();
    const sseEvents = parseSSE(streamText);

    expect(mockSubmitGenerationTask).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          model: "gpt-image-2.6-flare",
          aspectRatio: "16:9",
          quality: "medium",
          width: 1536,
          height: 864,
        }),
        source: "agent",
      }),
      expect.objectContaining({ idempotencyKey: expect.stringContaining("agent:") }),
    );
    expect(sseEvents.find((event) => event.event === "action")?.data).toMatchObject({
      _type: "generation_task_submitted",
      taskId,
      mediaType: "image",
      aspectRatio: "1536:864",
    });
  });

  it("persists generation task segments inside the assistant message", async () => {
    const taskId = "11111111-1111-4111-8111-111111111111";
    const prompt = "Premium sunscreen bottle on a sunlit beach";
    mockSubmitGenerationTask.mockResolvedValueOnce({ id: taskId, status: "queued" });
    mockMessagesStream.mockImplementationOnce(() => createMockStreamWithImageTool(prompt));

    const res = await createTestApp().request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentEngine: "legacy",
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
        agentEngine: "legacy",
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
        toolCallId: "toolu_01",
        label: "生成图片",
        labelKey: "canvas.agent.tools.generateImage",
        status: "error",
        error: "generation queue unavailable",
      },
    });
    for (const segment of rows[0].content) {
      expect(() => agentMessageSegmentSchema.parse(segment)).not.toThrow();
    }
  });

  it("does not continue async generation submissions into stale waiting text", async () => {
    const taskId = "22222222-2222-4222-8222-222222222222";
    const prompt = "Premium sunscreen bottle on a sunlit beach";
    mockSubmitGenerationTask.mockResolvedValueOnce({ id: taskId, status: "queued" });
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
        agentEngine: "legacy",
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
    const streamText = await res.text();

    const rows = (await getDb().execute(sql`
      SELECT content FROM "agent_messages"
      WHERE project_id = ${testProject.id} AND role = 'assistant'
      ORDER BY created_at ASC
    `)) as unknown as Array<{
      content: Array<Record<string, unknown>>;
    }>;

    expect(rows).toHaveLength(1);
    expect(mockMessagesStream).toHaveBeenCalledTimes(1);
    expect(streamText).not.toContain("图片任务已提交");
    expect(rows[0].content[0]).toEqual({
      type: "text",
      content: "我来生成图片。",
    });
    expect(rows[0].content).not.toContainEqual({
      type: "text",
      content: "图片任务已提交。",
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
