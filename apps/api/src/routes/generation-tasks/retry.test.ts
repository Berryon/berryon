import { randomUUID } from "node:crypto";
import { BERRYON_ACCOUNT_LIMITS } from "@repo/shared";
import { desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { agentMessages, balanceLedger, generationTasks, user } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices, type MockAIService, type MockR2Service } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";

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
  it("clones a failed task into a fresh queued task after balance checks", async () => {
    const db = getDb();
    currentSessionUserId = `generation-retry-test-user-${randomUUID()}`;
    const testUser = await createTestUser({
      id: currentSessionUserId,
      balanceMicroUsd: 10_000_000,
      planTier: "starter",
      subscriptionStatus: "active",
    });
    const otherUser = await createTestUser({ balanceMicroUsd: 10_000_000 });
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
        reservedMicroUsd: 480_000,
        reservationStatus: "reserved",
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
        reservedMicroUsd: 18_000,
        reservationStatus: "refunded",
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
        reservedMicroUsd: 18_000,
        reservationStatus: "reserved",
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
        reservedMicroUsd: 18_000,
        reservationStatus: "refunded",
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
      reservedMicroUsd: 18_000,
      reservationStatus: "reserved",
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
    expect(updatedUser.balanceMicroUsd).toBe(9_982_000);

    const [reservationRecord] = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, testUser.id))
      .orderBy(desc(balanceLedger.createdAt))
      .limit(1);
    expect(reservationRecord.amountMicroUsd).toBe(-18_000);
    expect(reservationRecord.metadata).toMatchObject({ taskId: retriedTask.id });
  });

  it("fails atomically when a later retry in the batch would exceed the balance", async () => {
    const db = getDb();
    currentSessionUserId = `generation-retry-test-user-${randomUUID()}`;
    // Retry needs 8 (image @ 1K) + 32 (veo-3.1-fast @ 4s) = 40;
    // give 20 so reservation fails.
    const testUser = await createTestUser({
      id: currentSessionUserId,
      balanceMicroUsd: 200_000,
      planTier: "pro",
      subscriptionStatus: "active",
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
        reservedMicroUsd: 18_000,
        reservationStatus: "refunded",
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
        reservedMicroUsd: 480_000,
        reservationStatus: "refunded",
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
    expect(json.error.code).toBe("INSUFFICIENT_BALANCE");

    const tasks = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.userId, testUser.id));
    expect(tasks).toHaveLength(2);
    expect(tasks.every((task) => task.status === "failed")).toBe(true);

    const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
    expect(updatedUser.balanceMicroUsd).toBe(200_000);

    const records = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, testUser.id));
    expect(records).toHaveLength(0);
  });

  it("returns structured active-limit details when a retry batch cannot fit", async () => {
    const db = getDb();
    currentSessionUserId = `generation-retry-test-user-${randomUUID()}`;
    const testUser = await createTestUser({
      id: currentSessionUserId,
      balanceMicroUsd: 10_000_000,
    });
    const testProject = await createTestProject(testUser.id);
    const limit = BERRYON_ACCOUNT_LIMITS.maxActiveGenerationTasks;
    const activeTaskIds = Array.from({ length: limit - 1 }, () => randomUUID());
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
      ...activeTaskIds.map((id) => ({
        id,
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate" as const,
        status: "queued" as const,
        requestPayload,
        provider: "fal",
        providerModel: "nano-banana-2",
      })),
      ...failedTaskIds.map((id) => ({
        id,
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate" as const,
        status: "failed" as const,
        requestPayload,
        provider: "fal",
        providerModel: "nano-banana-2",
        reservedMicroUsd: 18_000,
        reservationStatus: "refunded" as const,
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
    expect(json.error).toMatchObject({
      code: "ACTIVE_GENERATION_LIMIT_REACHED",
      details: { limit, activeCount: limit - 1, requestedCount: 2 },
    });
    expect(json.error.details).not.toHaveProperty("upgradeAvailable");

    const tasks = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.userId, testUser.id));
    expect(tasks).toHaveLength(limit + 1);
    expect(tasks.filter((task) => task.status === "queued")).toHaveLength(limit - 1);

    const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
    expect(updatedUser.balanceMicroUsd).toBe(10_000_000);
  });
});
