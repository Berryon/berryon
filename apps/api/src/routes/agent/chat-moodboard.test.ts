import "./output-review.test-support";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { agentEvents, agentMessages, agentRuns } from "../../db/schema";
import { grantGenerationClearance } from "../../lib/generation-clearance-service";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { seedTestMoodboard } from "../../test/moodboard-fixtures";
import { createTestProject, createTestUser } from "../../test/setup";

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
  tools: Array<{ id: string; name: string; input: Record<string, unknown> }> = [],
) {
  return {
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "content_block_delta" as const,
        index: 0,
        delta: {
          type: "text_delta" as const,
          text: "<message>Generating with the selected moodboard.</message>",
        },
      };
      for (const [index, tool] of tools.entries()) {
        yield {
          type: "content_block_start" as const,
          index: index + 1,
          content_block: { type: "tool_use" as const, id: tool.id, name: tool.name },
        };
        yield {
          type: "content_block_delta" as const,
          index: index + 1,
          delta: { type: "input_json_delta" as const, partial_json: JSON.stringify(tool.input) },
        };
        yield {
          type: "content_block_stop" as const,
          index: index + 1,
        };
      }
      yield {
        type: "message_delta" as const,
        delta: { stop_reason: "end_turn" },
      };
    },
  };
}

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

const validRequestBody = {
  agentEngine: "legacy" as const,
  projectId: "",
  message: "Generate with my current moodboard",
  canvasContext: {
    shapes: [{ id: "shape:1", type: "image", x: 100, y: 200, w: 300, h: 400 }],
    selectedShapeIds: [],
    viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
  },
};

describe("Agent Chat moodboard context", () => {
  let testUser: { id: string };
  let testProject: { id: string };

  beforeEach(async () => {
    // These legacy-engine tests model a self-host deployment configured with only an Anthropic key.
    vi.stubEnv("SELF_HOST_MODE", "true");
    testUser = await createTestUser({ id: "test-user-id", balanceMicroUsd: 10_000_000 });
    await grantGenerationClearance({ userId: "test-user-id", sessionId: "test-session-id" });
    testProject = await createTestProject(testUser.id);
    validRequestBody.projectId = testProject.id;
    mockMessagesStream.mockReset();
    mockSubmitGenerationTask.mockReset();
    mockSubmitGenerationTask.mockResolvedValue({
      id: "task-moodboard-context",
      status: "queued",
    });
  });

  it("loads selected moodboard and compiles it into agent image generation", async () => {
    const moodboard = await seedTestMoodboard(testUser.id, {
      url: "https://img.berryon.ai/agent-mood-reference.png",
    });
    mockMessagesStream.mockImplementationOnce(() =>
      createMockStreamWithTools([
        {
          id: "toolu_01",
          name: "generate_image",
          input: {
            prompt: "A perfume bottle",
            aspectRatio: "1:1",
          },
        },
      ]),
    );

    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...validRequestBody, moodboardId: moodboard.id }),
    });

    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("generation_task_submitted");

    expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
    const submitted = mockSubmitGenerationTask.mock.calls[0][0];
    expect(submitted.request.prompt).toContain("Selected moodboard: Editorial Glass");
    expect(submitted.request.prompt).toContain(
      "Use the selected moodboard reference image(s) as the primary visual style reference.",
    );
    expect(submitted.request.prompt).toContain(
      "Moodboard visual direction: Soft daylight, reflective glass, restrained palette.",
    );
    expect(submitted.request.referenceImages).toEqual([
      "https://img.berryon.ai/agent-mood-reference.png",
    ]);
    expect(submitted.metadata).toMatchObject({
      moodboard: {
        id: moodboard.id,
        name: "Editorial Glass",
        styleSummary: "Soft daylight, reflective glass, restrained palette.",
        sourceReferenceImages: ["https://img.berryon.ai/agent-mood-reference.png"],
        appliedReferenceImages: ["https://img.berryon.ai/agent-mood-reference.png"],
        truncated: false,
      },
    });

    const firstLlmCall = mockMessagesStream.mock.calls[0][0];
    const dynamicContext = firstLlmCall.messages.at(-1).content[0].text;
    expect(dynamicContext).toContain("Moodboard Context");
    expect(dynamicContext).toContain("Editorial Glass");
    expect(dynamicContext).toContain("Reference image count: 1");
  });

  it("rejects moodboards that do not belong to the current user", async () => {
    const otherUser = await createTestUser({ id: "other-moodboard-user" });
    const moodboard = await seedTestMoodboard(otherUser.id);

    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...validRequestBody, moodboardId: moodboard.id }),
    });

    expect(res.status).toBe(404);
    expect(mockMessagesStream).not.toHaveBeenCalled();

    const database = getDb();
    const [messages, runs, events] = await Promise.all([
      database
        .select()
        .from(agentMessages)
        .where(
          and(
            eq(agentMessages.projectId, validRequestBody.projectId),
            eq(agentMessages.userId, testUser.id),
          ),
        ),
      database
        .select()
        .from(agentRuns)
        .where(
          and(
            eq(agentRuns.projectId, validRequestBody.projectId),
            eq(agentRuns.userId, testUser.id),
          ),
        ),
      database
        .select()
        .from(agentEvents)
        .where(
          and(
            eq(agentEvents.projectId, validRequestBody.projectId),
            eq(agentEvents.userId, testUser.id),
          ),
        ),
    ]);
    expect(messages).toHaveLength(0);
    expect(runs).toHaveLength(0);
    expect(events).toHaveLength(0);
  });

  it("authorizes moodboards before returning a Skill Router choice", async () => {
    const otherUser = await createTestUser({ id: "other-skill-moodboard-user" });
    const moodboard = await seedTestMoodboard(otherUser.id);

    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...validRequestBody,
        message: "继续",
        selectedSkillId: "missing_skill",
        moodboardId: moodboard.id,
      }),
    });
    await res.text();

    const database = getDb();
    const [messages, runs, events] = await Promise.all([
      database
        .select()
        .from(agentMessages)
        .where(
          and(
            eq(agentMessages.projectId, validRequestBody.projectId),
            eq(agentMessages.userId, testUser.id),
          ),
        ),
      database
        .select()
        .from(agentRuns)
        .where(
          and(
            eq(agentRuns.projectId, validRequestBody.projectId),
            eq(agentRuns.userId, testUser.id),
          ),
        ),
      database
        .select()
        .from(agentEvents)
        .where(
          and(
            eq(agentEvents.projectId, validRequestBody.projectId),
            eq(agentEvents.userId, testUser.id),
          ),
        ),
    ]);

    expect(mockMessagesStream).not.toHaveBeenCalled();
    expect({
      status: res.status,
      messageCount: messages.length,
      runCount: runs.length,
      eventCount: events.length,
    }).toEqual({ status: 404, messageCount: 0, runCount: 0, eventCount: 0 });
  });
});
