/**
 * AI Image Generation Route Tests
 */

import { randomUUID } from "node:crypto";
import { getPlanEntitlements, quoteImageCredits } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { creditRecords, generationTasks, user } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices, type MockAIService, type MockR2Service } from "../../test/mocks";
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

const TODAY_LOCAL = new Date().toISOString().slice(0, 10);
const CURRENT_MONTH_START = `${TODAY_LOCAL.slice(0, 7)}-01`;

function createTestApp(overrides?: { aiService?: MockAIService; r2Service?: MockR2Service }) {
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

async function activateProPlan(userId: string) {
  await getDb()
    .update(user)
    .set({
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionGrantedAt: CURRENT_MONTH_START,
    })
    .where(eq(user.id, userId));
}

describe("AI Image Generation Route", () => {
  let testUser: { id: string; credits: number };
  let testProject: { id: string };

  beforeEach(async () => {
    currentSessionUserId = `generate-test-user-${randomUUID()}`;
    testUser = await createTestUser({
      id: currentSessionUserId,
      credits: 1000,
      dailyGrantedAt: TODAY_LOCAL,
    });
    testProject = await createTestProject(testUser.id);
  });

  describe("POST /generate", () => {
    it.each(["pussy", "ＮＡＫＥＤ", "裸体", "习近平画像"])(
      "rejects a direct authenticated HTTP request containing %s",
      async (prompt) => {
        const { app } = createTestApp();
        const response = await requestGenerate(app, {
          projectId: testProject.id,
          prompt,
          model: "seedream-5-pro",
          aspectRatio: "1:1",
          imageSize: "2K",
        });
        expect(response.status).toBe(403);
        expect(await response.json()).toMatchObject({
          success: false,
          error: { code: "GENERATION_CONTENT_BLOCKED", message: "Not allowed" },
        });
        expect(await getDb().select().from(generationTasks)).toHaveLength(0);
        expect(await getDb().select().from(creditRecords)).toHaveLength(0);
      },
    );

    it("returns a queued image generation task instead of a completed image", async () => {
      const { app, aiService, r2Service } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "a queued cat",
        model: "nano-banana-2",
        aspectRatio: "1:1",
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

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "reserve credits for image",
        model: "nano-banana-2",
        imageSize: "1K",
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

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "too expensive",
        model: "nano-banana-2",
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

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "fal-backed prompt",
        model: "nano-banana-2",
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
      const freeActiveTaskLimit = getPlanEntitlements("free").maxActiveGenerationTasks;
      await seedActiveTasks(testProject.id, testUser.id, freeActiveTaskLimit);
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "one too many",
        model: "nano-banana-2",
      });

      expect(res.status).toBe(429);

      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("ACTIVE_GENERATION_LIMIT_REACHED");
      expect(json.error.details).toEqual({
        limit: freeActiveTaskLimit,
        activeCount: freeActiveTaskLimit,
        upgradeAvailable: true,
      });
      expect(json.error.message).toContain("Queued and running generations both count");

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(freeActiveTaskLimit);

      const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(updatedUser.credits).toBe(1000);
    });

    it.each(["nano-banana-pro", "flux-2-pro"] as const)(
      "lets a free user queue %s and reserves the quoted credits",
      async (model) => {
        const quote = quoteImageCredits({
          modelId: model,
          aspectRatio: "1:1",
          imageSize: "1K",
        });
        const { app } = createTestApp();

        const res = await requestGenerate(app, {
          projectId: testProject.id,
          prompt: "premium model",
          model,
          aspectRatio: "1:1",
          imageSize: "1K",
        });

        expect(res.status).toBe(201);
        const json: any = await res.json();
        expect(json.success).toBe(true);
        expect(json.error).toBeUndefined();
        expect(json.data.task).toMatchObject({
          providerModel: model,
          creditsReserved: quote.finalCredits,
          creditsReservationStatus: "reserved",
        });

        const db = getDb();
        const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
        expect(updatedUser.credits).toBe(1000 - quote.finalCredits);
        const records = await db
          .select()
          .from(creditRecords)
          .where(eq(creditRecords.userId, testUser.id));
        expect(records).toHaveLength(1);
        expect(records[0].amount).toBe(-quote.finalCredits);
        expect(records[0].type).toBe("generation");
      },
    );

    it("rejects unsupported image sizes for the selected model", async () => {
      await activateProPlan(testUser.id);
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "unsupported size",
        model: "nano-banana-pro",
        imageSize: "0.5K",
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
      await activateProPlan(testUser.id);
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "unsupported ratio",
        model: "nano-banana-pro",
        aspectRatio: "auto",
      });

      expect(res.status).toBe(400);

      const json: any = await res.json();
      expect(json.success).toBe(false);
    });
  });

  describe("POST /generate — gpt-image-1.5", () => {
    it("rejects missing quality for gpt-image-1.5", async () => {
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "a cat",
        model: "gpt-image-1.5",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
        // no quality
      });

      expect(res.status).toBe(400);
    });

    it("rejects unsupported aspect ratio for gpt-image-1.5", async () => {
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "a cat",
        model: "gpt-image-1.5",
        aspectRatio: "16:9", // not in supportedAspectRatios
        imageSize: "1K",
        numberOfImages: 1,
        quality: "medium",
      });

      expect(res.status).toBe(400);
    });

    it("reserves matrix credits for gpt-image-1.5 high@3:2 × 2 = 56", async () => {
      await activateProPlan(testUser.id);
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "a cat",
        model: "gpt-image-1.5",
        aspectRatio: "3:2",
        imageSize: "1K",
        numberOfImages: 2,
        quality: "high",
      });

      expect(res.status).toBe(201);
      const json: any = await res.json();
      expect(json.data.task.creditsReserved).toBe(56); // high@3:2 = 28, × 2 = 56
      expect(json.data.task.provider).toBe("apimart");
      expect(json.data.task.providerModel).toBe("gpt-image-1.5");
    });

    it("silently ignores quality on non-supportsQuality models", async () => {
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "a cat",
        model: "nano-banana-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
        quality: "high", // must be ignored, not forwarded
      });

      expect(res.status).toBe(201);
    });
  });

  describe("POST /generate — animated GIF", () => {
    it("queues an animated GIF task with its frame options and GIF credits", async () => {
      const { app } = createTestApp();
      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "a looping paper boat",
        model: "gpt-image-2.6-flare",
        quality: "medium",
        aspectRatio: "1:1",
        width: 640,
        height: 640,
        outputFormat: "gif",
        frameCount: 16,
        frameDurationMs: 100,
      });

      expect(res.status).toBe(201);
      const json: any = await res.json();
      expect(json.data.task).toMatchObject({ providerModel: "gpt-image-2.6-flare" });
      expect(json.data.task.requestPayload.payload).toMatchObject({
        outputFormat: "gif",
        frameCount: 16,
        frameDurationMs: 100,
        width: 640,
        height: 640,
      });
      // medium 640x640 = 6 credits x ceil(16/9) = 12
      expect(json.data.task.creditsReserved).toBe(12);
    });

    it("rejects GIF edits and GIF on non-gif models", async () => {
      const { app } = createTestApp();
      const base = {
        projectId: testProject.id,
        prompt: "a looping paper boat",
        quality: "medium",
        aspectRatio: "1:1",
        width: 640,
        height: 640,
        outputFormat: "gif",
        frameCount: 16,
        frameDurationMs: 100,
      };

      expect(
        (
          await requestGenerate(app, {
            ...base,
            model: "gpt-image-2.5-flare",
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await requestGenerate(app, {
            ...base,
            model: "gpt-image-2.6-flare",
            referenceImages: ["https://img.berryon.art/reference.png"],
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await requestGenerate(app, {
            ...base,
            model: "gpt-image-2.6-flare",
            width: 1024,
            height: 1024,
          })
        ).status,
      ).toBe(400);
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

    it("allows free users to queue gpt-image-2 outside the premium blacklist", async () => {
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
      await activateProPlan(testUser.id);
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
