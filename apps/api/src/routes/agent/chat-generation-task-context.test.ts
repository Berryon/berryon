import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import {
  agentMessages,
  agentRunInputs,
  agentRuns,
  agentSteps,
  generationTasks,
} from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { createMockXMLStream, validRequestBody } from "./chat.test-helpers";
import { loadConversationImageRevisions } from "./conversation-image-revisions";
import {
  loadDecompositionSource,
  loadRecentGenerationTaskContext,
  loadRecentGenerationTaskSummaries,
} from "./generation-task-context";

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: {
      id: "task-context-user",
      name: "Task Context User",
      email: "task-context@example.com",
    },
    session: { id: "task-context-session" },
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

const mockMessagesStream = vi.fn();

vi.mock("@anthropic-ai/sdk", () => ({
  default: vi.fn().mockImplementation(function MockAnthropic() {
    return {
      messages: { create: (...args: unknown[]) => mockMessagesStream(...args) },
    };
  }),
}));

import chatRoute from "./chat";

const CURRENT_TASK_ID = "11111111-1111-4111-8111-111111111111";
const FOREIGN_TASK_ID = "22222222-2222-4222-8222-222222222222";
const DELETED_TASK_ID = "33333333-3333-4333-8333-333333333333";
const FAILED_TASK_ID = "55555555-5555-4555-8555-555555555555";
const UNKNOWN_TASK_ID = "66666666-6666-4666-8666-666666666666";

function createTestApp() {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware({ aiService, r2Service }));
  app.route("/chat", chatRoute);
  return app;
}

