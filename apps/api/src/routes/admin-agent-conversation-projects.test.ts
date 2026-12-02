import type {
  AdminAgentConversationDetail,
  AdminAgentConversationListInput,
  AdminAgentConversationListResponse,
} from "@repo/shared";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import { generationTasks } from "../db/schema";
import adminRoute from "./admin";
import {
  seedAgentEvent,
  seedAgentMessage,
  seedAgentRun,
  seedAgentStep,
  seedConversationOwner,
} from "./admin-agent-conversations.test-helpers";

const sessionState = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string },
}));
const mockReadR2Object = vi.hoisted(() => vi.fn());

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

vi.mock("../lib/r2", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/r2")>();
  return {
    ...actual,
    uploadAgentLogJson: vi.fn(),
    readR2Object: mockReadR2Object,
  };
});

const app = new Hono().route("/api/admin", adminRoute);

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

describe("POST /api/admin/agent-conversations/list — tool usage filter", () => {
  it("filters Runs by tool usage", async () => {
    setAdmin();
    const { owner, project } = await seedConversationOwner({
      name: "Tool Filter",
      email: "tools@example.com",
      projectName: "Tool board",
    });
    const imageRun = await seedAgentRun({ projectId: project.id, userId: owner.id });
    const videoRun = await seedAgentRun({ projectId: project.id, userId: owner.id });
    const silentRun = await seedAgentRun({ projectId: project.id, userId: owner.id });
    for (const run of [imageRun, videoRun, silentRun]) {
      await seedAgentEvent({
        runId: run.id,
        projectId: project.id,
        userId: owner.id,
        type: "text_segment",
        payload: { role: "assistant", text: "reply" },
      });
    }
    await seedAgentEvent({
      runId: imageRun.id,
      projectId: project.id,
      userId: owner.id,
      type: "tool_call",
      payload: { toolCallId: "call-image", toolName: "generate_image" },
    });
    await seedAgentEvent({
      runId: videoRun.id,
      projectId: project.id,
      userId: owner.id,
      type: "tool_call",
      payload: { toolCallId: "call-video", toolName: "generate_video" },
    });

    expect((await list({ toolFilter: "no_tools" })).runs.map((run) => run.id)).toEqual([
      silentRun.id,
    ]);
    expect((await list({ toolFilter: "generate_image" })).runs.map((run) => run.id)).toEqual([
      imageRun.id,
    ]);
    expect((await list({ toolFilter: "generate_video" })).runs.map((run) => run.id)).toEqual([
      videoRun.id,
    ]);
  });
});

describe("POST /api/admin/agent-conversations/detail — request snapshot", () => {
  it("includes the sanitized request snapshot for replay", async () => {
    setAdmin();
    const { owner, project } = await seedConversationOwner({
      id: "snapshot-owner",
      name: "Snapshot User",
      email: "snapshot@example.com",
      projectName: "Snapshot project",
    });
    const run = await seedAgentRun({
      projectId: project.id,
      userId: owner.id,
      requestSnapshot: {
        system: [{ text: "You are Berryon AI.", cacheHint: "ephemeral" }],
        initialMessages: [{ role: "user", content: "出图" }],
        tools: [{ name: "generate_image", description: "AI image generation" }],
        maxOutputTokens: 8192,
        disableParallelToolCalls: true,
      },
    });
    await seedAgentEvent({
      runId: run.id,
      projectId: project.id,
      userId: owner.id,
      type: "text_segment",
      payload: { role: "assistant", text: "好，直接出。" },
    });

    const response = await post("/api/admin/agent-conversations/detail", { runId: run.id });
    const detail = await readData<AdminAgentConversationDetail>(response);
    expect(detail.requestSnapshot).toMatchObject({
      tools: [{ name: "generate_image" }],
      maxOutputTokens: 8192,
      disableParallelToolCalls: true,
    });
    expect(JSON.stringify(detail.requestSnapshot)).toContain("You are Berryon AI");
  });

  it("resolves an R2-backed snapshot reference back into the full payload", async () => {
    setAdmin();
    const { owner, project } = await seedConversationOwner({
      id: "snapshot-r2-owner",
      name: "Snapshot R2 User",
      email: "snapshot-r2@example.com",
      projectName: "Snapshot R2 project",
    });
    const run = await seedAgentRun({
      projectId: project.id,
      userId: owner.id,
      requestSnapshot: { r2Key: "agent-logs/dev/run-1.json", size: 456 },
    });
    mockReadR2Object.mockResolvedValueOnce(
      JSON.stringify({
        system: [{ text: "You are Berryon AI." }],
        tools: [{ name: "generate_image" }],
        maxOutputTokens: 8192,
      }),
    );

    const response = await post("/api/admin/agent-conversations/detail", { runId: run.id });
    const detail = await readData<AdminAgentConversationDetail>(response);

    expect(mockReadR2Object).toHaveBeenCalledWith("agent-logs/dev/run-1.json");
    expect(detail.requestSnapshot).toMatchObject({
      tools: [{ name: "generate_image" }],
      maxOutputTokens: 8192,
    });
    expect(JSON.stringify(detail.requestSnapshot)).toContain("You are Berryon AI");
  });
});

