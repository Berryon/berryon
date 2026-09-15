import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { env } from "../../env";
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
    session: { id: "test-session-id" },
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

const mockMessagesStream = vi.fn();
const mockUploadAgentLogJson = vi.hoisted(() =>
  vi.fn(async ({ key }: { key: string; value: unknown }) => ({ key, size: 123 })),
);
const mockReadR2Object = vi.hoisted(() => vi.fn());

vi.mock("@anthropic-ai/sdk", () => ({
  default: vi.fn().mockImplementation(function MockAnthropic() {
    return {
      messages: { create: (...args: unknown[]) => mockMessagesStream(...args) },
    };
  }),
}));

vi.mock("../../lib/generation-task-service", () => ({
  GenerationTaskSubmissionError: class GenerationTaskSubmissionError extends Error {},
  submitGenerationTask: vi.fn().mockResolvedValue({ id: "task-skill-runtime" }),
}));

vi.mock("../../lib/r2", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/r2")>();
  return {
    ...actual,
    uploadAgentLogJson: mockUploadAgentLogJson,
    readR2Object: mockReadR2Object,
  };
});

import chatRoute from "./chat";

function createTestApp() {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware({ aiService, r2Service }));
  app.route("/chat", chatRoute);
  return app;
}

function createMockXMLStream(xmlText: string) {
  return {
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "content_block_delta" as const,
        index: 0,
        delta: { type: "text_delta" as const, text: xmlText },
      };
      yield { type: "message_delta" as const, delta: { stop_reason: "end_turn" } };
    },
  };
}

async function withEmptyAnthropicApiKey(callback: () => Promise<void>) {
  const originalApiKey = env.ANTHROPIC_API_KEY;
  env.ANTHROPIC_API_KEY = "";
  try {
    await callback();
  } finally {
    env.ANTHROPIC_API_KEY = originalApiKey;
  }
}

const validRequestBody = {
  agentEngine: "legacy" as const,
  projectId: "",
  message: "What do you see on my canvas?",
  canvasContext: {
    shapes: [{ id: "shape:1", type: "image", x: 100, y: 200, w: 300, h: 400 }],
    selectedShapeIds: ["shape:1"],
    viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
  },
};

describe("Agent Chat Skill Runtime", () => {
  beforeEach(async () => {
    await cleanupDatabase();
    const user = await createTestUser({ id: "test-user-id", credits: 1000 });
    const project = await createTestProject(user.id);
    validRequestBody.projectId = project.id;
    env.ANTHROPIC_API_KEY = "test-api-key";
    mockMessagesStream.mockReset();
    mockMessagesStream.mockImplementation(() =>
      createMockXMLStream("<message>I can see your canvas!</message>"),
    );
  });

  it("passes explicit User-selected Skill context to Anthropic SDK", async () => {
    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...validRequestBody, selectedSkillId: "photo-to-crayon" }),
    });
    await res.text();

    expect(mockMessagesStream).toHaveBeenCalledTimes(1);
    const call = mockMessagesStream.mock.calls[0][0];
    expect(call.system).toHaveLength(2);
    expect(call.system[1].text).toContain("User-selected Skill");
    expect(call.system[1].text).toContain("photo-to-crayon");
    expect(call.system[1].text).toContain("Use only when the user requests this effect");
    expect(call.system[1].text).toContain("recipe.md");
  });

  it("lets creative requests continue as normal chat", async () => {
    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...validRequestBody, message: "帮我做一个设计" }),
    });

    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain("请选择一个具体能力");
    expect(text).toContain("I can see your canvas!");
    expect(mockMessagesStream).toHaveBeenCalledTimes(1);
  });

  it("does not force a Skill when the user asks for design consultation only", async () => {
    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...validRequestBody,
        message: "我在做一个高端防晒品牌，先不要生成图，帮我梳理 3 个视觉方向。",
      }),
    });

    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain("请选择一个具体能力");
    expect(text).toContain("I can see your canvas!");
    expect(mockMessagesStream).toHaveBeenCalledTimes(1);
  });

  it("persists a completed Skill Router choice without an API key", async () => {
    expect(env.ANTHROPIC_API_KEY).toBe("test-api-key");
    await withEmptyAnthropicApiKey(async () => {
      expect(env.ANTHROPIC_API_KEY).toBe("");
      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...validRequestBody,
          message: "继续",
          selectedSkillId: "missing_skill",
        }),
      });

      expect(res.status).toBe(200);
      const stream = await res.text();

      const database = getDb();
      const runs = (await database.execute(sql`
        SELECT * FROM "agent_runs" WHERE project_id = ${validRequestBody.projectId}
      `)) as unknown as Array<{
        id: string;
        status: string;
        model: string | null;
        user_message_id: string | null;
        assistant_message_id?: string | null;
      }>;
      const messages = (await database.execute(sql`
        SELECT id, role, created_at FROM "agent_messages"
        WHERE project_id = ${validRequestBody.projectId}
        ORDER BY created_at ASC, id ASC
      `)) as unknown as Array<{ id: string; role: string; created_at: string }>;
      const events = (await database.execute(sql`
        SELECT run_id, type, payload FROM "agent_events"
        WHERE project_id = ${validRequestBody.projectId}
        ORDER BY sequence ASC
      `)) as unknown as Array<{
        run_id: string;
        type: string;
        payload: Record<string, unknown>;
      }>;

      expect(runs).toHaveLength(1);
      expect(runs[0]).toMatchObject({ status: "completed", model: "skill-router" });
      expect(stream).toContain(
        `event: done\ndata: ${JSON.stringify({ runId: runs[0].id, status: "completed" })}`,
      );
      expect(messages.map((message) => message.role)).toEqual(["user", "assistant"]);
      expect(new Date(messages[1].created_at).getTime()).toBeGreaterThan(
        new Date(messages[0].created_at).getTime(),
      );
      expect(runs[0].user_message_id).toBe(messages[0].id);
      expect(runs[0].assistant_message_id).toBe(messages[1].id);
      expect(events).toHaveLength(2);
      expect(events.map((event) => event.run_id)).toEqual([runs[0].id, runs[0].id]);
      expect(events[0]).toMatchObject({
        type: "text_segment",
        payload: { role: "user", text: "继续" },
      });
      expect(events[1]).toMatchObject({
        type: "text_segment",
        payload: { role: "assistant" },
      });
      expect(mockMessagesStream).not.toHaveBeenCalled();
    });
    expect(env.ANTHROPIC_API_KEY).toBe("test-api-key");
  });
});
