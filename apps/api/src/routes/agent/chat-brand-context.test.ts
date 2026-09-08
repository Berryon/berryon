import type { AgentMessageSegment, BrandKitContent } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentMessages, brandKits, projects } from "../../db/schema";
import { writeBrandBrief } from "../../lib/brand-brief-store";
import { grantGenerationClearance } from "../../lib/generation-clearance-service";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { testBrandContext } from "./brand-context.fixture";
import messagesRoute from "./messages";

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
  app.route("/messages", messagesRoute);
  return app;
}

function createGenerationStream() {
  return {
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "content_block_delta" as const,
        index: 0,
        delta: {
          type: "text_delta" as const,
          text: "<message>Generating a branded image.</message>",
        },
      };
      yield {
        type: "content_block_start" as const,
        index: 1,
        content_block: { type: "tool_use" as const, id: "toolu_01", name: "generate_image" },
      };
      yield {
        type: "content_block_delta" as const,
        index: 1,
        delta: {
          type: "input_json_delta" as const,
          partial_json: JSON.stringify({
            prompt: "A premium workstation hero image",
            aspectRatio: "16:9",
          }),
        },
      };
      yield { type: "content_block_stop" as const, index: 1 };
      yield { type: "message_delta" as const, delta: { stop_reason: "tool_use" } };
    },
  };
}

function createDoneStream() {
  return {
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "content_block_delta" as const,
        index: 0,
        delta: { type: "text_delta" as const, text: "<message>Done.</message>" },
      };
      yield { type: "message_delta" as const, delta: { stop_reason: "end_turn" } };
    },
  };
}

function makeServerBrandBrief(projectId: string) {
  return {
    version: 1 as const,
    projectId,
    status: "ready" as const,
    identity: {
      name: testBrandContext.brandName,
      positioning: testBrandContext.positioning,
      audience: testBrandContext.audience,
      personality: ["precise"],
    },
    visualDirection: {
      keywords: testBrandContext.keywords,
      styleSummary: testBrandContext.styleSummary,
      primaryColors: testBrandContext.colors,
      secondaryColors: [],
      neutralColors: [],
      typography: testBrandContext.typography,
      graphicLanguage: testBrandContext.graphicLanguage,
      layoutSystem: testBrandContext.layoutSystem,
    },
    voice: testBrandContext.voice,
    references: testBrandContext.references,
    constraints: {
      mustUse: testBrandContext.mustUse,
      avoid: testBrandContext.avoid,
      priorityRules: testBrandContext.priorityRules,
    },
    agentSummary: testBrandContext.agentSummary,
  };
}

describe("agent chat server-side brand context", () => {
  let projectId: string;

  beforeEach(async () => {
    await cleanupDatabase();
    await createTestUser({ id: "test-user-id", credits: 1000 });
    await grantGenerationClearance({ userId: "test-user-id", sessionId: "test-session-id" });
    const project = await createTestProject("test-user-id");
    projectId = project.id;
    mockSubmitGenerationTask.mockReset();
    mockSubmitGenerationTask.mockResolvedValue({ id: "task-brand-context", status: "queued" });
    mockMessagesStream.mockReset();
    mockMessagesStream.mockImplementationOnce(createGenerationStream);
    mockMessagesStream.mockImplementationOnce(createDoneStream);
  });

  it("loads saved brand context without requiring it in the chat request", async () => {
    const savedBrief = await writeBrandBrief(
      projectId,
      "test-user-id",
      makeServerBrandBrief(projectId),
    );

    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentEngine: "legacy",
        projectId,
        message: "Generate a branded hero",
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
        },
      }),
    });

    expect(res.status).toBe(200);
    const streamText = await res.text();
    expect(streamText).toContain("event: brand_context");
    expect(streamText).toContain(`"brandKitId":"${savedBrief.brandKitId}"`);
    expect(streamText).toContain('"brandNameAtGeneration":"Nova Labs"');

    expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
    const submitted = mockSubmitGenerationTask.mock.calls[0][0];
    expect(submitted.request.prompt).toContain(
      "Typography: use Inter for all visible text. Do not substitute another typeface.",
    );
    expect(submitted.request.prompt).toContain("Brand context: Nova Labs.");
    expect(submitted.request.prompt).not.toContain("brand-fonts/v1");
    expect(submitted.request.referenceImages).toEqual(["data:image/png;base64,abc"]);

    const firstLlmCall = mockMessagesStream.mock.calls[0][0];
    const dynamicContext = firstLlmCall.messages.at(-1).content[0].text;
    expect(dynamicContext).toContain("Brand Context");
    expect(dynamicContext).toContain("Nova Labs");
    expect(dynamicContext).toContain("- Typography: Inter;");
    expect(dynamicContext).not.toContain("base64,abc");

    const assistantMessages = await db
      .select({ content: agentMessages.content })
      .from(agentMessages)
      .where(and(eq(agentMessages.projectId, projectId), eq(agentMessages.role, "assistant")));
    expect(assistantMessages.at(-1)?.content).toContainEqual({
      type: "brand_kit",
      status: "applied",
      brandKitId: savedBrief.brandKitId,
      brandNameAtGeneration: "Nova Labs",
    });

    await db
      .update(brandKits)
      .set({ name: "Nova Labs Renamed" })
      .where(eq(brandKits.id, savedBrief.brandKitId!));
    const historyResponse = await app.request(`/messages?projectId=${projectId}`);
    const history = (await historyResponse.json()) as {
      data: { messages: Array<{ role: string; content: AgentMessageSegment[] }> };
    };
    const persistedAssistant = history.data.messages.find(
      (message) => message.role === "assistant",
    );
    expect(persistedAssistant?.content).toContainEqual({
      type: "brand_kit",
      status: "applied",
      brandKitId: savedBrief.brandKitId,
      brandNameAtGeneration: "Nova Labs",
    });
    expect(persistedAssistant?.content).not.toContainEqual(
      expect.objectContaining({ brandNameAtGeneration: "Nova Labs Renamed" }),
    );
  });

  it("fails before persisting or generating when a bound Brand Kit cannot be read", async () => {
    const [brokenKit] = await db
      .insert(brandKits)
      .values({
        userId: "test-user-id",
        name: "Broken Kit",
        content: {} as BrandKitContent,
      })
      .returning({ id: brandKits.id });
    await db.update(projects).set({ brandKitId: brokenKit.id }).where(eq(projects.id, projectId));

    const res = await createTestApp().request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentEngine: "legacy",
        projectId,
        message: "Generate a branded hero",
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
        },
      }),
    });

    expect(res.status).toBe(500);
    expect(mockMessagesStream).not.toHaveBeenCalled();
    expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
    expect(
      await db.select().from(agentMessages).where(eq(agentMessages.projectId, projectId)),
    ).toEqual([]);
  });
});
