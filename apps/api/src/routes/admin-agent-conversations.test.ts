import {
  type AdminAgentConversationDetail,
  type AdminAgentConversationListInput,
  type AdminAgentConversationListResponse,
  adminAgentConversationDetailSchema,
  adminAgentConversationListResponseSchema,
} from "@repo/shared";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appLogger } from "../lib/logger";
import adminRoute from "./admin";
import {
  seedAgentEvent,
  seedAgentMessage,
  seedAgentRun,
  seedAgentStep,
  seedConversationOwner,
  softDeleteProject,
} from "./admin-agent-conversations.test-helpers";

const sessionState = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string },
}));

vi.mock("../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () => {
    const current = sessionState.current;
    if (!current) return null;
    return {
      user: current,
      session: { id: `session-${current.id}` },
    };
  }),
  isMockSessionEnabled: vi.fn(() => false),
}));

const app = new Hono().route("/api/admin", adminRoute);
const missingRunId = "00000000-0000-4000-8000-000000000099";

function setAdmin(id = "admin-1") {
  sessionState.current = { id, email: "admin@example.com", name: "Admin" };
}

function post(path: string, body: unknown) {
  return app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function readData<T>(response: Response): Promise<T> {
  const body = (await response.json()) as { success: boolean; data?: T };
  expect(body.success).toBe(true);
  if (!body.data) throw new Error("Expected a successful API payload");
  return body.data;
}

async function list(input: Partial<AdminAgentConversationListInput> = {}) {
  const response = await post("/api/admin/agent-conversations/list", input);
  expect(response.status).toBe(200);
  return readData<AdminAgentConversationListResponse>(response);
}

beforeEach(() => {
  sessionState.current = null;
  process.env.ADMIN_EMAILS = "admin@example.com";
});

afterEach(() => {
  // biome-ignore lint/performance/noDelete: process.env keys must be removed, not stringified.
  delete process.env.ADMIN_EMAILS;
  vi.restoreAllMocks();
});

describe("admin Agent conversation authorization", () => {
  it.each([
    ["list", {}],
    ["detail", { runId: missingRunId }],
  ])("returns 401 for unauthenticated %s requests", async (action, body) => {
    const response = await post(`/api/admin/agent-conversations/${action}`, body);
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: "UNAUTHORIZED" } });
  });

  it.each([
    ["list", {}],
    ["detail", { runId: missingRunId }],
  ])("returns 403 for non-admin %s requests", async (action, body) => {
    sessionState.current = { id: "member-1", email: "member@example.com", name: "Member" };
    const response = await post(`/api/admin/agent-conversations/${action}`, body);
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: "FORBIDDEN" } });
  });
});