describe("POST /api/admin/agent-conversations/projects", () => {
  it("groups conversation turns by project with latest-request and attention summaries", async () => {
    setAdmin();
    const first = await seedConversationOwner({
      name: "Project Ada",
      email: "project-ada@example.com",
      projectName: "Alpha board",
    });
    const second = await seedConversationOwner({
      name: "Project Grace",
      email: "project-grace@example.com",
      projectName: "Beta board",
    });
    const firstStarted = new Date("2026-07-21T05:00:00.000Z");
    const userMessage = await seedAgentMessage({
      projectId: first.project.id,
      userId: first.owner.id,
      role: "user",
      content: [{ type: "text", content: "Create a launch concept" }],
      createdAt: firstStarted,
    });
    const assistantMessage = await seedAgentMessage({
      projectId: first.project.id,
      userId: first.owner.id,
      role: "assistant",
      content: [{ type: "text", content: "Done." }],
      createdAt: new Date(firstStarted.getTime() + 1000),
    });
    const failedRun = await seedAgentRun({
      projectId: first.project.id,
      userId: first.owner.id,
      status: "failed",
      model: "MiniMax-M3",
      userMessageId: userMessage.id,
      assistantMessageId: assistantMessage.id,
      createdAt: firstStarted,
      updatedAt: new Date(firstStarted.getTime() + 2000),
    });
    await seedAgentStep({
      runId: failedRun.id,
      turnIndex: 0,
      responseContent: { anomalies: ["GENERATION_REQUESTED_WITHOUT_TOOL"] },
    });
    await seedAgentRun({
      projectId: second.project.id,
      userId: second.owner.id,
      status: "completed",
      model: "claude-sonnet-4-5",
      createdAt: new Date("2026-07-21T06:00:00.000Z"),
    });

    const response = await post("/api/admin/agent-conversations/projects", {
      page: 1,
      limit: 20,
    });
    const data = await readData<{
      projects: Array<{
        projectId: string;
        conversationTurnCount: number;
        latestUserMessagePreview: string | null;
        attentionCount: number;
        latestTurnStatus: string | null;
      }>;
      pagination: { total: number };
    }>(response);

    expect(data.pagination.total).toBe(2);
    expect(data.projects).toHaveLength(2);
    const alpha = data.projects.find((project) => project.projectId === first.project.id);
    const beta = data.projects.find((project) => project.projectId === second.project.id);
    expect(alpha).toMatchObject({
      conversationTurnCount: 1,
      latestUserMessagePreview: "Create a launch concept",
      attentionCount: 1,
      latestTurnStatus: "failed",
    });
    expect(beta).toMatchObject({
      conversationTurnCount: 1,
      latestUserMessagePreview: null,
      attentionCount: 0,
      latestTurnStatus: "completed",
    });
  });

  it("returns the full project conversation with per-message Run links", async () => {
    setAdmin();
    const { owner, project } = await seedConversationOwner({
      name: "Detail Project",
      email: "detail-project@example.com",
      projectName: "Detail board",
    });
    const userMessage = await seedAgentMessage({
      projectId: project.id,
      userId: owner.id,
      role: "user",
      content: [{ type: "text", content: "第一轮：出图" }],
    });
    const assistantMessage = await seedAgentMessage({
      projectId: project.id,
      userId: owner.id,
      role: "assistant",
      content: [{ type: "text", content: "好，直接出。" }],
    });
    const run = await seedAgentRun({
      projectId: project.id,
      userId: owner.id,
      userMessageId: userMessage.id,
      assistantMessageId: assistantMessage.id,
    });
    const secondMessage = await seedAgentMessage({
      projectId: project.id,
      userId: owner.id,
      role: "user",
      content: [{ type: "text", content: "第二轮：继续" }],
    });

    const response = await post("/api/admin/agent-conversations/project-detail", {
      projectId: project.id,
    });
    const detail = await readData<{
      project: { id: string; name: string };
      runs: Array<{ id: string }>;
      messages: Array<{ id: string; role: string; runId: string | null }>;
    }>(response);

    expect(detail.project.id).toBe(project.id);
    expect(detail.runs.map((item) => item.id)).toEqual([run.id]);
    expect(detail.messages).toHaveLength(3);
    expect(detail.messages.find((message) => message.id === userMessage.id)?.runId).toBe(run.id);
    expect(detail.messages.find((message) => message.id === assistantMessage.id)?.runId).toBe(
      run.id,
    );
    expect(detail.messages.find((message) => message.id === secondMessage.id)?.runId).toBeNull();
  });

  it("hydrates generation results into the human-readable project conversation", async () => {
    setAdmin();
    const { owner, project } = await seedConversationOwner({
      name: "Generation Project",
      email: "generation-project@example.com",
      projectName: "Generation board",
    });
    const taskId = randomUUID();
    const mediaId = randomUUID();
    const assistantMessage = await seedAgentMessage({
      projectId: project.id,
      userId: owner.id,
      role: "assistant",
      content: [
        {
          type: "generation_task",
          taskId,
          mediaType: "image",
          status: "queued",
          prompt: "A red circle",
        },
      ],
    });
    await seedAgentRun({
      projectId: project.id,
      userId: owner.id,
      assistantMessageId: assistantMessage.id,
    });
    await getDb()
      .insert(generationTasks)
      .values({
        id: taskId,
        projectId: project.id,
        userId: owner.id,
        type: "image_generate",
        source: "agent",
        status: "succeeded",
        requestPayload: { prompt: "A red circle" },
        provider: "fal",
        providerModel: "test-image-model",
        results: [
          {
            mediaId,
            mediaType: "image",
            url: "https://cdn.example.com/red-circle.png",
            width: 1024,
            height: 1024,
          },
        ],
      });

    const response = await post("/api/admin/agent-conversations/project-detail", {
      projectId: project.id,
    });
    const detail = await readData<{
      messages: Array<{ id: string; content: Array<Record<string, unknown>> }>;
    }>(response);
    expect(
      detail.messages.find((message) => message.id === assistantMessage.id)?.content[0],
    ).toMatchObject({
      type: "generation_task",
      taskId,
      status: "succeeded",
      results: [{ mediaId, width: 1024, height: 1024 }],
    });
  });

  it("returns 404 for an unknown project", async () => {
    setAdmin();
    const response = await post("/api/admin/agent-conversations/project-detail", {
      projectId: "00000000-0000-4000-8000-0000000000aa",
    });
    expect(response.status).toBe(404);
  });

  it("filters project Runs by tool usage and reports anomaly counts", async () => {
    setAdmin();
    const { owner, project } = await seedConversationOwner({
      name: "Project Tool Filter",
      email: "project-tools@example.com",
      projectName: "Project Tool board",
    });
    const silentRun = await seedAgentRun({ projectId: project.id, userId: owner.id });
    const imageRun = await seedAgentRun({ projectId: project.id, userId: owner.id });
    await seedAgentStep({
      runId: silentRun.id,
      turnIndex: 0,
      responseContent: {
        rawText: "好，直接出。",
        toolUseBlocks: [],
        anomalies: ["GENERATION_REQUESTED_WITHOUT_TOOL"],
      },
    });
    await seedAgentEvent({
      runId: imageRun.id,
      projectId: project.id,
      userId: owner.id,
      type: "tool_call",
      payload: { toolCallId: "call-project-image", toolName: "generate_image" },
    });

    const allResponse = await post("/api/admin/agent-conversations/project-detail", {
      projectId: project.id,
    });
    const allDetail = await readData<{
      runs: Array<{ id: string; anomalyCount: number }>;
    }>(allResponse);
    expect(allDetail.runs.map((run) => run.id).sort()).toEqual([silentRun.id, imageRun.id].sort());
    expect(allDetail.runs.find((run) => run.id === silentRun.id)?.anomalyCount).toBe(1);

    const silentResponse = await post("/api/admin/agent-conversations/project-detail", {
      projectId: project.id,
      toolFilter: "no_tools",
    });
    const silentDetail = await readData<{
      runs: Array<{ id: string }>;
    }>(silentResponse);
    expect(silentDetail.runs.map((run) => run.id)).toEqual([silentRun.id]);

    const imageResponse = await post("/api/admin/agent-conversations/project-detail", {
      projectId: project.id,
      toolFilter: "generate_image",
    });
    const imageDetail = await readData<{
      runs: Array<{ id: string }>;
    }>(imageResponse);
    expect(imageDetail.runs.map((run) => run.id)).toEqual([imageRun.id]);
  });
});

import { randomUUID } from "node:crypto";
