import { randomUUID } from "node:crypto";
import { getPlanEntitlements } from "@repo/shared";
import { desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { agentMessages, creditRecords, generationTasks, user } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices, type MockAIService, type MockR2Service } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

let currentSessionUserId = `generation-retry-test-user-${randomUUID()}`;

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

import retryRoute from "./retry";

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
  app.route("/retry", retryRoute);

  return app;
}

describe("generation-tasks retry route", () => {
  beforeEach(async () => {
    await cleanupDatabase();
  });

  it("clones a failed task into a fresh queued task after credit checks", async () => {
    const db = getDb();
    currentSessionUserId = `generation-retry-test-user-${randomUUID()}`;
    const testUser = await createTestUser({
      id: currentSessionUserId,
      credits: 1000,
      dailyGrantedAt: TODAY_LOCAL,
      planTier: "starter",
      subscriptionStatus: "active",
      subscriptionGrantedAt: CURRENT_MONTH_START,
    });
    const otherUser = await createTestUser({ credits: 1000, dailyGrantedAt: TODAY_LOCAL });
    const testProject = await createTestProject(testUser.id);
    const otherProject = await createTestProject(otherUser.id);

    const globalQueuedAheadId = randomUUID();
    const failedTaskId = randomUUID();
    const queuedTaskId = randomUUID();
    const foreignFailedTaskId = randomUUID();

    const failedRequestPayload = {
      projectId: testProject.id,
      prompt: "retry this image",
      negativePrompt: "low quality",
      aspectRatio: "1:1",
      imageSize: "1K",
      model: "nano-banana-2",
      numberOfImages: 1,
    };

    await db.insert(generationTasks).values([
      {
        id: globalQueuedAheadId,
        projectId: otherProject.id,
        userId: otherUser.id,
        type: "video_generate",
        status: "queued",
        priority: 0,
        requestPayload: {
          projectId: otherProject.id,
          prompt: "global ahead",
          aspectRatio: "16:9",
          model: "veo-3.1-fast-generate-preview",
          duration: 4,
        },
        provider: "fal",
        providerModel: "veo-3.1-fast-generate-preview",
        creditsReserved: 200,
        creditsReservationStatus: "reserved",
        attemptCount: 0,
        createdAt: new Date("2026-03-21T23:59:59.000Z"),
        updatedAt: new Date("2026-03-21T23:59:59.000Z"),
      },
      {
        id: failedTaskId,
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "failed",
        priority: 0,
        requestPayload: failedRequestPayload,
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReserved: 50,
        creditsReservationStatus: "refunded",
        attemptCount: 2,
        errorCode: "PROVIDER_TIMEOUT",
        errorMessage: "provider timeout",
        finishedAt: new Date("2026-03-22T00:00:00.000Z"),
      },
      {
        id: queuedTaskId,
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "queued",
        priority: 7,
        requestPayload: {
          projectId: testProject.id,
          prompt: "still queued",
          aspectRatio: "1:1",
          imageSize: "1K",
          model: "nano-banana-2",
          numberOfImages: 1,
        },
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReserved: 50,
        creditsReservationStatus: "reserved",
        attemptCount: 0,
      },
      {
        id: foreignFailedTaskId,
        projectId: otherProject.id,
        userId: otherUser.id,
        type: "image_generate",
        status: "failed",
        priority: 0,
        requestPayload: {
          projectId: otherProject.id,
          prompt: "foreign failed",
          aspectRatio: "1:1",
          imageSize: "1K",
          model: "nano-banana-2",
          numberOfImages: 1,
        },
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReserved: 50,
        creditsReservationStatus: "refunded",
        attemptCount: 1,
        errorCode: "FOREIGN",
        errorMessage: "foreign failure",
        finishedAt: new Date("2026-03-22T00:00:00.000Z"),
      },
    ]);

    const [message] = await db
      .insert(agentMessages)
      .values({
        userId: testUser.id,
        projectId: testProject.id,
        role: "assistant",
        content: [
          { type: "text", content: "Keep this explanation" },
          {
            type: "generation_task",
            taskId: failedTaskId,
            mediaType: "image",
            status: "failed",
            error: "old failure",
          },
        ],
      })
      .returning();
    const app = createTestApp();
    const res = await app.request("/retry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestId: randomUUID(),
        taskIds: [failedTaskId, queuedTaskId, foreignFailedTaskId],
      }),
    });

    expect(res.status, await res.clone().text()).toBe(201);

    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.tasks).toHaveLength(1);

    const retriedTask = json.data.tasks[0];
    expect(retriedTask).toMatchObject({
      projectId: testProject.id,
      userId: testUser.id,
      type: "image_generate",
      status: "queued",
      requestPayload: failedRequestPayload,
      provider: "apimart",
      providerModel: "nano-banana-2",
      creditsReserved: 12,
      creditsReservationStatus: "reserved",
      attemptCount: 0,
      results: null,
      errorCode: null,
      errorMessage: null,
      queuePosition: 1,
      etaSeconds: 180,
    });
    expect(retriedTask.id).not.toBe(failedTaskId);
    expect(retriedTask.retryOfTaskId).toBe(failedTaskId);
    const [rebound] = await db.select().from(agentMessages).where(eq(agentMessages.id, message.id));
    expect(rebound.content).toEqual([
      { type: "text", content: "Keep this explanation" },
      { type: "generation_task", taskId: retriedTask.id, mediaType: "image", status: "queued" },
    ]);

    const storedTasks = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.userId, testUser.id));
    expect(storedTasks).toHaveLength(3);

    const originalFailedTask = storedTasks.find((task) => task.id === failedTaskId);
    const newQueuedTask = storedTasks.find((task) => task.id === retriedTask.id);
    expect(originalFailedTask).toMatchObject({
      id: failedTaskId,
      status: "failed",
      attemptCount: 2,
      errorCode: "PROVIDER_TIMEOUT",
      errorMessage: "provider timeout",
    });
    expect(newQueuedTask).toMatchObject({
      id: retriedTask.id,
      status: "queued",
      attemptCount: 0,
      providerModel: "nano-banana-2",
    });

    const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
    expect(updatedUser.credits).toBe(988);

    const [reservationRecord] = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, testUser.id))
      .orderBy(desc(creditRecords.createdAt))
      .limit(1);
    expect(reservationRecord.amount).toBe(-12);
    expect(reservationRecord.metadata).toMatchObject({
      taskId: retriedTask.id,
      creditsReservationStatus: "reserved",
    });
  });

  it("fails atomically when a later retry in the batch would exceed credits", async () => {
    const db = getDb();
    currentSessionUserId = `generation-retry-test-user-${randomUUID()}`;
    // Retry needs 8 (image @ 1K) + 32 (veo-3.1-fast @ 4s) = 40;
    // give 20 so reservation fails.
    const testUser = await createTestUser({
      id: currentSessionUserId,
      credits: 20,
      dailyGrantedAt: TODAY_LOCAL,
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionGrantedAt: CURRENT_MONTH_START,
    });
    const testProject = await createTestProject(testUser.id);

    const failedImageTaskId = randomUUID();
    const failedVideoTaskId = randomUUID();

    await db.insert(generationTasks).values([
      {
        id: failedImageTaskId,
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "failed",
        priority: 0,
        requestPayload: {
          projectId: testProject.id,
          prompt: "retry image",
          aspectRatio: "1:1",
          imageSize: "1K",
          model: "nano-banana-2",
          numberOfImages: 1,
        },
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReserved: 50,
        creditsReservationStatus: "refunded",
        attemptCount: 1,
        errorCode: "IMAGE_FAIL",
        errorMessage: "image failed",
        finishedAt: new Date("2026-03-22T00:00:00.000Z"),
      },
      {
        id: failedVideoTaskId,
        projectId: testProject.id,
        userId: testUser.id,
        type: "video_generate",
        status: "failed",
        priority: 0,
        requestPayload: {
          projectId: testProject.id,
          prompt: "retry video",
          aspectRatio: "16:9",
          model: "veo-3.1-fast-generate-preview",
          duration: 4,
        },
        provider: "fal",
        providerModel: "veo-3.1-fast-generate-preview",
        creditsReserved: 200,
        creditsReservationStatus: "refunded",
        attemptCount: 1,
        errorCode: "VIDEO_FAIL",
        errorMessage: "video failed",
        finishedAt: new Date("2026-03-22T00:00:00.000Z"),
      },
    ]);

    const app = createTestApp();
    const res = await app.request("/retry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        taskIds: [failedImageTaskId, failedVideoTaskId],
      }),
    });

    expect(res.status, await res.clone().text()).toBe(402);

    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("INSUFFICIENT_CREDITS");

    const tasks = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.userId, testUser.id));
    expect(tasks).toHaveLength(2);
    expect(tasks.every((task) => task.status === "failed")).toBe(true);

    const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
    expect(updatedUser.credits).toBe(20);

    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, testUser.id));
    expect(records).toHaveLength(0);
  });

  it("returns structured active-limit details when a retry batch cannot fit", async () => {
    const db = getDb();
    currentSessionUserId = `generation-retry-test-user-${randomUUID()}`;
    const testUser = await createTestUser({
      id: currentSessionUserId,
      credits: 1000,
      dailyGrantedAt: TODAY_LOCAL,
    });
    const testProject = await createTestProject(testUser.id);
    const activeTaskId = randomUUID();
    const failedTaskIds = [randomUUID(), randomUUID()];
    const requestPayload = {
      projectId: testProject.id,
      prompt: "retry this image",
      aspectRatio: "1:1",
      imageSize: "1K",
      model: "nano-banana-2",
      numberOfImages: 1,
    };

    await db.insert(generationTasks).values([
      {
        id: activeTaskId,
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "queued",
        requestPayload,
        provider: "fal",
        providerModel: "nano-banana-2",
      },
      ...failedTaskIds.map((id) => ({
        id,
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate" as const,
        status: "failed" as const,
        requestPayload,
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReservationStatus: "refunded" as const,
        errorCode: "PROVIDER_FAILED",
        errorMessage: "provider failed",
        finishedAt: new Date(),
      })),
    ]);

    const app = createTestApp();
    const res = await app.request("/retry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskIds: failedTaskIds }),
    });

    expect(res.status, await res.clone().text()).toBe(429);
    const json: any = await res.json();
    const freeLimit = getPlanEntitlements("free").maxActiveGenerationTasks;
    expect(json.error).toMatchObject({
      code: "ACTIVE_GENERATION_LIMIT_REACHED",
      details: {
        limit: freeLimit,
        activeCount: 1,
        requestedCount: 2,
        upgradeAvailable: true,
      },
    });

    const tasks = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.userId, testUser.id));
    expect(tasks).toHaveLength(3);
    expect(tasks.filter((task) => task.status === "queued")).toHaveLength(1);

    const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
    expect(updatedUser.credits).toBe(1000);
  });
});
