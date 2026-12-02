import {
  ADMIN_AGENT_CONVERSATION_LIST_PREVIEW_MAX_LENGTH,
  type AdminAgentConversationDetail,
  type AdminAgentConversationListResponse,
} from "@repo/shared";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import adminRoute from "./admin";
import {
  seedAgentEvent,
  seedAgentMessage,
  seedAgentRun,
  seedConversationOwner,
} from "./admin-agent-conversations.test-helpers";

const sessionState = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string },
}));

vi.mock("../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () => {
    const current = sessionState.current;
    if (!current) return null;
    return {
      user: { ...current, emailVerified: true },
      session: { id: `session-${current.id}` },
    };
  }),
  isMockSessionEnabled: vi.fn(() => false),
}));

const app = new Hono().route("/api/admin", adminRoute);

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

beforeEach(() => {
  sessionState.current = { id: "preview-admin", email: "admin@example.com", name: "Admin" };
  process.env.ADMIN_EMAILS = "admin@example.com";
});

afterEach(() => {
  // biome-ignore lint/performance/noDelete: process.env keys must be removed, not stringified.
  delete process.env.ADMIN_EMAILS;
  vi.restoreAllMocks();
});

describe("Admin Agent conversation list preview limits", () => {
  it("bounds long list previews while preserving complete detail and short or null summaries", async () => {
    const { owner, project } = await seedConversationOwner({
      id: "preview-owner",
      name: "Preview Owner",
      email: "preview@example.com",
      projectName: "Preview project",
    });
    const longPromptTail = "prompt-tail-that-must-not-appear";
    const longErrorTail = "error-tail-that-must-not-appear";
    const longPrompt = `prompt-head-${"p".repeat(10_500)}-${longPromptTail}`;
    const sensitiveErrorPrefix = `https://errors.example/?${Array.from(
      { length: 80 },
      (_, index) => `token=x&safe=${index}`,
    ).join("&")}`;
    const longError = `${sensitiveErrorPrefix}-${"e".repeat(10_500)}-${longErrorTail}`;
    const sanitizedLongError = longError.replaceAll("token=x", "token=[REDACTED]");
    const longMessage = await seedAgentMessage({
      projectId: project.id,
      userId: owner.id,
      role: "user",
      content: [
        { type: "text", content: longPrompt.slice(0, 6_000) },
        { type: "text", content: longPrompt.slice(6_000) },
      ],
    });
    const longRun = await seedAgentRun({
      projectId: project.id,
      userId: owner.id,
      status: "failed",
      userMessageId: longMessage.id,
    });
    await seedAgentEvent({
      runId: longRun.id,
      projectId: project.id,
      userId: owner.id,
      type: "error",
      payload: { message: longError },
    });

    const shortMessage = await seedAgentMessage({
      projectId: project.id,
      userId: owner.id,
      role: "user",
      content: [{ type: "text", content: "Short prompt" }],
    });
    const shortRun = await seedAgentRun({
      projectId: project.id,
      userId: owner.id,
      status: "failed",
      userMessageId: shortMessage.id,
    });
    await seedAgentEvent({
      runId: shortRun.id,
      projectId: project.id,
      userId: owner.id,
      type: "error",
      payload: { message: "Short error" },
    });
    const nullRun = await seedAgentRun({
      projectId: project.id,
      userId: owner.id,
      userMessageId: null,
    });

    const listResponse = await post("/api/admin/agent-conversations/list", {});
    expect(listResponse.status).toBe(200);
    const list = await readData<AdminAgentConversationListResponse>(listResponse);
    const summaries = new Map(list.runs.map((run) => [run.id, run]));
    const longSummary = summaries.get(longRun.id);

    expect(longSummary?.userMessagePreview).toHaveLength(
      ADMIN_AGENT_CONVERSATION_LIST_PREVIEW_MAX_LENGTH,
    );
    expect(longSummary?.userMessagePreview).toMatch(/[^…]…$/);
    expect(longSummary?.userMessagePreview).not.toContain(longPromptTail);
    expect(longSummary?.errorMessage).toHaveLength(
      ADMIN_AGENT_CONVERSATION_LIST_PREVIEW_MAX_LENGTH,
    );
    expect(longSummary?.errorMessage).toMatch(/[^…]…$/);
    expect(longSummary?.errorMessage).not.toContain(longErrorTail);
    expect(summaries.get(shortRun.id)).toMatchObject({
      userMessagePreview: "Short prompt",
      errorMessage: "Short error",
    });
    expect(summaries.get(nullRun.id)).toMatchObject({
      userMessagePreview: null,
      errorMessage: null,
    });

    const detailResponse = await post("/api/admin/agent-conversations/detail", {
      runId: longRun.id,
    });
    expect(detailResponse.status).toBe(200);
    const detail = await readData<AdminAgentConversationDetail>(detailResponse);
    expect(detail.userMessage?.content).toEqual([
      { type: "text", content: longPrompt.slice(0, 6_000) },
      { type: "text", content: longPrompt.slice(6_000) },
    ]);
    const errorEvent = detail.events.find((event) => event.type === "error");
    expect(errorEvent?.payload.message).toBe(sanitizedLongError);
  });
});
