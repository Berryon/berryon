import type { BrandKitContent } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentMessages, brandKits, projects } from "../../db/schema";
import { writeBrandBrief } from "../../lib/brand-brief-store";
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
    const project = await createTestProject("test-user-id");
    projectId = project.id;
    process.env.ANTHROPIC_API_KEY = "test-api-key";
    mockSubmitGenerationTask.mockReset();
    mockSubmitGenerationTask.mockResolvedValue({ id: "task-brand-context" });
    mockMessagesStream.mockReset();
    mockMessagesStream.mockImplementationOnce(createGenerationStream);
    mockMessagesStream.mockImplementationOnce(createDoneStream);
  });

  it("loads saved brand context without requiring it in the chat request", async () => {
    await writeBrandBrief(projectId, "test-user-id", makeServerBrandBrief(projectId));

    const app = createTestApp();
    const res = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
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
    await res.text();

    expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
    const submitted = mockSubmitGenerationTask.mock.calls[0][0];
    expect(submitted.request.prompt).toContain(
      "Typography: use Inter for all visible text. Do not substitute another typeface.",
    );
    expect(submitted.request.prompt).toContain("Brand context: Nova Labs.");
    expect(submitted.request.prompt).not.toContain("brand-fonts/v1");
    expect(submitted.request.referenceImages).toEqual(["data:image/png;base64,abc"]);

    const firstLlmCall = mockMessagesStream.mock.calls[0][0];
    expect(firstLlmCall.system[1].text).toContain("Brand Context");
    expect(firstLlmCall.system[1].text).toContain("Nova Labs");
    expect(firstLlmCall.system[1].text).toContain("- Typography: Inter;");
    expect(firstLlmCall.system[1].text).not.toContain("base64,abc");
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
