import { publicMediaAssets } from "@repo/shared";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { grantGenerationClearance } from "../../lib/generation-clearance-service";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { createMockStreamWithTools, validRequestBody } from "./chat.test-helpers";
import {
  availableImageReferences,
  buildConversationReferenceCatalog,
  buildMessages,
  resolveSelectedReferenceImages,
} from "./prompt-messages";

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
            url: "https://cdn.berryon.ai/original-camera.webp",
            label: "老相机",
          },
        ],
      },
    ],
  },
];

describe("Agent reference continuity", () => {
  beforeEach(async () => {
    // These legacy-engine tests model a self-host deployment configured with only an Anthropic key.
    vi.stubEnv("SELF_HOST_MODE", "true");
    await createTestUser({ id: "test-user-id", balanceMicroUsd: 10_000_000 });
    await grantGenerationClearance({ userId: "test-user-id", sessionId: "test-session-id" });
    mockMessagesStream.mockReset();
    mockSubmitGenerationTask.mockReset();
    mockSubmitGenerationTask.mockResolvedValue({
      id: "task-reference-continuity",
      status: "queued",
    });
  });

  it("keeps excess canvas IDs usable without listing them or accepting foreign, missing or non-image assets", () => {
    const images = Array.from({ length: 17 }, (_, index) => ({
      id: `shape:${index}`,
      type: "image",
      x: 0,
      y: 0,
      w: 100,
      h: 100,
      props: { assetUrl: `https://img.berryon.ai/projects/project/${index}.png` },
    }));
    const blocked = [
      {
        ...images[0],
        id: "shape:foreign",
        props: { assetUrl: "https://img.berryon.ai/projects%2Fother/a.png" },
      },
      { ...images[0], id: "shape:video", type: "video" },
      { ...images[0], id: "shape:pending", props: {} },
    ];
    const canvasContext = {
      shapes: [...images, ...blocked],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 800, h: 600 },
    };
    const catalog = availableImageReferences({ canvasContext, projectId: "project" });
    const messages = buildMessages([], "Edit the image", canvasContext, {
      referenceCatalog: catalog,
    });
    expect(JSON.stringify(messages)).not.toContain(images[16].id);
    expect(resolveSelectedReferenceImages([images[16].id], catalog).images).toEqual([
      images[16].props.assetUrl,
    ]);
    const invalid = [images[0].props.assetUrl, ...blocked.map(({ id }) => id)];
    expect(resolveSelectedReferenceImages(invalid, catalog)).toEqual({
      images: [],
      unknownIds: invalid,
    });
  });

  it("exposes stable candidates while leaving the final reference choice to the model", () => {
    const currentContent = [
      {
        type: "references" as const,
        items: [
          {
            id: "current",
            source: "attached" as const,
            mediaType: "image" as const,
            url: "https://cdn.berryon.ai/current.webp",
            label: "当前上传",
          },
        ],
      },
    ];
    const catalog = buildConversationReferenceCatalog({
      currentContent,
      chatHistory: history,
      generatedImages: [
        {
          id: "generation:task-latest:1",
          url: "https://cdn.berryon.ai/generated-product.webp",
        },
      ],
      projectId: "project-1",
    });

    expect(catalog.map((candidate) => candidate.id)).toEqual([
      "current",
      "generation:task-latest:1",
      "original",
    ]);
    expect(resolveSelectedReferenceImages(undefined, catalog)).toEqual({
      images: [],
      unknownIds: [],
    });
    expect(resolveSelectedReferenceImages(["original"], catalog)).toEqual({
      images: ["https://cdn.berryon.ai/original-camera.webp"],
      unknownIds: [],
    });
    expect(resolveSelectedReferenceImages(["missing"], catalog)).toEqual({
      images: [],
      unknownIds: ["missing"],
    });

    const messages = buildMessages(
      history,
      "按这个方向继续",
      {
        shapes: [],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
      },
      {
        currentContent,
        referenceImages: ["https://cdn.berryon.ai/current.webp"],
        referenceCatalog: catalog,
      },
    );
    expect(messages.at(-1)?.content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: "text",
          text: expect.stringContaining('id="current"'),
        }),
        { type: "image", url: "https://cdn.berryon.ai/current.webp" },
      ]),
    );
  });

  it("edits the only canvas image by its exact shape ID on a text-only chat request", async () => {
    const project = await createTestProject("test-user-id");
    const image = publicMediaAssets["/background-remover/product-cutout.webp"]!;
    const shapeId = "shape:canvas-image";
    const canvasData = {
      document: {
        store: {
          [shapeId]: {
            id: shapeId,
            typeName: "shape",
            type: "image",
            props: { assetUrl: image.url, w: 220, h: 180 },
          },
        },
      },
    };
    await getDb().execute(
      sql`UPDATE projects SET canvas_data = ${JSON.stringify(canvasData)}::jsonb WHERE id = ${project.id}`,
    );
    mockMessagesStream.mockImplementationOnce(() =>
      createMockStreamWithTools(
        "",
        [
          {
            id: "tool-edit",
            name: "generate_image",
            input: {
              prompt: "Change the background color",
              referenceIds: [shapeId],
              preserveReferenceId: shapeId,
            },
          },
        ],
        "tool_use",
      ),
    );
    const app = new Hono();
    app.use("*", servicesMiddleware(createMockServices()));
    app.route("/chat", chatRoute);
    const response = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...validRequestBody,
        projectId: project.id,
        message: "Change the background color of the canvas image",
        canvasContext: {
          ...validRequestBody.canvasContext,
          selectedShapeIds: [],
          shapes: [
            {
              id: shapeId,
              type: "image",
              x: 0,
              y: 0,
              w: 220,
              h: 180,
              props: { assetUrl: image.url },
            },
          ],
        },
      }),
    });
    expect(response.status).toBe(200);
    await response.text();
    const blocks = mockMessagesStream.mock.calls[0][0].messages[0].content;
    expect(blocks).toContainEqual(
      expect.objectContaining({
        type: "text",
        text: expect.stringContaining(`id="${shapeId}"; label="Canvas image"`),
      }),
    );
    expect(blocks).not.toContainEqual(expect.objectContaining({ type: "image" }));
    expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
    expect(mockSubmitGenerationTask.mock.calls[0][0].request.referenceImages).toEqual([image.url]);
  });

  it("submits only model-selected references from the current project catalog", async () => {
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
          ${referenceContent(`https://img.berryon.ai/projects/${foreignProject.id}/stale.png`)}::jsonb,
          TIMESTAMPTZ '2026-08-26 00:00:00+00'),
        (${foreignProject.id}, 'test-user-id', 'user',
          ${referenceContent("https://img.berryon.ai/foreign-project.png")}::jsonb,
          TIMESTAMPTZ '2026-08-26 00:01:00+00')
    `);
    await getDb().execute(sql`
      INSERT INTO "ai_images" (id, project_id, user_id, r2_key, r2_url, width, height, file_size)
      VALUES ('33333333-3333-4333-8333-333333333333', ${project.id}, 'test-user-id',
        'current-generated.png', 'https://img.berryon.ai/current-generated.png', 512, 512, 1000)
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
          '[{"mediaId":"33333333-3333-4333-8333-333333333333","url":"https://img.berryon.ai/current-generated.png","mediaType":"image"}]'::jsonb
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
          '[{"mediaId":"44444444-4444-4444-8444-444444444444","url":"https://img.berryon.ai/foreign-generated.png","mediaType":"image"}]'::jsonb
        )
    `);
    mockMessagesStream.mockImplementationOnce(() =>
      createMockStreamWithTools(
        "<message>按这个方向继续。</message>",
        [
          {
            id: "toolu_continuity",
            name: "generate_image",
            input: {
              prompt: "Keep the first reference identity.",
              baseReferenceId: null,
              visibleCopy: [],
              aspectRatio: "1:1",
              referenceIds: ["generation:11111111-1111-4111-8111-111111111111:1"],
            },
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
        agentEngine: "legacy",
      }),
    });
    expect(response.status).toBe(200);
    await response.text();

    expect(mockSubmitGenerationTask.mock.calls[0][0].request.referenceImages).toEqual([
      "https://img.berryon.ai/current-generated.png",
    ]);
    expect(JSON.stringify(mockMessagesStream.mock.calls[0][0])).not.toContain(
      "foreign-project.png",
    );
    expect(JSON.stringify(mockMessagesStream.mock.calls[0][0])).not.toContain(
      "foreign-generated.png",
    );

    mockMessagesStream.mockImplementationOnce(() =>
      createMockStreamWithTools(
        "<message>生成一个独立新方向。</message>",
        [
          {
            id: "toolu_independent",
            name: "generate_image",
            input: {
              prompt: "Create an independent new direction.",
              baseReferenceId: null,
              visibleCopy: [],
              aspectRatio: "1:1",
            },
          },
        ],
        "tool_use",
      ),
    );
    const independentResponse = await app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...validRequestBody,
        projectId: project.id,
        message: "另外做一张全新的咖啡海报",
        agentEngine: "legacy",
      }),
    });
    expect(independentResponse.status).toBe(200);
    await independentResponse.text();
    expect(mockSubmitGenerationTask.mock.calls[1][0].request.referenceImages).toBeUndefined();
  });
});