describe("POST /api/admin/agent-conversations/list", () => {
  it("lists Runs across users with linked previews and page-only aggregates", async () => {
    setAdmin();
    const first = await seedConversationOwner({
      id: "owner-ada",
      name: "Ada",
      email: "ada@example.com",
      projectName: "Launch concepts",
    });
    const second = await seedConversationOwner({
      id: "owner-grace",
      name: "Grace",
      email: "grace@example.com",
      projectName: "Archived directions",
    });
    const startedAt = new Date("2026-07-21T01:00:00.000Z");
    const userMessage = await seedAgentMessage({
      projectId: first.project.id,
      userId: first.owner.id,
      role: "user",
      content: [{ type: "text", content: "Create a launch concept" }],
      createdAt: startedAt,
    });
    const assistantMessage = await seedAgentMessage({
      projectId: first.project.id,
      userId: first.owner.id,
      role: "assistant",
      content: [{ type: "text", content: "Here is a direction." }],
    });
    const firstRun = await seedAgentRun({
      projectId: first.project.id,
      userId: first.owner.id,
      userMessageId: userMessage.id,
      assistantMessageId: assistantMessage.id,
      selectedSkillId: "skill-brand",
      model: "claude-sonnet-4-5",
      createdAt: startedAt,
      updatedAt: new Date("2026-07-21T01:00:02.000Z"),
    });
    await seedAgentStep({
      runId: firstRun.id,
      turnIndex: 0,
      usage: {
        input_tokens: 10,
        output_tokens: 20,
        cache_creation_input_tokens: 3,
        cache_read_input_tokens: 4,
      },
    });
    await seedAgentStep({
      runId: firstRun.id,
      turnIndex: 1,
      usage: {
        inputTokens: 5,
        outputTokens: 6,
        cacheCreationInputTokens: 7,
        cacheReadInputTokens: 8,
      },
    });
    for (const [index, toolName] of [
      "generate_image",
      "generate_image",
      "search_assets",
    ].entries()) {
      await seedAgentEvent({
        runId: firstRun.id,
        projectId: first.project.id,
        userId: first.owner.id,
        type: "tool_call",
        payload: { toolCallId: `call-${index}`, toolName },
        createdAt: new Date(startedAt.getTime() + index + 1),
      });
    }
    await seedAgentEvent({
      runId: firstRun.id,
      projectId: first.project.id,
      userId: first.owner.id,
      type: "error",
      payload: { message: "data:text/plain;base64,list-error-secret" },
    });

    const legacyUserMessage = await seedAgentMessage({
      projectId: second.project.id,
      userId: second.owner.id,
      role: "user",
      content: [{ type: "text", content: "Restore the old direction" }],
    });
    const legacyRun = await seedAgentRun({
      projectId: second.project.id,
      userId: second.owner.id,
      status: "failed",
      userMessageId: legacyUserMessage.id,
      assistantMessageId: null,
      model: null,
      createdAt: new Date("2026-07-20T01:00:00.000Z"),
      updatedAt: new Date("2026-07-20T01:00:01.000Z"),
    });
    await seedAgentEvent({
      runId: legacyRun.id,
      projectId: second.project.id,
      userId: second.owner.id,
      type: "text_segment",
      payload: {
        role: "assistant",
        text: "https://cdn.example.com/legacy.png?size=small&token=list-url-secret",
      },
    });
    const deletedAt = new Date("2026-07-21T02:00:00.000Z");
    await softDeleteProject(second.project.id, deletedAt);

    const info = vi.spyOn(appLogger, "info");
    const data = adminAgentConversationListResponseSchema.parse(await list());

    expect(data.runs.map((run) => run.user.id)).toEqual([first.owner.id, second.owner.id]);
    expect(data.runs[0]).toMatchObject({
      id: firstRun.id,
      userMessagePreview: "Create a launch concept",
      assistantMessagePreview: "Here is a direction.",
      turnCount: 2,
      toolNames: ["generate_image", "search_assets"],
      tokenUsage: {
        inputTokens: 15,
        outputTokens: 26,
        cacheCreationInputTokens: 10,
        cacheReadInputTokens: 12,
      },
      hasError: true,
      errorMessage: "[REDACTED_DATA_URL]",
    });
    expect(data.runs[1]).toMatchObject({
      id: legacyRun.id,
      assistantMessagePreview: expect.stringContaining("size=small"),
      hasError: true,
      errorMessage: null,
      project: { deletedAt: deletedAt.toISOString() },
    });
    expect(JSON.stringify(data)).not.toMatch(/list-error-secret|list-url-secret/);
    expect(info).not.toHaveBeenCalled();
  });

  it("uses newest-first stable pagination when timestamps tie", async () => {
    setAdmin();
    const { owner, project } = await seedConversationOwner({
      name: "Pager",
      email: "pager@example.com",
      projectName: "Pagination",
    });
    const createdAt = new Date("2026-07-21T03:00:00.000Z");
    const ids = [
      "00000000-0000-4000-8000-000000000001",
      "00000000-0000-4000-8000-000000000002",
      "00000000-0000-4000-8000-000000000003",
    ];
    for (const id of ids) {
      await seedAgentRun({
        id,
        projectId: project.id,
        userId: owner.id,
        createdAt,
        updatedAt: createdAt,
      });
    }

    const firstPage = await list({ page: 1, limit: 2 });
    const secondPage = await list({ page: 2, limit: 2 });

    expect(firstPage.runs.map((run) => run.id)).toEqual([ids[2], ids[1]]);
    expect(secondPage.runs.map((run) => run.id)).toEqual([ids[0]]);
    expect(firstPage.pagination).toEqual({ page: 1, limit: 2, total: 3 });
  });

  it("filters by Run ID, user, project, status, model, and inclusive dates", async () => {
    setAdmin();
    const target = await seedConversationOwner({
      name: "Filter Alpha",
      email: "filter@example.com",
      projectName: "Orchid Board",
    });
    const other = await seedConversationOwner({
      name: "Other User",
      email: "other@example.com",
      projectName: "Other Project",
    });
    const targetId = "00000000-0000-4000-8000-000000000042";
    const boundary = new Date("2026-07-21T04:00:00.000Z");
    await seedAgentRun({
      id: targetId,
      projectId: target.project.id,
      userId: target.owner.id,
      status: "running",
      model: "Claude-Sonnet-4-5",
      createdAt: boundary,
      updatedAt: boundary,
    });
    await seedAgentRun({
      projectId: other.project.id,
      userId: other.owner.id,
      status: "failed",
      model: "gpt-5",
      createdAt: new Date("2026-07-20T04:00:00.000Z"),
    });

    for (const search of [targetId.slice(-8), "FILTER ALPHA", "FILTER@EXAMPLE.COM", "orchid"]) {
      expect((await list({ search })).runs.map((run) => run.id)).toEqual([targetId]);
    }
    expect((await list({ status: "running" })).runs.map((run) => run.id)).toEqual([targetId]);
    expect((await list({ model: "SONNET-4" })).runs.map((run) => run.id)).toEqual([targetId]);
    expect(
      (await list({ from: boundary.toISOString(), to: boundary.toISOString() })).runs.map(
        (run) => run.id,
      ),
    ).toEqual([targetId]);
  });
});

