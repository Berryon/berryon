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
import { quoteVideoMicroUsd } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { balanceLedger, generationTasks, user } from "../../db/schema";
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

function requestVideo(app: Hono, body: Record<string, unknown>, key?: string) {
  return app.request("/video", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(key && { "Idempotency-Key": key }) },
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
      reservedMicroUsd: 200,
      reservationStatus: "reserved" as const,
      attemptCount: 0,
    })),
  );
}

describe("AI Video Generation Route", () => {
  let testUser: { id: string; balanceMicroUsd: number };
  let testProject: { id: string };

  beforeEach(async () => {
    currentSessionUserId = `video-test-user-${randomUUID()}`;
    testUser = await createTestUser({
      id: currentSessionUserId,
      balanceMicroUsd: 10_000_000,
      planTier: "pro",
      subscriptionStatus: "active",
    });
    testProject = await createTestProject(testUser.id);
  });

  describe("POST /video", () => {
    it("rejects a stale approval before creating a task or reserving credits, but accepts a lower live price", async () => {
      const { app } = createTestApp();
      const input = {
        projectId: testProject.id,
        prompt: "quoted video",
        model: "veo-3.1-fast-generate-preview",
        duration: 4,
      };
      const db = getDb();
      const denied = await requestVideo(app, { ...input, approvedMicroUsd: 479_999 });
      expect(denied.status).toBe(409);
      expect(await denied.json()).toMatchObject({
        success: false,
        error: { code: "QUOTE_CHANGED", details: { microUsd: 480_000 } },
      });
      expect(
        await db.select().from(generationTasks).where(eq(generationTasks.userId, testUser.id)),
      ).toHaveLength(0);
      expect(
        await db.select().from(balanceLedger).where(eq(balanceLedger.userId, testUser.id)),
      ).toHaveLength(0);
      expect(
        (await db.select().from(user).where(eq(user.id, testUser.id)))[0]?.balanceMicroUsd,
      ).toBe(testUser.balanceMicroUsd);
      const allowed = await requestVideo(app, { ...input, approvedMicroUsd: 480_001 });
      expect(allowed.status).toBe(201);
      expect(await allowed.json()).toMatchObject({ data: { task: { reservedMicroUsd: 480_000 } } });
    });

    it("includes HappyWan reference seconds in the cap and accepts the same key after a requote", async () => {
      const { app } = createTestApp();
      const input = {
        projectId: testProject.id,
        prompt: "move",
        model: "happywan",
        duration: 2,
        resolution: "480p",
        aspectRatio: "16:9",
        videoInputMode: "reference",
        referenceVideos: ["https://img.berryon.ai/reference.mp4"],
        referenceVideoSeconds: [2],
      };
      const key = randomUUID();
      const denied = await requestVideo(app, { ...input, approvedMicroUsd: 120_000 }, key);
      expect(denied.status).toBe(409);
      expect(await denied.json()).toMatchObject({
        error: { code: "QUOTE_CHANGED", details: { microUsd: 240_000 } },
      });
      const db = getDb();
      expect(await db.select().from(generationTasks)).toHaveLength(0);
      expect(await db.select().from(balanceLedger)).toHaveLength(0);
      const confirmed = { ...input, approvedMicroUsd: 240_000 };
      expect((await requestVideo(app, confirmed, key)).status).toBe(201);
      expect((await requestVideo(app, confirmed, key)).status).toBe(201);
      expect(await db.select().from(generationTasks)).toMatchObject([
        { idempotencyKey: key, reservedMicroUsd: 240_000 },
      ]);
      expect(await db.select().from(balanceLedger)).toHaveLength(1);
    });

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
        reservedMicroUsd: 480_000,
        reservationStatus: "reserved",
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

    it("reserves the list price plus the usage margin when the video task is submitted", async () => {
      const { app } = createTestApp();

      const res = await requestVideo(app, {
        projectId: testProject.id,
        prompt: "reserve the price for video",
        model: "veo-3.1-fast-generate-preview",
        aspectRatio: "16:9",
        duration: 4,
      });

      expect(res.status).toBe(201);

      const db = getDb();
      const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
      // veo-3.1-fast @ 4s: $0.10/s list price
      expect(updatedUser.balanceMicroUsd).toBe(9_520_000);

      const records = await db
        .select()
        .from(balanceLedger)
        .where(eq(balanceLedger.userId, testUser.id));
      expect(records).toHaveLength(1);
      expect(records[0].amountMicroUsd).toBe(-480_000);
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
        reservedMicroUsd: 840_000,
        reservationStatus: "reserved",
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
      expect(updatedUser.balanceMicroUsd).toBe(9_160_000);

      const records = await db
        .select()
        .from(balanceLedger)
        .where(eq(balanceLedger.userId, testUser.id));
      expect(records).toHaveLength(1);
      expect(records[0].amountMicroUsd).toBe(-840_000);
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

    it("maps an insufficient balance to a rejected video submission without a task or reservation", async () => {
      await cleanupDatabase();
      currentSessionUserId = `video-test-user-${randomUUID()}`;
      // veo-3.1-fast @ 4s costs $0.40; a $0.20 balance makes the reservation fail.
      testUser = await createTestUser({
        id: currentSessionUserId,
        balanceMicroUsd: 200_000,
        planTier: "pro",
        subscriptionStatus: "active",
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
      expect(json.error.code).toBe("INSUFFICIENT_BALANCE");

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(0);

      const records = await db
        .select()
        .from(balanceLedger)
        .where(eq(balanceLedger.userId, testUser.id));
      expect(records).toHaveLength(0);
    });

    it.each(["veo-3.1-generate-preview", "seedance-2.0", "seedance-2.5", "kling-v3-pro"] as const)(
      "lets any user queue %s and reserves the quoted price",
      async (model) => {
        const db = getDb();
        await db
          .update(user)
          .set({ planTier: "free", subscriptionStatus: "inactive", balanceMicroUsd: 10_000_000 })
          .where(eq(user.id, testUser.id));
        const quote = quoteVideoMicroUsd({ modelId: model, duration: 4 });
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
          reservedMicroUsd: quote.microUsd,
          reservationStatus: "reserved",
        });

        const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
        expect(updatedUser.balanceMicroUsd).toBe(10_000_000 - quote.microUsd);
        const records = await db
          .select()
          .from(balanceLedger)
          .where(eq(balanceLedger.userId, testUser.id));
        expect(records).toHaveLength(1);
        expect(records[0].amountMicroUsd).toBe(-quote.microUsd);
        expect(records[0].type).toBe("video");
      },
    );

    it("still rejects Seedance 2.5 when the balance is too low", async () => {
      const db = getDb();
      await db
        .update(user)
        .set({ planTier: "free", subscriptionStatus: "inactive", balanceMicroUsd: 1 })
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
      expect(json.error.code).toBe("INSUFFICIENT_BALANCE");

      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(0);
      const records = await db
        .select()
        .from(balanceLedger)
        .where(eq(balanceLedger.userId, testUser.id));
      expect(records).toHaveLength(0);
      const [unchangedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(unchangedUser.balanceMicroUsd).toBe(1);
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
        .from(balanceLedger)
        .where(eq(balanceLedger.userId, testUser.id));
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
        .from(balanceLedger)
        .where(eq(balanceLedger.userId, testUser.id));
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
