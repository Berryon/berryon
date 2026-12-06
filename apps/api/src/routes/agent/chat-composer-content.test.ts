// This suite covers task/route business behavior; resource ownership is exercised in media-upload-service.test.ts.
vi.mock("../../lib/media-resource-access", async (original) => ({
  ...(await original<typeof import("../../lib/media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
  readVerifiedImageDimensions: vi.fn(async () => ({ width: 1, height: 1 })),
}));

import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages } from "../../db/schema";
import { grantGenerationClearance } from "../../lib/generation-clearance-service";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { createMockStreamWithTools } from "./chat.test-helpers";

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: { id: "test-user-id", name: "Test User", email: "test@example.com" },
    session: { id: "test-session-id" },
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
  return app;
}

describe("Agent chat ordered composer content", () => {
  let testProject: { id: string };

  beforeEach(async () => {
    const testUser = await createTestUser({ id: "test-user-id", credits: 1000 });
    await grantGenerationClearance({ userId: "test-user-id", sessionId: "test-session-id" });
    testProject = await createTestProject(testUser.id);
    process.env.ANTHROPIC_API_KEY = "test-api-key";
    mockMessagesStream.mockReset();
    mockSubmitGenerationTask.mockReset();
    mockSubmitGenerationTask.mockResolvedValue({
      id: "88888888-8888-4888-8888-888888888888",
      status: "queued",
    });
    mockMessagesStream.mockImplementationOnce(() =>
      createMockStreamWithTools(
        "<message>Generating with both references.</message>",
        [
          {
            id: "toolu_ordered_references",
            name: "generate_image",
            input: {
              prompt: "A product poster based on both references",
              aspectRatio: "1:1",
              baseReferenceId: null,
              referenceIds: ["composer:product", "composer:layout"],
            },
          },
        ],
        "tool_use",
      ),
    );
  });

  it("preserves reference order through the LLM, generation request, and history", async () => {
    await getDb()
      .insert(aiImages)
      .values(
        ["product.webp", "layout.webp"].map((key) => ({
          userId: "test-user-id",
          projectId: testProject.id,
          r2Key: key,
          r2Url: `https://cdn.berryon.ai/${key}`,
          width: 100,
          height: 100,
          fileSize: 320,
        })),
      );
    const res = await createTestApp().request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentEngine: "legacy",
        projectId: testProject.id,
        content: [
          { type: "text", content: "Use " },
          {
            type: "references",
            items: [
              {
                id: "product",
                url: "https://cdn.berryon.ai/product.webp",
                label: "Product",
              },
            ],
          },
          { type: "text", content: " as the subject and " },
          {
            type: "references",
            items: [
              {
                id: "layout",
                url: "https://cdn.berryon.ai/layout.webp",
                label: "Layout",
              },
            ],
          },
          { type: "text", content: " as the layout. Generate it." },
        ],
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
        },
      }),
    });

    expect(res.status).toBe(200);
    await res.text();

    expect(mockSubmitGenerationTask).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          referenceImages: [
            "https://cdn.berryon.ai/product.webp",
            "https://cdn.berryon.ai/layout.webp",
          ],
        }),
      }),
      expect.objectContaining({
        idempotencyKey: expect.stringContaining("agent:"),
      }),
    );
    const firstLlmCall = mockMessagesStream.mock.calls[0][0];
    const currentContent = firstLlmCall.messages.at(-1).content;
    expect(
      currentContent
        .filter((part: { type: string }) => part.type === "image")
        .map((part: { source: { url: string } }) => part.source.url),
    ).toEqual(["https://cdn.berryon.ai/product.webp", "https://cdn.berryon.ai/layout.webp"]);
    expect(currentContent.at(-1)).toEqual({
      type: "text",
      text: expect.stringMatching(
        /Reference grounding for this turn[\s\S]*\[Current user request\]\nUse @Product as the subject and @Layout as the layout\. Generate it\.\n\n\[Response language: English\. [^\n]*\]$/,
      ),
    });

    const rows = (await getDb().execute(sql`
      SELECT content FROM "agent_messages"
      WHERE project_id = ${testProject.id} AND role = 'user'
      ORDER BY created_at ASC
    `)) as unknown as Array<{ content: Array<Record<string, unknown>> }>;
    expect(rows).toHaveLength(1);
    expect(rows[0].content).toEqual([
      { type: "text", content: "Use " },
      {
        type: "references",
        items: [
          {
            id: "composer:product",
            source: "attached",
            mediaType: "image",
            url: "https://cdn.berryon.ai/product.webp",
            label: "Product",
          },
        ],
      },
      { type: "text", content: " as the subject and " },
      {
        type: "references",
        items: [
          {
            id: "composer:layout",
            source: "attached",
            mediaType: "image",
            url: "https://cdn.berryon.ai/layout.webp",
            label: "Layout",
          },
        ],
      },
      { type: "text", content: " as the layout. Generate it." },
    ]);
  });

  it("answers an image-only message in the interface language", async () => {
    const res = await createTestApp().request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentEngine: "legacy",
        projectId: testProject.id,
        uiLocale: "zh-CN",
        content: [
          {
            type: "references",
            items: [
              { id: "product", url: "https://cdn.berryon.ai/product.webp", label: "Product" },
            ],
          },
        ],
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
        },
      }),
    });

    expect(res.status).toBe(200);
    await res.text();
    const currentContent = mockMessagesStream.mock.calls[0][0].messages.at(-1).content;
    expect(currentContent.at(-1).text).toMatch(/\[Response language: Chinese \(/);
  });

  it("passes ordered model allowlists to context and honors an allowed tool model", async () => {
    mockMessagesStream.mockReset();
    mockMessagesStream.mockImplementationOnce(() =>
      createMockStreamWithTools(
        "<message>Generating with the selected model.</message>",
        [
          {
            id: "toolu_model_pool",
            name: "generate_image",
            input: {
              prompt: "An editorial product poster",
              aspectRatio: "4:5",
              modelId: "midjourney-v8.2",
            },
          },
        ],
        "tool_use",
      ),
    );

    const res = await createTestApp().request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentEngine: "legacy",
        projectId: testProject.id,
        message: "Generate an editorial poster.",
        generationOverrides: {
          imageModelId: "gpt-image-2",
          imageModelIds: ["gpt-image-2", "midjourney-v8.2"],
          videoModelId: "seedance-2.0",
          videoModelIds: ["seedance-2.0", "kling-v3-pro"],
        },
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
        },
      }),
    });

    expect(res.status).toBe(200);
    await res.text();

    expect(mockSubmitGenerationTask).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({ model: "midjourney-v8.2" }),
      }),
      expect.objectContaining({
        idempotencyKey: expect.stringContaining("agent:"),
      }),
    );
    const firstLlmCall = mockMessagesStream.mock.calls[0][0];
    const dynamicContext = firstLlmCall.messages.at(-1).content[0].text;
    expect(dynamicContext).toContain(
      "Allowed image models (ordered): gpt-image-2, midjourney-v8.2",
    );
    expect(dynamicContext).toContain("Allowed video models (ordered): seedance-2.0, kling-v3-pro");
  });
});
