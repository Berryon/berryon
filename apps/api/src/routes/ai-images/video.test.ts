// This suite covers task/route business behavior; resource ownership is exercised in media-upload-service.test.ts.
vi.mock("../../lib/media-resource-access", async (original) => ({
  ...(await original<typeof import("../../lib/media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
  readVerifiedImageDimensions: vi.fn(async () => ({ width: 1, height: 1 })),
}));

/**
 * AI Video Generation Route Tests
 * Tests for POST /api/ai-images/video enqueue behavior
 */

import { randomUUID } from "node:crypto";
import { quoteVideoCredits } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { creditRecords, generationTasks, user } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices, type MockAIService, type MockR2Service } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

let currentSessionUserId = `video-test-user-${randomUUID()}`;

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

import videoRoute from "./video";

const BACKEND_ACTIVE_TASK_LIMIT = 8;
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
  app.route("/video", videoRoute);

  return {
    app,
    aiService: overrides?.aiService ?? aiService,
    r2Service: overrides?.r2Service ?? r2Service,
  };
}

function requestVideo(app: Hono, body: Record<string, unknown>) {
  return app.request("/video", {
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
      type: "video_generate" as const,
      status: "queued" as const,
      priority: 0,
      requestPayload: { prompt: `queued-${index}` },
      provider: "apimart",
      providerModel: "veo-3.1-fast-generate-preview",
      creditsReserved: 200,
      creditsReservationStatus: "reserved" as const,
      attemptCount: 0,
    })),
  );
}

