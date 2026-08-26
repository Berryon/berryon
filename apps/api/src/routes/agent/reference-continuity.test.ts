import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { createMockStreamWithTools, validRequestBody } from "./chat.test-helpers";
import { buildMessages, resolveConversationReferenceImages } from "./prompt-messages";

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
  default: vi.fn().mockImplementation(() => ({
    messages: { create: (...args: unknown[]) => mockMessagesStream(...args) },
  })),
}));

vi.mock("../../lib/generation-task-service", () => ({
  GenerationTaskSubmissionError: class GenerationTaskSubmissionError extends Error {},
  submitGenerationTask: (...args: unknown[]) => mockSubmitGenerationTask(...args),
}));

import chatRoute from "./chat";

const history = [
  {
    role: "user" as const,
    content: [
      {
        type: "references" as const,
        items: [
          {
            id: "original",
            source: "attached" as const,
            mediaType: "image" as const,
            url: "https://cdn.berryon.art/original-camera.webp",
            label: "老相机",
          },
        ],
      },
    ],
  },
];

describe("Agent reference continuity", () => {
  beforeEach(async () => {
    await cleanupDatabase();
    await createTestUser({ id: "test-user-id", credits: 1000 });
    mockMessagesStream.mockReset();
    mockSubmitGenerationTask.mockReset();
    mockSubmitGenerationTask.mockResolvedValue({
      id: "task-reference-continuity",
      status: "queued",
    });
  });

  it("carries a prior reference only for continuity language", () => {
    expect(resolveConversationReferenceImages([], history, "按这个方向做一张产品效果图")).toEqual([
      "https://cdn.berryon.art/original-camera.webp",
    ]);
    expect(
      resolveConversationReferenceImages([], history, "基于这张图继续", [
        "https://cdn.berryon.art/generated-product.webp",
      ]),
    ).toEqual(["https://cdn.berryon.art/generated-product.webp"]);
    expect(
      resolveConversationReferenceImages([], history, "沿着刚才的成品图继续，把边缘收干净", [
        "https://cdn.berryon.art/generated-product.webp",
      ]),
    ).toEqual(["https://cdn.berryon.art/generated-product.webp"]);
    expect(resolveConversationReferenceImages([], history, "另外做一张全新的咖啡海报")).toEqual([]);
    expect(
      resolveConversationReferenceImages(
        ["https://cdn.berryon.art/current.webp"],
        history,
        "按这个方向继续",
      ),
    ).toEqual(["https://cdn.berryon.art/current.webp"]);

    const messages = buildMessages(
      history,
      "按这个方向继续",
      {
        shapes: [],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
      },
      { referenceImages: ["https://cdn.berryon.art/original-camera.webp"] },
    );
    expect(messages.at(-1)?.content).toEqual(
      expect.arrayContaining([
        { type: "image", url: "https://cdn.berryon.art/original-camera.webp" },
      ]),
    );
  });

  it("inherits references from the current project only", async () => {
    const project = await createTestProject("test-user-id");
    const foreignProject = await createTestProject("test-user-id");
    const referenceContent = (url: string) =>
      JSON.stringify([
        { ...history[0].content[0], items: [{ ...history[0].content[0].items[0], url }] },
      ]);
    await getDb().execute(sql`
      INSERT INTO "agent_messages" (project_id, user_id, role, content, created_at)
      VALUES
        (${project.id}, 'test-user-id', 'user',
          ${referenceContent("https://cdn.example.com/current-project.png")}::jsonb,
          TIMESTAMPTZ '2026-08-26 00:00:00+00'),
        (${foreignProject.id}, 'test-user-id', 'user',
          ${referenceContent("https://cdn.example.com/foreign-project.png")}::jsonb,
          TIMESTAMPTZ '2026-08-26 00:01:00+00')
    `);
    await getDb().execute(sql`
      INSERT INTO "generation_tasks"
        (id, project_id, user_id, type, status, request_payload, provider, provider_model, source, results)
      VALUES
        (
          '11111111-1111-4111-8111-111111111111',
          ${project.id},
          'test-user-id',
          'image_generate',
          'succeeded',
          '{"prompt":"current project"}'::jsonb,
          'apimart',
          'gpt-image-2',
          'agent',
          '[{"mediaId":"33333333-3333-4333-8333-333333333333","url":"https://cdn.example.com/current-generated.png","mediaType":"image"}]'::jsonb
        ),
        (
          '22222222-2222-4222-8222-222222222222',
          ${foreignProject.id},
          'test-user-id',
          'image_generate',
          'succeeded',
          '{"prompt":"foreign project"}'::jsonb,
          'apimart',
          'gpt-image-2',
          'agent',
          '[{"mediaId":"44444444-4444-4444-8444-444444444444","url":"https://cdn.example.com/foreign-generated.png","mediaType":"image"}]'::jsonb
        )
    `);
    mockMessagesStream.mockImplementationOnce(() =>
      createMockStreamWithTools(
        "<message>按这个方向继续。</message>",
        [
          {
            id: "toolu_continuity",
            name: "generate_image",
            input: { prompt: "Keep the first reference identity.", aspectRatio: "1:1" },
          },
        ],
        "tool_use",
      ),
    );
    const { aiService, r2Service } = createMockServices();
    const app = new Hono();
    app.use("*", servicesMiddleware({ aiService, r2Service }));
    app.route("/chat", chatRoute);

    const response = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...validRequestBody,
        projectId: project.id,
        message: "按这个方向做一张产品效果图",
      }),
    });
    expect(response.status).toBe(200);
    await response.text();

    expect(mockSubmitGenerationTask.mock.calls[0][0].request.referenceImages).toEqual([
      "https://cdn.example.com/current-generated.png",
    ]);
    expect(JSON.stringify(mockMessagesStream.mock.calls[0][0])).not.toContain(
      "foreign-project.png",
    );
    expect(JSON.stringify(mockMessagesStream.mock.calls[0][0])).not.toContain(
      "foreign-generated.png",
    );
  });
});