describe("Agent Chat generation task context", () => {
  beforeEach(async () => {
    await createTestUser({ id: "task-context-user" });
    process.env.ANTHROPIC_API_KEY = "test-api-key";
    mockMessagesStream.mockReset();
    mockMessagesStream.mockImplementation(() =>
      createMockXMLStream("<message>继续处理。</message>"),
    );
  });

  it("attributes each image to the user turn applied before its own tool call", async () => {
    const database = getDb();
    const userId = "task-context-user";
    const { id: projectId } = await createTestProject(userId);
    const canvasContext = {
      shapes: [],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 1, h: 1 },
    };
    const [original, steer] = await database
      .insert(agentMessages)
      .values(
        ["Draw the poster", "Now draw a banner"].map((message, i) => ({
          userId,
          projectId,
          role: "user",
          content: [{ type: "text" as const, content: message }],
          createdAt: new Date(1000 * (i + 1)),
        })),
      )
      .returning({ id: agentMessages.id });
    const [run] = await database
      .insert(agentRuns)
      .values({ userId, projectId, userMessageId: original.id, status: "completed" })
      .returning({ id: agentRuns.id });
    await database.insert(agentRunInputs).values({
      userId,
      projectId,
      runId: run.id,
      clientSubmissionId: crypto.randomUUID(),
      status: "applied",
      userMessageId: steer.id,
      stepIndex: 1,
      message: "Now draw a banner",
      content: [],
      persistedContent: [],
      referenceImages: [],
      canvasContext,
    });
    for (const [turnIndex, toolUseId] of ["poster-tool", "banner-tool"].entries()) {
      await database.insert(agentSteps).values({
        runId: run.id,
        turnIndex,
        responseContent: { toolUseBlocks: [{ toolUseId, name: "generate_image" }] },
      });
      await database.insert(generationTasks).values({
        userId,
        projectId,
        source: "agent",
        status: "succeeded",
        type: "image_generate",
        provider: "apimart",
        providerModel: "seedream-5-pro",
        requestPayload: {
          operation: "generate",
          payload: { prompt: "Poster" },
          metadata: { agent: { runId: run.id, toolCallId: toolUseId, toolName: "generate_image" } },
        },
        results: [
          {
            mediaType: "image",
            mediaId: crypto.randomUUID(),
            url: `https://cdn.berryon.ai/${toolUseId}.png`,
          },
        ],
      });
    }
    const images = await loadConversationImageRevisions(projectId, userId, canvasContext);
    expect(images.map(({ url, revision }) => [url, revision.round])).toEqual([
      ["https://cdn.berryon.ai/poster-tool.png", 1],
      ["https://cdn.berryon.ai/banner-tool.png", 2],
    ]);
  });

  it("describes a previous split and its named layers on the next turn", async () => {
    const userId = "task-context-user";
    const project = await createTestProject(userId);
    await getDb()
      .insert(generationTasks)
      .values({
        id: CURRENT_TASK_ID,
        projectId: project.id,
        userId,
        type: "image_generate",
        source: "agent",
        status: "succeeded",
        provider: "apimart",
        providerModel: "seedream-5-pro",
        requestPayload: {
          operation: "decompose",
          payload: { imageUrl: "https://cdn.berryon.ai/poster.png" },
        },
        results: [
          {
            mediaId: "44444444-4444-4444-8444-444444444444",
            mediaType: "image",
            url: "https://cdn.berryon.ai/background.png",
            layerMetadata: {
              name: "Background",
              layerIndex: 0,
              layerType: "background",
              bbox: { x: 0, y: 0, w: 1, h: 1 },
            },
          },
        ],
      });
    const context = await loadRecentGenerationTaskContext(project.id, userId);
    expect(await loadDecompositionSource(project.id, userId, CURRENT_TASK_ID)).toEqual({
      url: "https://cdn.berryon.ai/poster.png",
      shapeId: undefined,
    });
    const otherProject = await createTestProject(userId);
    expect(await loadDecompositionSource(otherProject.id, userId, CURRENT_TASK_ID)).toBeUndefined();
    expect(
      await loadDecompositionSource(project.id, "other-user", CURRENT_TASK_ID),
    ).toBeUndefined();
    expect(context.summaries).toMatchObject([{ type: "image_decompose", resultCount: 1 }]);
    expect(context.recentGeneratedImages).toMatchObject([{ label: "Background" }]);
  });

  it("keeps runtime segments out of assistant history and uses current server task state", async () => {
    const project = await createTestProject("task-context-user");
    const otherProject = await createTestProject("task-context-user");
    const database = getDb();

    await database.insert(generationTasks).values([
      {
        id: CURRENT_TASK_ID,
        projectId: project.id,
        userId: "task-context-user",
        type: "image_generate",
        source: "agent",
        status: "succeeded",
        requestPayload: {
          operation: "generate",
          payload: {
            prompt: "CURRENT_DB_PROMPT",
            model: "gpt-image-2",
          },
        },
        provider: "apimart",
        providerModel: "gpt-image-2",
        results: [
          {
            mediaId: "44444444-4444-4444-8444-444444444444",
            mediaType: "image",
            url: "https://cdn.berryon.ai/current.webp",
          },
        ],
      },
      {
        id: FOREIGN_TASK_ID,
        projectId: otherProject.id,
        userId: "task-context-user",
        type: "image_generate",
        source: "agent",
        status: "succeeded",
        requestPayload: { prompt: "FOREIGN_PROJECT_PROMPT", model: "gpt-image-2" },
        provider: "apimart",
        providerModel: "gpt-image-2",
      },
      {
        id: DELETED_TASK_ID,
        projectId: project.id,
        userId: "task-context-user",
        type: "image_generate",
        source: "agent",
        status: "succeeded",
        requestPayload: { prompt: "SOFT_DELETED_PROMPT", model: "gpt-image-2" },
        provider: "apimart",
        providerModel: "gpt-image-2",
        deletedAt: new Date(),
      },
      {
        id: FAILED_TASK_ID,
        projectId: project.id,
        userId: "task-context-user",
        type: "image_generate",
        source: "agent",
        status: "failed",
        requestPayload: {
          operation: "generate",
          metadata: {
            agentArtifact: {
              intent: "packaging front",
              supersedesShapeIds: [],
            },
          },
          payload: {
            prompt: "FAILED_PACKAGING_PROMPT",
            model: "gpt-image-2",
          },
        },
        provider: "apimart",
        providerModel: "gpt-image-2",
        errorCode: "TIMEOUT",
        errorMessage: "INTERNAL_PROVIDER_TASK_ID_MUST_NOT_RETURN",
      },
      {
        id: UNKNOWN_TASK_ID,
        projectId: project.id,
        userId: "task-context-user",
        type: "image_generate",
        source: "agent",
        status: "running",
        executionPhase: "submission_unknown",
        requestPayload: {
          operation: "generate",
          metadata: { agentArtifact: { intent: "packaging front" } },
          payload: { prompt: "UNKNOWN_SUBMISSION_PROMPT", model: "gpt-image-2" },
        },
        provider: "apimart",
        providerModel: "gpt-image-2",
        errorCode: "provider_lookup_unsupported",
      },
    ]);

    await database.insert(agentMessages).values([
      {
        projectId: project.id,
        userId: "task-context-user",
        role: "user",
        content: [{ type: "text", content: "Generate the first image." }],
      },
      {
        projectId: project.id,
        userId: "task-context-user",
        role: "assistant",
        content: [
          { type: "text", content: "I will generate the first image." },
          {
            type: "generation_task",
            taskId: CURRENT_TASK_ID,
            mediaType: "image",
            status: "queued",
            prompt: "STALE_MESSAGE_PROMPT",
          },
          {
            type: "action",
            action: { type: "generate_image", label: "生成图片", status: "success" },
          },
        ],
      },
    ]);

    const [previousRun] = await database
      .insert(agentRuns)
      .values({
        projectId: project.id,
        userId: "task-context-user",
        status: "completed",
      })
      .returning({ id: agentRuns.id });
    await database.insert(agentSteps).values({
      runId: previousRun.id,
      turnIndex: 0,
      stopReason: "tool_use",
      responseContent: {
        rawText: "RAW_STEP_TEXT_MUST_NOT_RETURN",
        messageTexts: ["MESSAGE_STEP_TEXT_MUST_NOT_RETURN"],
        toolUseBlocks: [{ name: "generate_image" }],
      },
    });

    const response = await createTestApp().request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...validRequestBody,
        projectId: project.id,
        canvasContext: {
          ...validRequestBody.canvasContext,
          taskSummaries: [
            {
              id: "client-forged-task",
              type: "image_generate",
              status: "succeeded",
              prompt: "CLIENT_FORGED_PROMPT",
            },
          ],
        },
      }),
    });
    await response.text();

    const call = mockMessagesStream.mock.calls[0]?.[0];
    const assistantHistory = call.messages.find(
      (message: { role: string }) => message.role === "assistant",
    );
    expect(assistantHistory.content).toBe("I will generate the first image.");
    expect(assistantHistory.content).not.toContain(CURRENT_TASK_ID);
    expect(assistantHistory.content).not.toContain("STALE_MESSAGE_PROMPT");

    const dynamicContext = call.messages.at(-1).content[0].text as string;
    expect(dynamicContext).toContain("Recent Generation Tasks (server verified)");
    expect(dynamicContext).toContain(CURRENT_TASK_ID);
    expect(dynamicContext).toContain("status=succeeded");
    expect(dynamicContext).not.toContain("CURRENT_DB_PROMPT");
    expect(dynamicContext).toContain("model=gpt-image-2");
    expect(dynamicContext).toContain("results=1");
    expect(dynamicContext).toContain("Unavailable Generation Outputs (server verified)");
    expect(dynamicContext).toContain("packaging front");
    expect(dynamicContext).toContain("error=TIMEOUT");
    expect(dynamicContext).toContain("phase=submission_unknown");
    expect(dynamicContext).toContain("error=provider_lookup_unsupported");
    expect(dynamicContext).not.toContain("FAILED_PACKAGING_PROMPT");
    expect(dynamicContext).not.toContain("INTERNAL_PROVIDER_TASK_ID_MUST_NOT_RETURN");
    expect(dynamicContext).toContain("tools=generate_image");
    expect(dynamicContext).not.toContain("RAW_STEP_TEXT_MUST_NOT_RETURN");
    expect(dynamicContext).not.toContain("MESSAGE_STEP_TEXT_MUST_NOT_RETURN");
    expect(dynamicContext).not.toContain(FOREIGN_TASK_ID);
    expect(dynamicContext).not.toContain(DELETED_TASK_ID);
    expect(dynamicContext).not.toContain("client-forged-task");
    expect(dynamicContext).not.toContain("CLIENT_FORGED_PROMPT");
  });

  it("loads only the latest ten server tasks in stable order", async () => {
    const project = await createTestProject("task-context-user");
    const database = getDb();
    const tasks = Array.from({ length: 11 }, (_, index) => {
      const position = index + 1;
      return {
        id: `00000000-0000-4000-8000-${String(position).padStart(12, "0")}`,
        projectId: project.id,
        userId: "task-context-user",
        type: "image_generate" as const,
        source: "agent",
        status: "succeeded" as const,
        requestPayload: { prompt: `prompt-${position}`, model: "gpt-image-2" },
        provider: "apimart",
        providerModel: "gpt-image-2",
        updatedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, position)),
      };
    });
    await database.insert(generationTasks).values(tasks);

    const summaries = await loadRecentGenerationTaskSummaries(project.id, "task-context-user");

    expect(summaries).toHaveLength(10);
    expect(summaries.map((task) => task.prompt)).toEqual(
      Array.from({ length: 10 }, (_, index) => `prompt-${11 - index}`),
    );
  });
});
