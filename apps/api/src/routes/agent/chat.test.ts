// This suite covers task/route business behavior; resource ownership is exercised in media-upload-service.test.ts.
vi.mock("../../lib/media-resource-access", async (original) => ({
  ...(await original<typeof import("../../lib/media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
  readVerifiedImageDimensions: vi.fn(async () => ({ width: 1, height: 1 })),
}));

import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages } from "../../db/schema";
import { env } from "../../env";
import { grantGenerationClearance } from "../../lib/generation-clearance-service";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { startAgentRun } from "./agent-run-persistence";
import { createAgentSteeringController } from "./agent-steering-controller";
import { acceptAgentSteering } from "./agent-steering-persistence";
import { testBrandContext } from "./brand-context.fixture";
import {
  createMockStreamWithTools,
  createMockXMLStream,
  validRequestBody,
} from "./chat.test-helpers";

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
const mockSubmitGenerationTask = vi.hoisted(() => vi.fn());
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
  submitGenerationTask: (...args: unknown[]) => mockSubmitGenerationTask(...args),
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

function postChat(app: Hono, body: unknown) {
  return app.request("/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const brandContext = testBrandContext;

describe("Agent Chat Route", () => {
  let testUser: { id: string };
  let testProject: { id: string };

  beforeEach(async () => {
    // These legacy-engine tests model a self-host deployment configured with only an Anthropic key.
    vi.stubEnv("SELF_HOST_MODE", "true");
    testUser = await createTestUser({ id: "test-user-id", balanceMicroUsd: 10_000_000 });
    await grantGenerationClearance({ userId: "test-user-id", sessionId: "test-session-id" });
    testProject = await createTestProject(testUser.id);
    validRequestBody.projectId = testProject.id;
    env.ANTHROPIC_API_KEY = "test-api-key";
    mockMessagesStream.mockReset();
    mockMessagesStream.mockImplementation(() =>
      createMockXMLStream("<message>I can see your canvas!</message>"),
    );
    mockSubmitGenerationTask.mockReset();
    mockSubmitGenerationTask.mockResolvedValue({ id: "task-brand-context", status: "queued" });
    mockUploadAgentLogJson.mockReset();
    mockUploadAgentLogJson.mockImplementation(async ({ key }: { key: string; value: unknown }) => ({
      key,
      size: 123,
    }));
    mockReadR2Object.mockReset();
  });

  describe("POST /chat", () => {
    it("refuses to start a run when the balance is zero or negative", async () => {
      // Balance gating only applies on Cloud.
      vi.stubEnv("SELF_HOST_MODE", "false");
      for (const balance of [0, -5_000]) {
        await getDb().execute(
          sql`update "user" set balance_micro_usd = ${balance} where id = ${testUser.id}`,
        );
        const response = await postChat(createTestApp(), validRequestBody);
        expect(response.status).toBe(402);
        const body = (await response.json()) as { error: { code: string } };
        expect(body.error.code).toBe("INSUFFICIENT_BALANCE");
      }
      const [{ count }] = (await getDb().execute(
        sql`select count(*)::int as count from agent_runs where user_id = ${testUser.id}`,
      )) as unknown as Array<{ count: number }>;
      expect(count).toBe(0);
      expect(mockMessagesStream).not.toHaveBeenCalled();
    });

    it("returns the hourly DB limit across projects and serializes competing run admissions", async () => {
      const other = await createTestProject(testUser.id);
      await getDb().execute(sql`insert into agent_runs (user_id, project_id, created_at)
        select ${testUser.id}, ${other.id}, now() - interval '2 hours' from generate_series(1,5)`);
      await getDb().execute(sql`insert into agent_runs (user_id, project_id)
        select ${testUser.id}, ${other.id} from generate_series(1,29)`);
      const app = createTestApp();
      const responses = await Promise.all([
        postChat(app, validRequestBody),
        postChat(app, validRequestBody),
      ]);
      expect(responses.map((r) => r.status).sort()).toEqual([200, 429]);
      for (const response of responses) {
        if (response.status === 429) {
          expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
          expect(await response.json()).toMatchObject({ error: { code: "RATE_LIMITED" } });
        } else await response.text();
      }
    });

    it("submits a paid user's generation tool without a ticket or clearance SSE", async () => {
      await getDb().execute(sql`delete from generation_tickets where user_id = ${testUser.id}`);
      await getDb().execute(
        sql`update "user" set plan_tier = 'pro', subscription_status = 'active' where id = ${testUser.id}`,
      );
      mockMessagesStream.mockImplementationOnce(() =>
        createMockStreamWithTools(
          "<message>Generating.</message>",
          [
            {
              id: "toolu_01",
              name: "generate_image",
              input: { prompt: "A tree", aspectRatio: "1:1" },
            },
          ],
          "tool_use",
        ),
      );
      const response = await postChat(createTestApp(), validRequestBody);
      const events = await response.text();
      expect(events).toContain("generation_task_submitted");
      expect(events).not.toContain("generation_clearance_required");
      expect(mockSubmitGenerationTask).toHaveBeenCalledOnce();
    });

    it("deduplicates a previously accepted steering ID before model setup or paid preflight", async () => {
      const run = await startAgentRun({
        projectId: testProject.id,
        userId: testUser.id,
        model: "steering-test",
        selectedSkillId: null,
        userMessage: { text: "Start", content: [{ type: "text", content: "Start" }] },
      });
      const scope = { runId: run.runId, projectId: testProject.id, userId: testUser.id };
      await createAgentSteeringController(scope).open();
      const clientSubmissionId = randomUUID();
      await acceptAgentSteering({
        ...scope,
        clientSubmissionId,
        content: [{ type: "text", content: "Use blue" }],
        persistedContent: [{ type: "text", content: "Use blue" }],
        message: "Use blue",
        referenceImages: [],
        canvasContext: validRequestBody.canvasContext,
      });
      env.ANTHROPIC_API_KEY = "";
      const response = await postChat(createTestApp(), { ...validRequestBody, clientSubmissionId });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        success: true,
        data: { runId: run.runId, duplicate: true },
      });
      expect(mockMessagesStream).not.toHaveBeenCalled();
      expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
      expect(mockUploadAgentLogJson).not.toHaveBeenCalled();
      const rows = await getDb().execute(
        sql`SELECT id FROM agent_runs WHERE project_id = ${testProject.id}`,
      );
      expect(rows).toHaveLength(1);
    });

    describe("submission idempotency", () => {
      const countRuns = async () => {
        const rows = await getDb().execute(
          sql`SELECT id FROM agent_runs WHERE project_id = ${testProject.id}`,
        );
        return rows.length;
      };

      it("creates one run and one paid model call for concurrent posts with the same clientSubmissionId", async () => {
        const body = { ...validRequestBody, clientSubmissionId: randomUUID() };
        const app = createTestApp();
        const responses = await Promise.all([postChat(app, body), postChat(app, body)]);
        const texts = await Promise.all(responses.map((response) => response.text()));
        expect(responses.map((response) => response.status)).toEqual([200, 200]);
        expect(await countRuns()).toBe(1);
        expect(mockMessagesStream).toHaveBeenCalledTimes(1);
        // The loser is told about the existing run instead of starting new paid work.
        expect(texts.filter((text) => text.includes('"duplicate":true'))).toHaveLength(1);
      });

      it("returns the same run, with its status, when a disconnected client retries the same id", async () => {
        const body = { ...validRequestBody, clientSubmissionId: randomUUID() };
        const app = createTestApp();
        await (await postChat(app, body)).text();
        const [run] = (await getDb().execute(
          sql`SELECT id FROM agent_runs WHERE project_id = ${testProject.id}`,
        )) as unknown as Array<{ id: string }>;
        mockMessagesStream.mockClear();
        for (let attempt = 0; attempt < 2; attempt++) {
          const retry = await postChat(app, body);
          expect(retry.status).toBe(200);
          expect(await retry.json()).toMatchObject({
            success: true,
            data: { runId: run.id, duplicate: true, status: expect.any(String) },
          });
        }
        expect(await countRuns()).toBe(1);
        expect(mockMessagesStream).not.toHaveBeenCalled();
      });

      it("starts a new run when the user sends new text with a new submission id", async () => {
        const app = createTestApp();
        await (
          await postChat(app, { ...validRequestBody, clientSubmissionId: randomUUID() })
        ).text();
        await (
          await postChat(app, {
            ...validRequestBody,
            message: "Make it warmer",
            content: [{ type: "text", content: "Make it warmer" }],
            clientSubmissionId: randomUUID(),
          })
        ).text();
        expect(await countRuns()).toBe(2);
      });
    });

    it("finalizes a request stopped during preflight without calling the model", async () => {
      const abort = new AbortController();
      abort.abort();
      const response = await createTestApp().request("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: abort.signal,
        body: JSON.stringify(validRequestBody),
      });
      expect(response.status).toBe(499);
      expect(mockMessagesStream).not.toHaveBeenCalled();
      const rows = await getDb().execute(
        sql`SELECT status FROM agent_runs WHERE project_id = ${testProject.id}`,
      );
      expect(rows).toMatchObject([{ status: "cancelled" }]);
    });

    it("should return 401 when not authenticated", async () => {
      const { getSessionOrMock } = await import("../../lib/mock-session");
      (getSessionOrMock as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);

      const app = createTestApp();
      const res = await postChat(app, validRequestBody);

      expect(res.status).toBe(401);
    });

    it("should return 400 for invalid request body", async () => {
      const app = createTestApp();
      const res = await postChat(app, { invalid: true });

      expect(res.status).toBe(400);
    });

    it("should return 400 for empty message", async () => {
      const app = createTestApp();
      const res = await postChat(app, { ...validRequestBody, message: "" });

      expect(res.status).toBe(400);
    });

    it("should return 404 for non-existent project", async () => {
      const app = createTestApp();
      const res = await postChat(app, {
        ...validRequestBody,
        projectId: "00000000-0000-0000-0000-000000000000",
      });

      expect(res.status).toBe(404);
    });

    it("should return 403 for project owned by another user", async () => {
      const otherUser = await createTestUser({ id: "other-user-id" });
      const otherProject = await createTestProject(otherUser.id);

      const app = createTestApp();
      const res = await postChat(app, { ...validRequestBody, projectId: otherProject.id });

      expect(res.status).toBe(403);
    });

    it.each([
      ["true", 422, "LLM_KEY_REQUIRED", "chat model API key"],
      ["false", 503, "SERVICE_UNAVAILABLE", "not configured"],
    ])("reports a missing chat key with self-host %s", async (selfHost, status, code, text) => {
      vi.stubEnv("SELF_HOST_MODE", selfHost);
      env.ANTHROPIC_API_KEY = "";

      const app = createTestApp();
      const res = await postChat(app, validRequestBody);

      expect(res.status).toBe(status);
      const json = (await res.json()) as { error: { code: string; message: string } };
      expect(json.error.code).toBe(code);
      expect(json.error.message).toContain(text);
    });

    it("should stream untagged provider text as message_delta events", async () => {
      mockMessagesStream.mockImplementationOnce(() =>
        createMockXMLStream("Streaming plain text response"),
      );

      const app = createTestApp();
      const res = await postChat(app, validRequestBody);

      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/event-stream");
      const text = await res.text();
      expect(text).toContain('event: message_delta\ndata: {"text":"Streaming "}');
      expect(text).toContain('event: message_delta\ndata: {"text":"plain text"}');
      expect(text).toContain("event: done");
    });

    it("should recover a late message envelope once without streaming its markup", async () => {
      mockMessagesStream.mockImplementationOnce(() =>
        createMockXMLStream("Preface before XML. <message>Structured reply.</message>"),
      );
      const res = await postChat(createTestApp(), validRequestBody);
      expect(await res.text()).not.toMatch(/<\/?message>/);
      const rows = (await getDb().execute(
        sql`SELECT content FROM "agent_messages" WHERE project_id = ${testProject.id} AND role = 'assistant'`,
      )) as unknown as Array<{ content: unknown }>;
      expect(rows).toHaveLength(1);
      expect(rows[0].content).toEqual([
        { type: "text", content: "Preface before XML. Structured reply." },
      ]);
    });

    it("should not drop text outside message tags", async () => {
      mockMessagesStream.mockImplementationOnce(() =>
        createMockXMLStream("<message>第一句。</message>\n\n后面还有完整正文。"),
      );

      const app = createTestApp();
      const res = await postChat(app, validRequestBody);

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

    it("persists only an R2-backed request snapshot reference", async () => {
      const app = createTestApp();
      const res = await postChat(app, validRequestBody);

      expect(res.status).toBe(200);
      await res.text();

      expect(mockUploadAgentLogJson).toHaveBeenCalledTimes(1);
      const uploaded = mockUploadAgentLogJson.mock.calls[0][0];
      expect(uploaded.key).toMatch(
        new RegExp(`^agent-logs/dev/${testProject.id}/[0-9a-f-]{36}\\.json$`),
      );
      expect(typeof uploaded.value).toBe("object");
      expect(uploaded.value).toHaveProperty("system");
      expect(uploaded.value).toHaveProperty("tools");

      const rows = (await getDb().execute(sql`
        SELECT request_snapshot FROM "agent_runs"
        WHERE project_id = ${testProject.id}
      `)) as unknown as Array<{ request_snapshot: unknown }>;
      expect(rows).toHaveLength(1);
      const stored = rows[0].request_snapshot as { r2Key: string; size: number };
      expect(stored.r2Key).toBe(uploaded.key);
      expect(stored.size).toBe(123);
      expect(JSON.stringify(stored)).not.toContain("You are Berryon AI");
    });

    it("still runs the conversation when snapshot storage fails", async () => {
      mockUploadAgentLogJson.mockRejectedValueOnce(new Error("r2 unavailable"));

      const app = createTestApp();
      const res = await postChat(app, validRequestBody);

      expect(res.status).toBe(200);
      expect(await res.text()).toContain("event: done");

      const rows = (await getDb().execute(sql`
        SELECT request_snapshot FROM "agent_runs"
        WHERE project_id = ${testProject.id}
      `)) as unknown as Array<{ request_snapshot: unknown }>;
      expect(rows).toHaveLength(1);
      expect(rows[0].request_snapshot).toBeNull();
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
      const res = await postChat(app, validRequestBody);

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
      const res = await postChat(app, validRequestBody);

      const text = await res.text();
      expect(text).toContain("event: message_delta");
      expect(text).toContain("move_shape");
      expect(text).toContain("select_shape");
      expect(text).toContain("event: done");
    });

    it("should pass system prompt with XML format docs and tools to Anthropic SDK", async () => {
      const app = createTestApp();
      const res = await postChat(app, validRequestBody);
      await res.text();

      expect(mockMessagesStream).toHaveBeenCalledTimes(1);
      const call = mockMessagesStream.mock.calls[0][0];
      // Trusted system instructions stay separate from per-request canvas data.
      expect(Array.isArray(call.system)).toBe(true);
      expect(call.system).toHaveLength(1);
      expect(call.system[0].cache_control).toEqual({ type: "ephemeral" });
      // Static block now documents XML format
      expect(call.system[0].text).toContain("Response Format");
      expect(call.system[0].text).toContain("<message>");
      expect(call.tools).toBeDefined();
      expect(call.tools.length).toBeGreaterThan(0);
      expect(call.tools.some((t: { name: string }) => t.name === "generate_image")).toBe(true);
      // Should use auto tool choice but disable parallel tool use for side-effectful tools
      expect(call.tool_choice).toEqual({ type: "auto", disable_parallel_tool_use: true });
      // Messages should include user message
      const lastMessage = call.messages[call.messages.length - 1];
      expect(lastMessage.content[0].text).toContain("2 shapes");
      expect(lastMessage.content.at(-1).text).toContain("What do you see on my canvas?");
    });

    it("should ignore client brand context when the project has no server binding", async () => {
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
      const res = await postChat(app, { ...validRequestBody, brandContext });

      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).toContain("generation_task_submitted");

      expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
      const submitted = mockSubmitGenerationTask.mock.calls[0][0];
      expect(submitted.request.prompt.split("\n\n")).toEqual([
        "A premium workstation hero image",
        "Treat the preceding description as visual direction only. Preserve requested existing reference lettering. Add no new lettering.",
      ]);
      expect(submitted.metadata.displayPrompt).toBe("A premium workstation hero image");
      expect(submitted.request.aspectRatio).toBe("16:9");

      const firstLlmCall = mockMessagesStream.mock.calls[0][0];
      const dynamicContext = firstLlmCall.messages.at(-1).content[0].text;
      expect(dynamicContext).not.toContain("Brand Context");
      expect(dynamicContext).not.toContain("Nova Labs");
    });

    it("should attach explicit reference images to generated image requests", async () => {
      const r2Key = `projects/${testProject.id}/reference.png`;
      const referenceUrl = `https://media.berryon.ai/${r2Key}`;
      await getDb().insert(aiImages).values({
        projectId: testProject.id,
        userId: testUser.id,
        source: "upload",
        r2Key,
        r2Url: referenceUrl,
        width: 512,
        height: 512,
        fileSize: 4096,
      });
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
                referenceIds: ["attached:1"],
              },
            },
          ],
          "tool_use",
        ),
      );

      const app = createTestApp();
      const res = await postChat(app, {
        ...validRequestBody,
        referenceImages: [referenceUrl],
      });

      expect(res.status).toBe(200);
      await res.text();

      expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
      const submitted = mockSubmitGenerationTask.mock.calls[0][0];
      expect(submitted.request.referenceImages).toEqual([referenceUrl]);

      const firstLlmCall = mockMessagesStream.mock.calls[0][0];
      const currentContent = firstLlmCall.messages.at(-1).content;
      expect(currentContent[0].text).toContain("User-Attached Reference Images");
      expect(currentContent[0].text).toContain("Count: 1");
      expect(currentContent).toContainEqual({
        type: "image",
        source: { type: "url", url: referenceUrl },
      });
    });

    it("should handle empty canvas context", async () => {
      const app = createTestApp();
      const res = await postChat(app, {
        ...validRequestBody,
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
        },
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
      const res = await postChat(app, validRequestBody);

      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).toContain("event: error");
      expect(text).not.toContain("Connection lost");
      expect(text).toContain("I couldn't complete that request");
    });

    it("persists a user language choice across a card-only follow-up in an English UI", async () => {
      const app = createTestApp();
      const first = await postChat(app, {
        ...validRequestBody,
        message: "请用中文回答，找一些秋季参考图",
        uiLocale: "en",
      });
      expect(first.status).toBe(200);
      await first.text();
      await getDb().execute(
        sql`UPDATE agent_messages SET content=json_build_array(json_build_object('type','text','content',repeat('x',100000))) WHERE project_id=${testProject.id} AND role='assistant'`,
      );
      const second = await postChat(app, {
        ...validRequestBody,
        uiLocale: "en",
        content: [
          {
            type: "text",
            content: "Search for more references. Reply in English.",
            inspiration: { kind: "similar", cardId: randomUUID() },
            conversationLanguage: { tag: "en", explicit: true },
          },
        ],
      });
      expect(second.status).toBe(200);
      await second.text();
      expect(
        mockMessagesStream.mock.calls.at(-1)?.[0].messages.at(-1).content.at(-1).text,
      ).toContain("[Response language: Chinese");
      const rows = (await getDb().execute(
        sql`SELECT content FROM agent_messages WHERE project_id=${testProject.id} AND role='user'`,
      )) as unknown as Array<{ content: { conversationLanguage?: unknown }[] }>;
      expect(rows).toHaveLength(2);
      for (const row of rows)
        expect(row.content[0].conversationLanguage).toEqual({ tag: "zh", explicit: true });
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
      const res = await postChat(app, validRequestBody);
      await res.text();

      const call = mockMessagesStream.mock.calls[0][0];
      expect(call.messages).toHaveLength(3);
      expect(call.messages[0].content).toBe("Hi");
      expect(call.messages[1].content).toBe("Hello! How can I help?");
    });

    it("should persist user and assistant messages to DB", async () => {
      const app = createTestApp();
      const res = await postChat(app, validRequestBody);

      await res.text();

      const database = getDb();
      const rows = (await database.execute(sql`
        SELECT role, content FROM "agent_messages"
        WHERE project_id = ${testProject.id}
        ORDER BY created_at ASC, id ASC
      `)) as unknown as Array<{
        role: string;
        content: Array<{ type: string; content?: string; items?: unknown[] }>;
      }>;

      expect(rows).toHaveLength(2);
      expect(rows[0].role).toBe("user");
      expect(rows[0].content).toEqual([
        {
          type: "text",
          content: "What do you see on my canvas?",
          conversationLanguage: { tag: "en", explicit: false },
        },
        {
          type: "references",
          items: [
            {
              id: "shape:1",
              source: "selected_shape",
              mediaType: "image",
              shapeId: "shape:1",
              label: "image",
            },
          ],
        },
      ]);
      expect(rows[1].role).toBe("assistant");
      const assistantText = rows[1].content.map((s) => s.content).join("");
      expect(assistantText).toContain("I can see your canvas!");
    });
  });
});
