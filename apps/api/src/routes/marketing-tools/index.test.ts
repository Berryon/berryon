import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages, generationTasks, projects } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestUser } from "../../test/setup";

let currentSessionUserId = `marketing-tool-test-user-${randomUUID()}`;

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockImplementation(async () => ({
    user: {
      id: currentSessionUserId,
      name: "Test User",
      email: `${currentSessionUserId}@example.com`,
    },
    session: {
      id: `test-session-${currentSessionUserId}`,
    },
  })),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

import marketingToolsRoute from ".";

function createTestApp() {
  const services = createMockServices();
  const app = new Hono();

  app.use(
    "*",
    servicesMiddleware({
      aiService: services.aiService,
      r2Service: services.r2Service,
    }),
  );
  app.route("/marketing-tools", marketingToolsRoute);

  return { app, ...services };
}

async function createSignedInUser() {
  currentSessionUserId = `marketing-tool-test-user-${randomUUID()}`;
  return createTestUser({ id: currentSessionUserId, credits: 1000 });
}

function post(app: Hono, path: string, body: Record<string, unknown>) {
  return app.request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("marketing-tools route", () => {
  it("submits a projectless image generation task for an inline marketing tool", async () => {
    const user = await createSignedInUser();
    const { app } = createTestApp();

    const res = await post(app, "/marketing-tools/generate", {
      toolSlug: "ai-infographic-generator",
      promptSlug: "comparison-infographic",
      prompt: "Create a comparison infographic for product launch channels.",
      model: "gpt-image-2",
      aspectRatio: "4:5",
      imageSize: "1K",
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.task).toMatchObject({
      projectId: null,
      userId: user.id,
      source: "marketing_tool",
      type: "image_generate",
      status: "queued",
      providerModel: "gpt-image-2",
      results: null,
    });
    expect(json.data.task.requestPayload).toMatchObject({
      operation: "generate",
      metadata: {
        marketingTool: {
          toolSlug: "ai-infographic-generator",
          promptSlug: "comparison-infographic",
        },
      },
      payload: {
        prompt: "Create a comparison infographic for product launch channels.",
        model: "gpt-image-2",
        aspectRatio: "4:5",
        imageSize: "1K",
      },
    });
    expect(json.data.task.requestPayload.payload).not.toHaveProperty("projectId");

    const db = getDb();
    const [storedTask] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, json.data.task.id));

    expect(storedTask?.projectId).toBeNull();
    expect(storedTask?.source).toBe("marketing_tool");
    expect(storedTask?.requestPayload).toMatchObject({
      metadata: {
        marketingTool: {
          toolSlug: "ai-infographic-generator",
          promptSlug: "comparison-infographic",
        },
      },
    });
  });

  it("accepts product photo pages as inline image generation tools", async () => {
    await createSignedInUser();
    const { app } = createTestApp();

    const res = await post(app, "/marketing-tools/generate", {
      toolSlug: "ai-product-photo-editor",
      prompt: "Create a premium studio product photo for a botanical serum bottle.",
      model: "gpt-image-2",
      aspectRatio: "4:5",
      imageSize: "1K",
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.task).toMatchObject({
      projectId: null,
      source: "marketing_tool",
      type: "image_generate",
      providerModel: "gpt-image-2",
    });
  });

  it("submits clumsy scribble redraw tasks with a reference image", async () => {
    await createSignedInUser();
    const { app } = createTestApp();

    const res = await post(app, "/marketing-tools/generate", {
      toolSlug: "clumsy-scribble-generator",
      promptSlug: "clumsy-scribble-ms-paint-redraw",
      prompt: "Redraw the uploaded image as a clumsy scribble.",
      model: "gpt-image-2",
      aspectRatio: "1:1",
      imageSize: "1K",
      referenceImages: ["data:image/png;base64,abc123"],
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.task.requestPayload).toMatchObject({
      metadata: {
        marketingTool: {
          toolSlug: "clumsy-scribble-generator",
          promptSlug: "clumsy-scribble-ms-paint-redraw",
        },
      },
      payload: {
        referenceImages: ["data:image/png;base64,abc123"],
      },
    });
  });

  it("submits a projectless image upscale task for the image upscaler page", async () => {
    const user = await createSignedInUser();
    const { app } = createTestApp();

    const res = await post(app, "/marketing-tools/upscale", {
      toolSlug: "ai-image-upscaler",
      promptSlug: "upscale-product-photo",
      imageData: "data:image/png;base64,abc123",
      upscaleFactor: "x4",
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.task).toMatchObject({
      projectId: null,
      userId: user.id,
      source: "marketing_tool",
      type: "image_generate",
      status: "queued",
      providerModel: "fal-ai/seedvr/upscale/image",
      results: null,
    });
    expect(json.data.task.requestPayload).toMatchObject({
      operation: "upscale",
      metadata: {
        marketingTool: {
          toolSlug: "ai-image-upscaler",
          promptSlug: "upscale-product-photo",
        },
      },
      payload: {
        imageData: "data:image/png;base64,abc123",
        upscaleFactor: "x4",
      },
    });
    expect(json.data.task.requestPayload.payload).not.toHaveProperty("projectId");

    const db = getDb();
    const [storedTask] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, json.data.task.id));

    expect(storedTask?.projectId).toBeNull();
    expect(storedTask?.source).toBe("marketing_tool");
    expect(storedTask?.requestPayload).toMatchObject({
      metadata: {
        marketingTool: {
          toolSlug: "ai-image-upscaler",
          promptSlug: "upscale-product-photo",
        },
      },
    });
  });

  it("submits a projectless background-removal task for the background remover page", async () => {
    const user = await createSignedInUser();
    const { app } = createTestApp();

    const res = await post(app, "/marketing-tools/remove-background", {
      toolSlug: "ai-background-remover",
      imageData: "data:image/jpeg;base64,abc123",
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.task).toMatchObject({
      projectId: null,
      userId: user.id,
      source: "marketing_tool",
      type: "image_generate",
      status: "queued",
      providerModel: "bria-rmbg-2.0",
      results: null,
    });
    expect(json.data.task.requestPayload).toMatchObject({
      operation: "bg_remove",
      metadata: {
        marketingTool: {
          toolSlug: "ai-background-remover",
        },
      },
      payload: {
        imageData: "data:image/jpeg;base64,abc123",
      },
    });
    expect(json.data.task.requestPayload.payload).not.toHaveProperty("projectId");
  });

  it("rejects fixed-operation marketing requests without data URLs", async () => {
    await createSignedInUser();
    const { app } = createTestApp();

    const res = await post(app, "/marketing-tools/upscale", {
      toolSlug: "ai-image-upscaler",
      imageData: "https://example.com/input.png",
    });

    expect(res.status).toBe(400);
    const json: any = await res.json();
    expect(json.success).toBe(false);
  });

  it("rejects fixed-operation pages outside their endpoint allow-lists", async () => {
    await createSignedInUser();
    const { app } = createTestApp();

    const res = await post(app, "/marketing-tools/remove-background", {
      toolSlug: "ai-image-upscaler",
      imageData: "data:image/png;base64,abc123",
    });

    expect(res.status).toBe(400);
    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.message).toBe("Unsupported marketing tool");
  });

  it("rejects marketing pages that do not map to inline image generation", async () => {
    await createSignedInUser();
    const { app } = createTestApp();

    const res = await post(app, "/marketing-tools/generate", {
      toolSlug: "ai-video-generator",
      prompt: "Create a cinematic product motion test.",
      model: "gpt-image-2",
      aspectRatio: "16:9",
      imageSize: "1K",
    });

    expect(res.status).toBe(400);
    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.message).toBe("Unsupported marketing tool");
  });

  it("exposes owned projectless media for canvas import", async () => {
    const user = await createSignedInUser();
    const { app } = createTestApp();
    const db = getDb();
    const taskId = randomUUID();
    const originalMediaId = randomUUID();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: null,
      userId: user.id,
      source: "marketing_tool",
      type: "image_generate",
      status: "succeeded",
      priority: 0,
      requestPayload: {
        operation: "generate",
        payload: {
          prompt: "Create a comparison infographic",
          model: "gpt-image-2",
          aspectRatio: "4:5",
          imageSize: "1K",
          numberOfImages: 1,
        },
      },
      provider: "fal",
      providerModel: "gpt-image-2",
      creditsReserved: 50,
      creditsReservationStatus: "consumed",
      results: [
        {
          mediaId: originalMediaId,
          url: "https://img.berryon.art/marketing-tools/task/image.png",
          mediaType: "image",
        },
      ],
      attemptCount: 1,
      finishedAt: new Date("2026-03-22T00:00:00.000Z"),
    } as any);

    await db.insert(aiImages).values({
      id: originalMediaId,
      projectId: null,
      userId: user.id,
      source: "ai",
      mediaType: "image",
      prompt: "Create a comparison infographic",
      model: "gpt-image-2",
      aspectRatio: "4:5",
      imageSize: "1K",
      r2Key: "marketing-tools/task/image.png",
      r2Url: "https://img.berryon.art/marketing-tools/task/image.png",
      width: 1024,
      height: 1280,
      fileSize: 123,
      mimeType: "image/png",
      creditsUsed: 50,
      status: "completed",
    } as any);

    const res = await post(app, "/marketing-tools/import-media", {
      taskId,
      mediaId: originalMediaId,
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.media).toMatchObject({
      id: originalMediaId,
      r2Url: "https://img.berryon.art/marketing-tools/task/image.png",
      mediaType: "image",
      prompt: "Create a comparison infographic",
      model: "gpt-image-2",
      aspectRatio: "4:5",
      imageSize: "1K",
      width: 1024,
      height: 1280,
    });
  });

  it("returns a canvas import URL for a projectless result without creating a project", async () => {
    const user = await createSignedInUser();
    const { app } = createTestApp();
    const db = getDb();
    const taskId = randomUUID();
    const originalMediaId = randomUUID();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: null,
      userId: user.id,
      source: "marketing_tool",
      type: "image_generate",
      status: "succeeded",
      priority: 0,
      requestPayload: {
        operation: "generate",
        payload: {
          prompt: "Create a comparison infographic",
          model: "gpt-image-2",
          aspectRatio: "4:5",
          imageSize: "1K",
          numberOfImages: 1,
        },
      },
      provider: "fal",
      providerModel: "gpt-image-2",
      creditsReserved: 50,
      creditsReservationStatus: "consumed",
      results: [
        {
          mediaId: originalMediaId,
          url: "https://img.berryon.art/marketing-tools/task/image.png",
          mediaType: "image",
        },
      ],
      attemptCount: 1,
      finishedAt: new Date("2026-03-22T00:00:00.000Z"),
    } as any);

    await db.insert(aiImages).values({
      id: originalMediaId,
      projectId: null,
      userId: user.id,
      source: "ai",
      mediaType: "image",
      prompt: "Create a comparison infographic",
      model: "gpt-image-2",
      aspectRatio: "4:5",
      imageSize: "1K",
      r2Key: "marketing-tools/task/image.png",
      r2Url: "https://img.berryon.art/marketing-tools/task/image.png",
      width: 1024,
      height: 1280,
      fileSize: 123,
      mimeType: "image/png",
      creditsUsed: 50,
      status: "completed",
    } as any);

    const res = await post(app, "/marketing-tools/continue", {
      taskId,
      mediaId: originalMediaId,
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data).not.toHaveProperty("projectId");
    expect(json.data.canvasUrl).toContain("/canvas/new");
    expect(json.data.mediaId).toBe(originalMediaId);
    expect(json.data.canvasUrl).toContain(`importMedia=${originalMediaId}`);
    expect(json.data.canvasUrl).toContain(`marketingTask=${taskId}`);

    const [sourceTask] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, taskId));
    const [sourceMedia] = await db.select().from(aiImages).where(eq(aiImages.id, originalMediaId));
    const userProjects = await db.select().from(projects).where(eq(projects.userId, user.id));

    expect(sourceTask?.projectId).toBeNull();
    expect(sourceMedia?.projectId).toBeNull();
    expect(userProjects).toHaveLength(0);
  });
});