describe("AI Video Generation Route", () => {
  let testUser: { id: string; credits: number };
  let testProject: { id: string };

  beforeEach(async () => {
    currentSessionUserId = `video-test-user-${randomUUID()}`;
    testUser = await createTestUser({
      id: currentSessionUserId,
      credits: 1000,
      dailyGrantedAt: TODAY_LOCAL,
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionGrantedAt: CURRENT_MONTH_START,
    });
    testProject = await createTestProject(testUser.id);
  });

  describe("POST /video", () => {
    it("returns a queued video generation task instead of a completed video", async () => {
      const { app, aiService, r2Service } = createTestApp();

      const res = await requestVideo(app, {
        projectId: testProject.id,
        prompt: "a queued video",
        model: "veo-3.1-fast-generate-preview",
        aspectRatio: "16:9",
        duration: 4,
      });

      expect(res.status).toBe(201);

      const json: any = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.task).toMatchObject({
        projectId: testProject.id,
        userId: testUser.id,
        type: "video_generate",
        status: "queued",
        provider: "apimart",
        providerModel: "veo-3.1-fast-generate-preview",
        creditsReserved: 40,
        creditsReservationStatus: "reserved",
        results: null,
      });

      expect(aiService.getVideoCalls()).toHaveLength(0);
      expect(r2Service.getUploadCalls()).toHaveLength(0);

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, json.data.task.id));
      expect(tasks).toHaveLength(1);
      expect(tasks[0].status).toBe("queued");
    });

    it("reserves credits when the video task is submitted", async () => {
      const { app } = createTestApp();

      const res = await requestVideo(app, {
        projectId: testProject.id,
        prompt: "reserve credits for video",
        model: "veo-3.1-fast-generate-preview",
        aspectRatio: "16:9",
        duration: 4,
      });

      expect(res.status).toBe(201);

      const db = getDb();
      const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
      // veo-3.1-fast @ 4s: 40 credits (video-fast profile)
      expect(updatedUser.credits).toBe(960);

      const records = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.userId, testUser.id));
      expect(records).toHaveLength(1);
      expect(records[0].amount).toBe(-40);
      expect(records[0].type).toBe("video");
    });

    it("queues Happy Horse reference-to-video with 720p pricing and multiple references", async () => {
      const { app, aiService } = createTestApp();

      const res = await requestVideo(app, {
        projectId: testProject.id,
        prompt: "turn these references into a cinematic shot",
        model: "happy-horse",
        aspectRatio: "16:9",
        duration: 5,
        referenceImages: ["https://example.com/ref-1.png", "https://example.com/ref-2.png"],
        resolution: "720p",
      });

      expect(res.status).toBe(201);

      const json: any = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.task).toMatchObject({
        projectId: testProject.id,
        userId: testUser.id,
        type: "video_generate",
        status: "queued",
        provider: "apimart",
        providerModel: "happy-horse",
        creditsReserved: 70,
        creditsReservationStatus: "reserved",
      });

      expect(aiService.getVideoCalls()).toHaveLength(0);

      const db = getDb();
      const [task] = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, json.data.task.id));
      expect(task.requestPayload).toMatchObject({
        projectId: testProject.id,
        prompt: "turn these references into a cinematic shot",
        model: "happy-horse",
        aspectRatio: "16:9",
        duration: 5,
        referenceImages: ["https://example.com/ref-1.png", "https://example.com/ref-2.png"],
        resolution: "720p",
      });

      const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(updatedUser.credits).toBe(930);

      const records = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.userId, testUser.id));
      expect(records).toHaveLength(1);
      expect(records[0].amount).toBe(-70);
      expect(records[0].type).toBe("video");
    });

    it("forwards an explicit audio switch into the queued video task and keeps the default when omitted", async () => {
      const { app, aiService } = createTestApp();
      const db = getDb();

      const silent = await requestVideo(app, {
        projectId: testProject.id,
        prompt: "a quiet forest",
        model: "seedance-2.0",
        aspectRatio: "16:9",
        duration: 4,
        resolution: "720p",
        audio: false,
      });
      expect(silent.status).toBe(201);
      const silentJson: any = await silent.json();
      const [silentTask] = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, silentJson.data.task.id));
      expect(silentTask.requestPayload).toMatchObject({
        model: "seedance-2.0",
        prompt: "a quiet forest",
        audio: false,
      });

      const loud = await requestVideo(app, {
        projectId: testProject.id,
        prompt: "a loud forest",
        model: "seedance-2.0",
        aspectRatio: "16:9",
        duration: 4,
        resolution: "720p",
      });
      expect(loud.status).toBe(201);
      const loudJson: any = await loud.json();
      const [loudTask] = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, loudJson.data.task.id));
      expect(loudTask.requestPayload).not.toHaveProperty("audio");
      expect(aiService.getVideoCalls()).toHaveLength(0);
    });

    it("rejects an explicit audio switch for a video model without audio support", async () => {
      const { app, aiService } = createTestApp();

      for (const audio of [true, false]) {
        const res = await requestVideo(app, {
          projectId: testProject.id,
          prompt: "veo cannot toggle audio",
          model: "veo-3.1-fast-generate-preview",
          aspectRatio: "16:9",
          duration: 4,
          audio,
        });

        expect(res.status).toBe(400);
        const json: any = await res.json();
        expect(json.success).toBe(false);
        expect(json.error.code).toBe("INVALID_VIDEO_PARAMETERS");
        expect(json.error.message).toContain("does not support audio generation");
        expect(json.error.details).toEqual({
          model: "veo-3.1-fast-generate-preview",
          field: "audio",
        });
      }
      expect(aiService.getVideoCalls()).toHaveLength(0);

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(0);
    });

    it("maps insufficient credits to a rejected video submission without a task or reservation", async () => {
      await cleanupDatabase();
      currentSessionUserId = `video-test-user-${randomUUID()}`;
      // veo-3.1-fast @ 4s costs 40 credits — give 20 so reservation fails.
      testUser = await createTestUser({
        id: currentSessionUserId,
        credits: 20,
        dailyGrantedAt: TODAY_LOCAL,
        planTier: "pro",
        subscriptionStatus: "active",
        subscriptionGrantedAt: CURRENT_MONTH_START,
      });
      testProject = await createTestProject(testUser.id);
      const { app } = createTestApp();

      const res = await requestVideo(app, {
        projectId: testProject.id,
        prompt: "too expensive video",
        model: "veo-3.1-fast-generate-preview",
        aspectRatio: "16:9",
        duration: 4,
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

    it.each(["veo-3.1-generate-preview", "seedance-2.0", "seedance-2.5", "kling-v3-pro"] as const)(
      "lets a free user queue %s and reserves the quoted credits",
      async (model) => {
        const db = getDb();
        await db
          .update(user)
          .set({ planTier: "free", subscriptionStatus: "inactive", credits: 1000 })
          .where(eq(user.id, testUser.id));
        const quote = quoteVideoCredits({ modelId: model, duration: 4 });
        const { app } = createTestApp();

        const res = await requestVideo(app, {
          projectId: testProject.id,
          prompt: "free video",
          model,
          aspectRatio: "16:9",
          duration: 4,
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

        const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
        expect(updatedUser.credits).toBe(1000 - quote.finalCredits);
        const records = await db
          .select()
          .from(creditRecords)
          .where(eq(creditRecords.userId, testUser.id));
        expect(records).toHaveLength(1);
        expect(records[0].amount).toBe(-quote.finalCredits);
        expect(records[0].type).toBe("video");
      },
    );

    it("still rejects Seedance 2.5 when a free user does not have enough credits", async () => {
      const db = getDb();
      await db
        .update(user)
        .set({ planTier: "free", subscriptionStatus: "inactive", credits: 1 })
        .where(eq(user.id, testUser.id));
      const { app } = createTestApp();

      const res = await requestVideo(app, {
        projectId: testProject.id,
        prompt: "unaffordable seedance",
        model: "seedance-2.5",
        aspectRatio: "16:9",
        duration: 4,
        resolution: "720p",
      });

      expect(res.status).toBe(402);
      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("INSUFFICIENT_CREDITS");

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
      const [unchangedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(unchangedUser.credits).toBe(1);
    });

    it.each(["seedance-2.0-fast", "veo-3.1-fast-generate-preview"] as const)(
      "allows free users to queue %s outside the premium blacklist",
      async (model) => {
        const db = getDb();
        await db
          .update(user)
          .set({ planTier: "free", subscriptionStatus: "inactive" })
          .where(eq(user.id, testUser.id));
        const { app } = createTestApp();

        const res = await requestVideo(app, {
          projectId: testProject.id,
          prompt: "free fast video",
          model,
          aspectRatio: "16:9",
          duration: 4,
        });

        expect(res.status).toBe(201);
        const json: any = await res.json();
        expect(json.success).toBe(true);
        expect(json.data.task.providerModel).toBe(model);
      },
    );

    it("rejects queueing video when the selected model provider is unavailable", async () => {
      const { app, aiService } = createTestApp();
      (aiService as MockAIService).setProviderConfigured("apimart", false);

      const res = await requestVideo(app, {
        projectId: testProject.id,
        prompt: "apimart-backed video",
        model: "veo-3.1-fast-generate-preview",
        aspectRatio: "16:9",
        duration: 4,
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

    it("rejects video submissions when the user is already at the backend active task limit", async () => {
      await seedActiveTasks(testProject.id, testUser.id, BACKEND_ACTIVE_TASK_LIMIT);
      const { app } = createTestApp();

      const res = await requestVideo(app, {
        projectId: testProject.id,
        prompt: "too many active videos",
        model: "veo-3.1-fast-generate-preview",
        aspectRatio: "16:9",
        duration: 4,
      });

      expect(res.status).toBe(429);

      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("ACTIVE_GENERATION_LIMIT_REACHED");
      expect(json.error.details).toEqual({
        limit: BACKEND_ACTIVE_TASK_LIMIT,
        activeCount: BACKEND_ACTIVE_TASK_LIMIT,
        upgradeAvailable: true,
      });
      expect(json.error.message).toContain("Queued and running generations both count");

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(BACKEND_ACTIVE_TASK_LIMIT);

      const records = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.userId, testUser.id));
      expect(records).toHaveLength(0);
    });

    it("rejects unsupported durations for the selected video model", async () => {
      const { app } = createTestApp();

      const res = await requestVideo(app, {
        projectId: testProject.id,
        prompt: "unsupported duration",
        model: "veo-3.1-fast-generate-preview",
        aspectRatio: "16:9",
        duration: 5,
      });

      expect(res.status).toBe(400);

      const json: any = await res.json();
      expect(json.success).toBe(false);
    });

    it("rejects unsupported aspect ratios for the selected video model", async () => {
      const { app } = createTestApp();

      const res = await requestVideo(app, {
        projectId: testProject.id,
        prompt: "unsupported ratio",
        model: "veo-3.1-fast-generate-preview",
        aspectRatio: "1:1",
        duration: 4,
      });

      expect(res.status).toBe(400);

      const json: any = await res.json();
      expect(json.success).toBe(false);
    });

    it("rejects multiple reference images for video models without R2V support", async () => {
      const { app } = createTestApp();

      const res = await requestVideo(app, {
        projectId: testProject.id,
        prompt: "unsupported multi reference",
        model: "kling-v3-pro",
        aspectRatio: "16:9",
        duration: 5,
        referenceImages: ["https://example.com/ref-1.png", "https://example.com/ref-2.png"],
      });

      expect(res.status).toBe(400);

      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.message).toContain("supports at most 1 reference images");

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(0);
    });

    it("rejects Happy Horse video submissions with more than nine reference images", async () => {
      const { app } = createTestApp();

      const res = await requestVideo(app, {
        projectId: testProject.id,
        prompt: "too many references",
        model: "happy-horse",
        aspectRatio: "16:9",
        duration: 5,
        referenceImages: Array.from(
          { length: 10 },
          (_, index) => `https://example.com/ref-${index}.png`,
        ),
        resolution: "720p",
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
  });
});
