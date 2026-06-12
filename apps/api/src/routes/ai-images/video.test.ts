/**
 * AI Video Generation Route Tests
 * Tests for POST /api/ai-images/video enqueue behavior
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
  app.route("/video", videoRoute);

  return {
    app,
    aiService: overrides?.aiService ?? aiService,
    r2Service: overrides?.r2Service ?? r2Service,
  };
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
    await cleanupDatabase();
    currentSessionUserId = `video-test-user-${randomUUID()}`;
    testUser = await createTestUser({
      id: currentSessionUserId,
      credits: 1000,
      dailyGrantedAt: TODAY_LOCAL,
      membershipTier: "pro",
      membershipStatus: "active",
      subscriptionGrantedAt: CURRENT_MONTH_START,
    });
    testProject = await createTestProject(testUser.id);
  });

  describe("POST /video", () => {
    it("returns a queued video generation task instead of a completed video", async () => {
      const { app, aiService, r2Service } = createTestApp();

      const res = await app.request("/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "a queued video",
          model: "veo-3.1-fast-generate-preview",
          aspectRatio: "16:9",
          duration: 4,
        }),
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
        creditsReserved: 54,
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

      const res = await app.request("/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "reserve credits for video",
          model: "veo-3.1-fast-generate-preview",
          aspectRatio: "16:9",
          duration: 4,
        }),
      });

      expect(res.status).toBe(201);

      const db = getDb();
      const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
      // veo-3.1-fast @ 4s: 54 credits (video-fast profile)
      expect(updatedUser.credits).toBe(946);

      const records = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.userId, testUser.id));
      expect(records).toHaveLength(1);
      expect(records[0].amount).toBe(-54);
      expect(records[0].type).toBe("video");
    });

    it("queues Happy Horse reference-to-video with 720p pricing and multiple references", async () => {
      const { app, aiService } = createTestApp();

      const res = await app.request("/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "turn these references into a cinematic shot",
          model: "happy-horse",
          aspectRatio: "16:9",
          duration: 5,
          referenceImages: ["https://example.com/ref-1.png", "https://example.com/ref-2.png"],
          resolution: "720p",
        }),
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
        creditsReserved: 94,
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
      expect(updatedUser.credits).toBe(906);

      const records = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.userId, testUser.id));
      expect(records).toHaveLength(1);
      expect(records[0].amount).toBe(-94);
      expect(records[0].type).toBe("video");
    });

    it("maps insufficient credits to a rejected video submission without a task or reservation", async () => {
      await cleanupDatabase();
      currentSessionUserId = `video-test-user-${randomUUID()}`;
      // veo-3.1-fast @ 4s costs 40 credits — give 20 so reservation fails.
      testUser = await createTestUser({
        id: currentSessionUserId,
        credits: 20,
        dailyGrantedAt: TODAY_LOCAL,
        membershipTier: "pro",
        membershipStatus: "active",
        subscriptionGrantedAt: CURRENT_MONTH_START,
      });
      testProject = await createTestProject(testUser.id);
      const { app } = createTestApp();

      const res = await app.request("/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "too expensive video",
          model: "veo-3.1-fast-generate-preview",
          aspectRatio: "16:9",
          duration: 4,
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

    it("allows free users to queue video models while subscription gating is paused", async () => {
      const db = getDb();
      await db
        .update(user)
        .set({ membershipTier: "free", membershipStatus: "inactive" })
        .where(eq(user.id, testUser.id));
      const { app } = createTestApp();

      const res = await app.request("/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "free video",
          model: "veo-3.1-fast-generate-preview",
          aspectRatio: "16:9",
          duration: 4,
        }),
      });

      expect(res.status).toBe(201);
      const json: any = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.task).toMatchObject({
        projectId: testProject.id,
        userId: testUser.id,
        type: "video_generate",
        status: "queued",
        providerModel: "veo-3.1-fast-generate-preview",
      });
    });

    it("rejects queueing video when the selected model provider is unavailable", async () => {
      const { app, aiService } = createTestApp();
      (aiService as MockGeminiAIService).setProviderConfigured("apimart", false);

      const res = await app.request("/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "apimart-backed video",
          model: "veo-3.1-fast-generate-preview",
          aspectRatio: "16:9",
          duration: 4,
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

    it("rejects video submissions when the user is already at the backend active task limit", async () => {
      await seedActiveTasks(testProject.id, testUser.id, BACKEND_ACTIVE_TASK_LIMIT);
      const { app } = createTestApp();

      const res = await app.request("/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "too many active videos",
          model: "veo-3.1-fast-generate-preview",
          aspectRatio: "16:9",
          duration: 4,
        }),
      });

      expect(res.status).toBe(429);

      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("LIMIT_REACHED");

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

      const res = await app.request("/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "unsupported duration",
          model: "veo-3.1-fast-generate-preview",
          aspectRatio: "16:9",
          duration: 5,
        }),
      });

      expect(res.status).toBe(400);

      const json: any = await res.json();
      expect(json.success).toBe(false);
    });

    it("rejects unsupported aspect ratios for the selected video model", async () => {
      const { app } = createTestApp();

      const res = await app.request("/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "unsupported ratio",
          model: "veo-3.1-fast-generate-preview",
          aspectRatio: "1:1",
          duration: 4,
        }),
      });

      expect(res.status).toBe(400);

      const json: any = await res.json();
      expect(json.success).toBe(false);
    });

    it("rejects multiple reference images for video models without R2V support", async () => {
      const { app } = createTestApp();

      const res = await app.request("/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "unsupported multi reference",
          model: "kling-v3-pro",
          aspectRatio: "16:9",
          duration: 5,
          referenceImages: ["https://example.com/ref-1.png", "https://example.com/ref-2.png"],
        }),
      });

      expect(res.status).toBe(400);

      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.message).toContain("does not support multiple reference images");

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(0);
    });

    it("rejects Happy Horse video submissions with more than nine reference images", async () => {
      const { app } = createTestApp();

      const res = await app.request("/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
  });
});