describe("POST /api/admin/agent-conversations/detail", () => {
  it("returns exact linked messages and ordered sanitized raw trace with an IDs-only audit", async () => {
    setAdmin("actor-admin");
    const { owner, project } = await seedConversationOwner({
      id: "detail-owner",
      name: "Detail User",
      email: "detail@example.com",
      projectName: "Trace project",
    });
    await seedAgentMessage({
      projectId: project.id,
      userId: owner.id,
      role: "assistant",
      content: [{ type: "text", content: "Distracting nearby message" }],
    });
    const userMessage = await seedAgentMessage({
      projectId: project.id,
      userId: owner.id,
      role: "user",
      content: [
        { type: "text", content: "Exact linked prompt" },
        {
          type: "references",
          items: [
            {
              id: "signed",
              source: "attached",
              url: "https://cdn.example.com/a.png?size=large&X-Amz-Signature=url-secret",
            },
            { id: "inline", source: "attached", url: "data:image/png;base64,very-secret" },
          ],
        },
      ],
    });
    const assistantMessage = await seedAgentMessage({
      projectId: project.id,
      userId: owner.id,
      role: "assistant",
      content: [{ type: "text", content: "Exact linked answer" }],
    });
    const run = await seedAgentRun({
      projectId: project.id,
      userId: owner.id,
      userMessageId: userMessage.id,
      assistantMessageId: assistantMessage.id,
      model: "claude-sonnet-4-5",
      createdAt: new Date("2026-07-21T05:00:00.000Z"),
      updatedAt: new Date("2026-07-21T05:00:03.000Z"),
    });
    const eventTime = new Date("2026-07-21T05:00:01.000Z");
    await seedAgentEvent({
      id: "00000000-0000-4000-8000-000000000702",
      runId: run.id,
      projectId: project.id,
      userId: owner.id,
      type: "tool_status",
      payload: { toolName: "generate_image", status: "success" },
      createdAt: eventTime,
    });
    await seedAgentEvent({
      id: "00000000-0000-4000-8000-000000000701",
      runId: run.id,
      projectId: project.id,
      userId: owner.id,
      type: "tool_call",
      payload: {
        toolCallId: "call-1",
        toolName: "generate_image",
        input: {
          "x-api-key": "lower-header-secret",
          "X-API-Key": "upper-header-secret",
          note: "http:// bad data:image/png;base64,malformed-data-secret",
          apiKey: "event-api-secret",
          authToken: "auth-token-secret",
          apiSecret: "api-secret-value",
          secretKey: "secret-key-value",
          signedUrl: "https://blob.example.com/item?sv=1&sig=azure-sig-secret",
          nested: { authorization: "Bearer event-secret", input_tokens: 9 },
        },
      },
      createdAt: eventTime,
    });
    await seedAgentStep({
      id: "00000000-0000-4000-8000-000000000802",
      runId: run.id,
      turnIndex: 1,
      responseContent: { providerField: "keep-turn-1" },
      usage: { input_tokens: 3, output_tokens: 4 },
      createdAt: new Date("2026-07-21T05:00:03.000Z"),
    });
    await seedAgentStep({
      id: "00000000-0000-4000-8000-000000000801",
      runId: run.id,
      turnIndex: 0,
      responseContent: {
        providerField: "keep-me",
        normalUrl: "https://example.com",
        secret: "step-secret",
        nested: { accessToken: "access-secret" },
      },
      usage: { input_tokens: 11, output_tokens: 7, sessionToken: "session-secret" },
      createdAt: new Date("2026-07-21T05:00:02.000Z"),
    });

    const info = vi.spyOn(appLogger, "info");
    const response = await post("/api/admin/agent-conversations/detail", { runId: run.id });
    expect(response.status).toBe(200);
    const raw = await readData<AdminAgentConversationDetail>(response);
    const detail = adminAgentConversationDetailSchema.parse(raw);

    expect(detail.userMessage?.id).toBe(userMessage.id);
    expect(detail.assistantMessage?.id).toBe(assistantMessage.id);
    expect(detail.events.map((event) => event.id)).toEqual([
      "00000000-0000-4000-8000-000000000701",
      "00000000-0000-4000-8000-000000000702",
    ]);
    expect(detail.steps.map((step) => step.turnIndex)).toEqual([0, 1]);
    expect(detail.steps[0]?.responseContent).toMatchObject({
      providerField: "keep-me",
      normalUrl: "https://example.com",
    });
    expect(detail.steps[0]?.usage).toMatchObject({ input_tokens: 11, output_tokens: 7 });
    const serialized = JSON.stringify(raw);
    expect(serialized).not.toMatch(
      /lower-header-secret|upper-header-secret|malformed-data-secret|event-api-secret|auth-token-secret|api-secret-value|secret-key-value|azure-sig-secret|Bearer event-secret|step-secret|access-secret|session-secret|very-secret|url-secret/,
    );
    expect(serialized.match(/"x-api-key":"\[REDACTED\]"/gi)).toHaveLength(2);
    expect(serialized).toContain("input_tokens");
    expect(serialized).toContain("output_tokens");
    expect(serialized).toContain("http:// bad [REDACTED_DATA_URL]");
    const signedUrl = raw.userMessage?.content[1];
    expect(signedUrl?.type).toBe("references");
    if (signedUrl?.type !== "references") throw new Error("Expected reference content");
    expect(signedUrl.items[0]?.url).toContain("size=large");
    expect(info).toHaveBeenCalledOnce();
    expect(info).toHaveBeenCalledWith(
      { actorUserId: "actor-admin", runId: run.id, targetUserId: owner.id },
      "admin Agent conversation detail read",
    );
    expect(JSON.stringify(info.mock.calls)).not.toMatch(/prompt|content|email|token/i);
  });

  it("keeps historical assistant links null while exposing event fallback for the preview", async () => {
    setAdmin();
    const { owner, project } = await seedConversationOwner({
      name: "Historical",
      email: "historical@example.com",
      projectName: "Legacy trace",
    });
    const run = await seedAgentRun({
      projectId: project.id,
      userId: owner.id,
      assistantMessageId: null,
    });
    await seedAgentEvent({
      runId: run.id,
      projectId: project.id,
      userId: owner.id,
      type: "text_segment",
      payload: { role: "assistant", text: "Legacy answer" },
    });

    expect((await list({ search: run.id })).runs[0]?.assistantMessagePreview).toBe("Legacy answer");
    const response = await post("/api/admin/agent-conversations/detail", { runId: run.id });
    const detail = await readData<AdminAgentConversationDetail>(response);
    expect(detail.assistantMessage).toBeNull();
    expect(detail.events).toHaveLength(1);
  });

  it("returns 404 without an audit record when the Run does not exist", async () => {
    setAdmin();
    const info = vi.spyOn(appLogger, "info");
    const response = await post("/api/admin/agent-conversations/detail", { runId: missingRunId });

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
    expect(info).not.toHaveBeenCalled();
  });

  it("returns 400 without an audit record for an invalid Run ID", async () => {
    setAdmin();
    const info = vi.spyOn(appLogger, "info");
    const response = await post("/api/admin/agent-conversations/detail", { runId: "invalid" });

    expect(response.status).toBe(400);
    expect(info).not.toHaveBeenCalled();
  });
});
