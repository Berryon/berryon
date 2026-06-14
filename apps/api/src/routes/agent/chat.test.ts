import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { testBrandContext } from "./brand-context.fixture";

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
function createTestApp() {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware({ aiService, r2Service }));
  app.route("/chat", chatRoute);
  return app;
}

const validRequestBody = {
  projectId: "",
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
  },
};
const brandContext = testBrandContext;

describe("Agent Chat Route", () => {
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
      createMockXMLStream("<message>I can see your canvas!</message>"),
    );
    mockSubmitGenerationTask.mockReset();
    mockSubmitGenerationTask.mockResolvedValue({ id: "task-brand-context" });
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

    it("should not drop text outside message tags", async () => {
      mockMessagesStream.mockImplementationOnce(() =>
        createMockXMLStream("<message>第一句。</message>\n\n后面还有完整正文。"),
      );

      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validRequestBody),
      });

      const text = await res.text();
      expect(text).toContain('event: message_delta\ndata: {"text":"第"}');
      expect(text).toContain('event: message_delta\ndata: {"text":"一句。"}');
      expect(text).toContain('event: message_delta\ndata: {"text":"后面还有完整正文。"}');

      const database = getDb();
      const rows = (await database.execute(sql`
        SELECT role, content FROM "agent_messages"
        WHERE project_id = ${testProject.id} AND role = 'assistant'
        ORDER BY created_at ASC
      `)) as unknown as Array<{ role: string; content: Array<{ type: string; content: string }> }>;

      expect(rows).toHaveLength(1);
      const combined = rows[0].content.map((s) => s.content).join("");
      expect(combined).toContain("第一句。");
      expect(combined).toContain("后面还有完整正文。");
    });

    it("should stream action events for tool_use canvas actions", async () => {
      mockMessagesStream.mockImplementationOnce(() =>
        createMockStreamWithTools(
          "<message>Moving shape.</message>",
          [{ id: "toolu_01", name: "move_shape", input: { shapeId: "shape:1", x: 10, y: 20 } }],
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
      expect(text).toContain("event: message_delta");
      expect(text).toContain("event: action");
      expect(text).toContain("move_shape");
      expect(text).toContain("event: done");
    });

    it("should handle multiple tool_use actions", async () => {
      mockMessagesStream.mockImplementationOnce(() =>
        createMockStreamWithTools(
          "<message>OK</message>",
          [
            { id: "toolu_01", name: "move_shape", input: { shapeId: "shape:1", x: 10, y: 20 } },
            { id: "toolu_02", name: "select_shape", input: { shapeIds: ["shape:2"] } },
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
      expect(text).toContain("event: message_delta");
      expect(text).toContain("move_shape");
      expect(text).toContain("select_shape");
      expect(text).toContain("event: done");
    });

    it("should pass system prompt with XML format docs and tools to Anthropic SDK", async () => {
      const app = createTestApp();
      await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validRequestBody),
      });

      expect(mockMessagesStream).toHaveBeenCalledTimes(1);
      const call = mockMessagesStream.mock.calls[0][0];
      // System should be an array of TextBlockParam with static + dynamic blocks
      expect(Array.isArray(call.system)).toBe(true);
      expect(call.system).toHaveLength(2);
      expect(call.system[0].cache_control).toEqual({ type: "ephemeral" });
      // Static block now documents XML format
      expect(call.system[0].text).toContain("Response Format");
      expect(call.system[0].text).toContain("<message>");
      // Dynamic block contains canvas info
      expect(call.system[1].text).toContain("2 shapes");
      // Should include tools
      expect(call.tools).toBeDefined();
      expect(call.tools.length).toBeGreaterThan(0);
      expect(call.tools.some((t: { name: string }) => t.name === "generate_image")).toBe(true);
      // Should use auto tool choice but disable parallel tool use for side-effectful tools
      expect(call.tool_choice).toEqual({ type: "auto", disable_parallel_tool_use: true });
      // Messages should include user message
      const lastMessage = call.messages[call.messages.length - 1];
      expect(lastMessage.content).toContain("What do you see on my canvas?");
    });

    it("should accept brand context and merge its prompt prefix into generated image prompts", async () => {
      mockMessagesStream.mockImplementationOnce(() =>
        createMockStreamWithTools(
          "<message>Generating a branded image.</message>",
          [
            {
              id: "toolu_01",
              name: "generate_image",
              input: {
                prompt: "A premium workstation hero image",
                aspectRatio: "16:9",
              },
            },
          ],
          "tool_use",
        ),
      );

      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...validRequestBody, brandContext }),
      });

      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).toContain("generation_task_submitted");

      expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
      const submitted = mockSubmitGenerationTask.mock.calls[0][0];
      expect(submitted.request.prompt).toBe(
        "A premium workstation hero image\n\nBrand style: black and white cinematic workstation, precise UI chrome.",
      );
      expect(submitted.request.aspectRatio).toBe("16:9");
      expect(submitted.request.referenceImages).toEqual(["data:image/png;base64,abc"]);

      const firstLlmCall = mockMessagesStream.mock.calls[0][0];
      expect(firstLlmCall.system[1].text).toContain("Brand Context");
      expect(firstLlmCall.system[1].text).toContain("Nova Labs");
      expect(firstLlmCall.system[1].text).toContain("Visual references: logo: Primary logo");
      expect(firstLlmCall.system[1].text).not.toContain("base64,abc");
    });

    it("should attach explicit reference images to generated image requests", async () => {
      mockMessagesStream.mockImplementationOnce(() =>
        createMockStreamWithTools(
          "<message>Generating with your references.</message>",
          [
            {
              id: "toolu_01",
              name: "generate_image",
              input: {
                prompt: "A premium product hero image",
                aspectRatio: "1:1",
              },
            },
          ],
          "tool_use",
        ),
      );

      const app = createTestApp();
      const res = await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...validRequestBody,
          brandContext,
          referenceImages: ["https://cdn.example.com/reference.png"],
        }),
      });

      expect(res.status).toBe(200);
      await res.text();

      expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
      const submitted = mockSubmitGenerationTask.mock.calls[0][0];
      expect(submitted.request.referenceImages).toEqual([
        "https://cdn.example.com/reference.png",
        "data:image/png;base64,abc",
      ]);

      const firstLlmCall = mockMessagesStream.mock.calls[0][0];
      expect(firstLlmCall.system[1].text).toContain("User-Attached Reference Images");
      expect(firstLlmCall.system[1].text).toContain("Count: 1");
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
          },
        }),
      });

      expect(res.status).toBe(200);
    });

    it("should handle stream errors gracefully", async () => {
      mockMessagesStream.mockImplementationOnce(() => ({
        [Symbol.asyncIterator]: async function* () {
          yield {
            type: "content_block_delta" as const,
            index: 0,
            delta: { type: "text_delta" as const, text: "Start" },
          };
          throw new Error("Connection lost");
        },
      }));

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
      const database = getDb();
      const userContent = JSON.stringify([{ type: "text", content: "Hi" }]);
      const assistantContent = JSON.stringify([
        { type: "text", content: "Hello! How can I help?" },
      ]);
      await database.execute(sql`
        INSERT INTO "agent_messages" (project_id, user_id, role, content, created_at)
        VALUES
          (${testProject.id}, ${testUser.id}, 'user', ${userContent}::jsonb, NOW() - interval '2 minutes'),
          (${testProject.id}, ${testUser.id}, 'assistant', ${assistantContent}::jsonb, NOW() - interval '1 minute')
      `);

      const app = createTestApp();
      await app.request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validRequestBody),
      });

      const call = mockMessagesStream.mock.calls[0][0];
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

      await res.text();

      const database = getDb();
      const rows = (await database.execute(sql`
        SELECT role, content FROM "agent_messages"
        WHERE project_id = ${testProject.id}
        ORDER BY created_at ASC
      `)) as unknown as Array<{ role: string; content: Array<{ type: string; content: string }> }>;

      expect(rows).toHaveLength(2);
      expect(rows[0].role).toBe("user");
      expect(rows[0].content).toEqual([{ type: "text", content: "What do you see on my canvas?" }]);
      expect(rows[1].role).toBe("assistant");
      const assistantText = rows[1].content.map((s) => s.content).join("");
      expect(assistantText).toContain("I can see your canvas!");
    });
  });
});
