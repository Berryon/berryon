/**
 * AI Image Generation Route Tests
 */

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { creditRecords, generationTasks, user } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { type MockGeminiAIService, type MockR2Service, createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

let currentSessionUserId = `generate-test-user-${randomUUID()}`;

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

import generateRoute from "./generate";

const BACKEND_ACTIVE_TASK_LIMIT = 2;
const TODAY_LOCAL = new Date().toISOString().slice(0, 10);

function createTestApp(overrides?: {
  aiService?: MockGeminiAIService;
  r2Service?: MockR2Service;
}) {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();

  app.use(
    "*",
    servicesMiddleware({
      aiService: overrides?.aiService ?? aiService,
      r2Service: overrides?.r2Service ?? r2Service,
    }),
  );
  app.route("/generate", generateRoute);

  return {
    app,
    aiService: overrides?.aiService ?? aiService,
    r2Service: overrides?.r2Service ?? r2Service,
  };
}

function requestGenerate(app: Hono, body: Record<string, unknown>) {
  return app.request("/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
async function seedActiveTasks(projectId: string, userId: string, count: number) {
  const db = getDb();

  await db.insert(generationTasks).values(
    Array.from({ length: count }, (_, index) => ({
      projectId,
      userId,
      type: "image_generate" as const,
      status: "queued" as const,
      priority: 0,
      requestPayload: { prompt: `queued-${index}` },
      provider: "fal",
      providerModel: "nano-banana-2",
      creditsReserved: 50,
      creditsReservationStatus: "reserved" as const,
      attemptCount: 0,
    })),
  );
}

describe("AI Image Generation Route", () => {
  let testUser: { id: string; credits: number };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    currentSessionUserId = `generate-test-user-${randomUUID()}`;
    testUser = await createTestUser({
      id: currentSessionUserId,
      credits: 1000,
      dailyGrantedAt: TODAY_LOCAL,
    });
    testProject = await createTestProject(testUser.id);
  });

  describe("POST /generate", () => {
    it("returns a queued image generation task instead of a completed image", async () => {
      const { app, aiService, r2Service } = createTestApp();

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "a queued cat",
          model: "nano-banana-2",
          aspectRatio: "1:1",
        }),
      });

      expect(res.status).toBe(201);

      const json: any = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.task).toMatchObject({
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "queued",
        provider: "apimart",
        providerModel: "nano-banana-2",
        creditsReserved: 12,
        creditsReservationStatus: "reserved",
        results: null,
      });

      expect(aiService.getGenerateCalls()).toHaveLength(0);
      expect(r2Service.getUploadCalls()).toHaveLength(0);

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, json.data.task.id));
      expect(tasks).toHaveLength(1);
      expect(tasks[0].status).toBe("queued");
    });

    it("reserves credits when the image task is submitted", async () => {
      const { app } = createTestApp();

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "reserve credits for image",
          model: "nano-banana-2",
          imageSize: "1K",
        }),
      });

      expect(res.status).toBe(201);

      const db = getDb();
      const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(updatedUser.credits).toBe(988);

      const records = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.userId, testUser.id));
      expect(records).toHaveLength(1);
      expect(records[0].amount).toBe(-12);
      expect(records[0].type).toBe("generation");

      const json: any = await res.json();
      expect(records[0].metadata).toMatchObject({
        taskId: json.data.task.id,
        creditsReservationStatus: "reserved",
      });
    });

    it("maps insufficient credits to a rejected submission without a task or reservation", async () => {
      await cleanupDatabase();
      currentSessionUserId = `generate-test-user-${randomUUID()}`;
      // nano-banana-2 @ 1K costs 12 credits — give user 5 so reservation fails.
      testUser = await createTestUser({
        id: currentSessionUserId,
        credits: 5,
        dailyGrantedAt: TODAY_LOCAL,
      });
      testProject = await createTestProject(testUser.id);
      const { app } = createTestApp();

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "too expensive",
          model: "nano-banana-2",
        }),
      });

      expect(res.status).toBe(402);

      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("INSUFFICIENT_CREDITS");

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(0);

      const records = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.userId, testUser.id));
      expect(records).toHaveLength(0);
    });

    it("rejects queueing when the selected model provider is unavailable", async () => {
      const { app, aiService } = createTestApp();
      (aiService as any).canExecuteModel = vi.fn().mockImplementation((modelId: string) => {
        return modelId !== "nano-banana-2";
      });

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "fal-backed prompt",
          model: "nano-banana-2",
        }),
      });

      expect(res.status).toBe(503);

      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("MODEL_PROVIDER_UNAVAILABLE");

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(0);

      const records = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.userId, testUser.id));
      expect(records).toHaveLength(0);
    });

    it("rejects submissions when the user is already at the backend active task limit", async () => {
      await seedActiveTasks(testProject.id, testUser.id, BACKEND_ACTIVE_TASK_LIMIT);
      const { app } = createTestApp();

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "one too many",
          model: "nano-banana-2",
        }),
      });

      expect(res.status).toBe(429);

      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("ACTIVE_TASK_LIMIT");

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(BACKEND_ACTIVE_TASK_LIMIT);

      const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(updatedUser.credits).toBe(1000);
    });

    it("rejects unsupported image sizes for the selected model", async () => {
      const { app } = createTestApp();

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "unsupported size",
          model: "nano-banana-pro",
          imageSize: "0.5K",
        }),
      });

      expect(res.status).toBe(400);

      const json: any = await res.json();
      expect(json.success).toBe(false);

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(0);
    });

    it("rejects unsupported aspect ratios for the selected model", async () => {
      const { app } = createTestApp();

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "unsupported ratio",
          model: "nano-banana-pro",
          aspectRatio: "auto",
        }),
      });

      expect(res.status).toBe(400);

      const json: any = await res.json();
      expect(json.success).toBe(false);
    });
  });

  describe("POST /generate — gpt-image-1.5", () => {
    it("rejects missing quality for gpt-image-1.5", async () => {
      const { app } = createTestApp();

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "a cat",
          model: "gpt-image-1.5",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
          // no quality
        }),
      });

      expect(res.status).toBe(400);
    });

    it("rejects unsupported aspect ratio for gpt-image-1.5", async () => {
      const { app } = createTestApp();

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "a cat",
          model: "gpt-image-1.5",
          aspectRatio: "16:9", // not in supportedAspectRatios
          imageSize: "1K",
          numberOfImages: 1,
          quality: "medium",
        }),
      });

      expect(res.status).toBe(400);
    });

    it("reserves matrix credits for gpt-image-1.5 high@3:2 × 2 = 56", async () => {
      const { app } = createTestApp();

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "a cat",
          model: "gpt-image-1.5",
          aspectRatio: "3:2",
          imageSize: "1K",
          numberOfImages: 2,
          quality: "high",
        }),
      });

      expect(res.status).toBe(201);
      const json: any = await res.json();
      expect(json.data.task.creditsReserved).toBe(56); // high@3:2 = 28, × 2 = 56
      expect(json.data.task.provider).toBe("apimart");
      expect(json.data.task.providerModel).toBe("gpt-image-1.5");
    });

    it("silently ignores quality on non-supportsQuality models", async () => {
      const { app } = createTestApp();

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "a cat",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
          quality: "high", // must be ignored, not forwarded
        }),
      });

      expect(res.status).toBe(201);
    });
  });

  describe("POST /generate — gpt-image-2", () => {
    const gpt2Base = () => ({
      projectId: testProject.id,
      prompt: "a cat",
      model: "gpt-image-2",
      quality: "medium",
    });

    it("rejects non-auto request without width/height", async () => {
      const { app } = createTestApp();
      const res = await requestGenerate(app, {
        ...gpt2Base(),
        aspectRatio: "1:1",
        // no width/height
      });

      expect(res.status).toBe(400);
    });

    it("accepts auto aspect ratio without width/height", async () => {
      const { app } = createTestApp();
      const res = await requestGenerate(app, {
        ...gpt2Base(),
        aspectRatio: "auto",
        numberOfImages: 1,
      });

      expect(res.status).toBe(201);
      const json: any = await res.json();
      expect(json.data.task.requestPayload.payload).toMatchObject({ aspectRatio: "auto" });
      expect(json.data.task.requestPayload.payload.width).toBeUndefined();
      expect(json.data.task.requestPayload.payload.height).toBeUndefined();
    });

    it("rejects non-multiple-of-16 width", async () => {
      const { app } = createTestApp();
      const res = await requestGenerate(app, {
        ...gpt2Base(),
        width: 1000,
        height: 1024,
      });

      expect(res.status).toBe(400);
      const json: any = await res.json();
      expect(json.error.message).toBe("errors.gptImage2.multipleOf16");
    });

    it("rejects aspect ratio > 3:1", async () => {
      const { app } = createTestApp();
      const res = await requestGenerate(app, {
        ...gpt2Base(),
        width: 3072,
        height: 960,
      });

      expect(res.status).toBe(400);
      const json: any = await res.json();
      expect(json.error.message).toBe("errors.gptImage2.maxRatio");
    });

    it("accepts preset aspect ratio with gpt-image-2 custom dimensions", async () => {
      const { app } = createTestApp();
      const res = await requestGenerate(app, {
        ...gpt2Base(),
        aspectRatio: "1:1",
        quality: "high",
        width: 864,
        height: 1536,
        numberOfImages: 1,
      });
      expect(res.status).toBe(201);
      const json: any = await res.json();
      expect(json.data.task.provider).toBe("apimart");
      expect(json.data.task.creditsReserved).toBe(24); // high @ 864×1536 rounds to 1,572,864 px bucket
      expect(json.data.task.requestPayload.payload).toMatchObject({ aspectRatio: "9:16" });
    });
  });
});
