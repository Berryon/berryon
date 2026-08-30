import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { createMockStreamWithTools } from "./chat.test-helpers";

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
    messages: { create: (...args: unknown[]) => mockMessagesStream(...args) },
  })),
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

function send(projectId: string, message: string) {
  return createTestApp().request("/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      agentEngine: "legacy",
      projectId,
      message,
      canvasContext: {
        shapes: [],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
      },
    }),
  });
}

describe("Agent chat protocol guard", () => {
  let projectId: string;

  beforeEach(async () => {
    await cleanupDatabase();
    const user = await createTestUser({ id: "test-user-id", credits: 1000 });
    projectId = (await createTestProject(user.id)).id;
    process.env.ANTHROPIC_API_KEY = "test-api-key";
    mockMessagesStream.mockReset();
    mockSubmitGenerationTask.mockReset();
  });

  it("corrects one fake task claim and persists only the real generation task", async () => {
    const realTaskId = "33333333-3333-4333-8333-333333333333";
    mockSubmitGenerationTask.mockResolvedValueOnce({ id: realTaskId });
    mockMessagesStream
      .mockImplementationOnce(() =>
        createMockStreamWithTools(
          '<message>正在生成。</message>\n[Generation task old-id] image status=queued prompt="old"',
        ),
      )
      .mockImplementationOnce(() =>
        createMockStreamWithTools(
          "<message>现在提交真实任务。</message>",
          [
            {
              id: "toolu_real",
              name: "generate_image",
              input: { prompt: "Fresh pet food poster", aspectRatio: "1:1" },
            },
          ],
          "tool_use",
        ),
      );

    const response = await send(projectId, "直接生成一张海报");
    const streamText = await response.text();
    expect(mockMessagesStream).toHaveBeenCalledTimes(2);
    expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
    expect(streamText).not.toContain("old-id");
    expect(streamText).not.toContain("正在生成");
    expect(streamText).toContain(realTaskId);

    const correctionCall = mockMessagesStream.mock.calls[1][0] as {
      messages: Array<{ role: string; content: string | unknown[] }>;
    };
    expect(correctionCall.messages.at(-1)?.content).toContain("server-owned");

    const database = getDb();
    const runs = (await database.execute(
      sql`SELECT id, status FROM agent_runs WHERE project_id = ${projectId}`,
    )) as unknown as Array<{ id: string; status: string }>;
    expect(runs[0].status).toBe("completed");
    const steps = (await database.execute(
      sql`SELECT response_content FROM agent_steps WHERE run_id = ${runs[0].id} ORDER BY turn_index`,
    )) as unknown as Array<{ response_content: { rawText: string } }>;
    expect(steps).toHaveLength(2);
    expect(steps[0].response_content.rawText).toContain("old-id");

    const messages = (await database.execute(
      sql`SELECT content FROM agent_messages WHERE project_id = ${projectId} AND role = 'assistant'`,
    )) as unknown as Array<{ content: Array<Record<string, unknown>> }>;
    expect(JSON.stringify(messages)).not.toContain("old-id");
    expect(messages[0].content).toContainEqual(
      expect.objectContaining({ type: "generation_task", taskId: realTaskId }),
    );
  });

  it("retries when the provider ignores a required generation tool", async () => {
    const realTaskId = "44444444-4444-4444-8444-444444444444";
    mockSubmitGenerationTask.mockResolvedValueOnce({ id: realTaskId });
    mockMessagesStream
      .mockImplementationOnce(() =>
        createMockStreamWithTools("<message>好的，我来生成。</message>"),
      )
      .mockImplementationOnce(() =>
        createMockStreamWithTools("<message>好的，立即生成。</message>"),
      )
      .mockImplementationOnce(() =>
        createMockStreamWithTools(
          "<message>准备图片生成。</message>",
          [
            {
              id: "toolu_required",
              name: "generate_image",
              input: { prompt: "A minimal seaside landscape", aspectRatio: "1:1" },
            },
          ],
          "tool_use",
        ),
      );

    const streamText = await (await send(projectId, "生成一个海边的风景图片")).text();

    expect(mockMessagesStream).toHaveBeenCalledTimes(3);
    expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
    expect(streamText).not.toContain("好的，我来生成");
    expect(streamText).toContain(realTaskId);
    const correctionCall = mockMessagesStream.mock.calls[2][0] as {
      messages: Array<{ role: string; content: string | unknown[] }>;
    };
    expect(correctionCall.messages.at(-1)?.content).toContain("required tool");
    expect(correctionCall.messages.at(-1)?.content).toContain("generate_image");
  });

  it.each([
    ["message envelope", "<message>[Generation task fake] image status=queued</message>"],
    ["plain text", "[Generation task fake] image status=queued"],
  ])("does not stream a fake task marker from %s", async (_label, providerText) => {
    mockMessagesStream
      .mockImplementationOnce(() => createMockStreamWithTools(providerText))
      .mockImplementationOnce(() =>
        createMockStreamWithTools("<message>已恢复为正常回复。</message>"),
      );

    const streamText = await (await send(projectId, "继续")).text();
    expect(streamText).not.toContain("Generation task");
    expect(streamText).not.toContain("fake");
    expect(streamText).toContain("恢复为正常回复");
  });

  it("retries an unclosed message envelope without persisting partial text", async () => {
    mockMessagesStream
      .mockImplementationOnce(() =>
        createMockStreamWithTools("<message>This partial answer must be discarded"),
      )
      .mockImplementationOnce(() =>
        createMockStreamWithTools("<message>This complete answer is safe.</message>"),
      );

    const streamText = await (await send(projectId, "给我一个完整建议")).text();
    const visibleText = [...streamText.matchAll(/event: message_delta\ndata: ({[^\n]+})/g)]
      .map((match) => (JSON.parse(match[1]) as { text: string }).text)
      .join("");

    expect(mockMessagesStream).toHaveBeenCalledTimes(2);
    expect(visibleText).not.toContain("partial answer");
    expect(visibleText).toContain("complete answer");
    const messages = (await getDb().execute(
      sql`SELECT content FROM agent_messages WHERE project_id = ${projectId} AND role = 'assistant'`,
    )) as unknown as Array<{ content: Array<Record<string, unknown>> }>;
    expect(JSON.stringify(messages)).not.toContain("partial answer");
    expect(JSON.stringify(messages)).toContain("complete answer");
  });

  it("pairs rejected tool calls with an error tool_result", async () => {
    mockMessagesStream
      .mockImplementationOnce(() =>
        createMockStreamWithTools(
          "<message>正在移动。</message>\n[Generation task fake] image status=queued",
          [
            {
              id: "toolu_canonical",
              name: "move_shape",
              input: { shapeId: "shape:1", x: 10, y: 20 },
            },
          ],
          "tool_use",
        ),
      )
      .mockImplementationOnce(() =>
        createMockStreamWithTools("<message>无法执行该动作。</message>"),
      );

    const streamText = await (await send(projectId, "移动元素")).text();
    expect(streamText).not.toContain("正在移动");
    const correctionCall = mockMessagesStream.mock.calls[1][0] as {
      messages: Array<{ role: string; content: string | unknown[] }>;
    };
    expect(correctionCall.messages.at(-1)?.content).toEqual([
      expect.objectContaining({
        type: "tool_result",
        tool_use_id: "toolu_canonical",
        is_error: true,
      }),
    ]);
  });

  it("fails after a third consecutive protocol violation instead of completing", async () => {
    mockMessagesStream
      .mockImplementationOnce(() =>
        createMockStreamWithTools(
          "<message>正在生成。</message>\n[Generation task fake] image status=queued",
        ),
      )
      .mockImplementationOnce(() =>
        createMockStreamWithTools("<message>仍在执行。</message>", [], "tool_use"),
      )
      .mockImplementationOnce(() =>
        createMockStreamWithTools("<message>依然在执行。</message>", [], "tool_use"),
      );

    const streamText = await (await send(projectId, "直接生成一张海报")).text();
    expect(mockMessagesStream).toHaveBeenCalledTimes(3);
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
    expect(streamText).toContain("event: error");
    expect(streamText).not.toContain("正在生成");
    expect(streamText).not.toContain("仍在执行");

    const database = getDb();
    const runs = (await database.execute(
      sql`SELECT id, status FROM agent_runs WHERE project_id = ${projectId}`,
    )) as unknown as Array<{ id: string; status: string }>;
    expect(runs[0].status).toBe("failed");
    const steps = (await database.execute(
      sql`SELECT id FROM agent_steps WHERE run_id = ${runs[0].id}`,
    )) as unknown as unknown[];
    expect(steps).toHaveLength(3);
    const messages = (await database.execute(
      sql`SELECT content FROM agent_messages WHERE project_id = ${projectId} AND role = 'assistant'`,
    )) as unknown as Array<{ content: unknown }>;
    expect(messages).toHaveLength(1);
    expect(JSON.stringify(messages[0].content)).toContain(
      "Error: Agent repeatedly returned an invalid action protocol",
    );
    expect(JSON.stringify(messages[0].content)).not.toContain("正在生成");
  });

  it("completes normal text-only advice without retrying", async () => {
    mockMessagesStream.mockImplementationOnce(() =>
      createMockStreamWithTools("<message>建议先确定版式与主标题。</message>"),
    );

    await (await send(projectId, "给我一些海报建议，不要生成")).text();
    expect(mockMessagesStream).toHaveBeenCalledTimes(1);

    const runs = (await getDb().execute(
      sql`SELECT status FROM agent_runs WHERE project_id = ${projectId}`,
    )) as unknown as Array<{ status: string }>;
    expect(runs[0].status).toBe("completed");
  });

  it("does not force paid generation when the model only answers in text", async () => {
    mockMessagesStream.mockImplementationOnce(() =>
      createMockStreamWithTools("<message>生成图片会消耗多少积分取决于所选模型。</message>"),
    );

    const streamText = await (await send(projectId, "生成图片会消耗多少积分？")).text();
    expect(mockMessagesStream).toHaveBeenCalledTimes(1);
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
    expect(streamText).toContain("取决于所选模型");

    const runs = (await getDb().execute(
      sql`SELECT status FROM agent_runs WHERE project_id = ${projectId}`,
    )) as unknown as Array<{ status: string }>;
    expect(runs[0].status).toBe("completed");
  });
});
