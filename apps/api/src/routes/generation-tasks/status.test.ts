import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { generationTasks } from "../../db/schema";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

let currentSessionUserId = `generation-status-test-user-${randomUUID()}`;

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

import statusRoute from "./status";

function createTestApp() {
  const app = new Hono();
  app.route("/status", statusRoute);
  return app;
}

describe("generation-tasks status route", () => {
  beforeEach(async () => {
    await cleanupDatabase();
  });

  it("returns only requested task ids owned by the current user", async () => {
    const db = getDb();
    currentSessionUserId = `generation-status-test-user-${randomUUID()}`;
    const testUser = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const otherUser = await createTestUser({ credits: 1000 });
    const testProject = await createTestProject(testUser.id);
    const otherProject = await createTestProject(otherUser.id);

    const globalQueuedAheadId = randomUUID();
    const queuedAheadId = randomUUID();
    const requestedQueuedId = randomUUID();
    const requestedSucceededId = randomUUID();
    const unrequestedQueuedId = randomUUID();
    const foreignRequestedId = randomUUID();

    await db.insert(generationTasks).values([
      {
        id: globalQueuedAheadId,
        projectId: otherProject.id,
        userId: otherUser.id,
        type: "video_generate",
        status: "queued",
        priority: 0,
        requestPayload: {
          prompt: "global-ahead",
          model: "veo-3.1-fast-generate-preview",
          projectId: otherProject.id,
        },
        provider: "vertex",
        providerModel: "veo-3.1-fast-generate-preview",
        creditsReserved: 200,
        creditsReservationStatus: "reserved",
        attemptCount: 0,
        createdAt: new Date("2026-03-21T23:59:59.000Z"),
        updatedAt: new Date("2026-03-21T23:59:59.000Z"),
      },
      {
        id: queuedAheadId,
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "queued",
        priority: 4,
        requestPayload: { prompt: "ahead", model: "nano-banana-2", projectId: testProject.id },
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReserved: 50,
        creditsReservationStatus: "reserved",
        attemptCount: 0,
        createdAt: new Date("2026-03-22T00:00:00.000Z"),
        updatedAt: new Date("2026-03-22T00:00:00.000Z"),
      },
      {
        id: requestedQueuedId,
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "queued",
        priority: 8,
        requestPayload: {
          prompt: "requested-queued",
          model: "nano-banana-2",
          projectId: testProject.id,
        },
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReserved: 50,
        creditsReservationStatus: "reserved",
        attemptCount: 0,
        createdAt: new Date("2026-03-22T00:00:01.000Z"),
        updatedAt: new Date("2026-03-22T00:00:01.000Z"),
      },
      {
        id: requestedSucceededId,
        projectId: testProject.id,
        userId: testUser.id,
        type: "video_generate",
        status: "succeeded",
        priority: 0,
        requestPayload: {
          prompt: "requested-succeeded",
          model: "veo-3.1-fast-generate-preview",
          projectId: testProject.id,
        },
        provider: "vertex",
        providerModel: "veo-3.1-fast-generate-preview",
        creditsReserved: 200,
        creditsReservationStatus: "consumed",
        attemptCount: 1,
        finishedAt: new Date("2026-03-22T00:00:02.000Z"),
        createdAt: new Date("2026-03-22T00:00:02.000Z"),
        updatedAt: new Date("2026-03-22T00:00:02.000Z"),
      },
      {
        id: unrequestedQueuedId,
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "queued",
        priority: 6,
        requestPayload: {
          prompt: "unrequested",
          model: "nano-banana-2",
          projectId: testProject.id,
        },
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReserved: 50,
        creditsReservationStatus: "reserved",
        attemptCount: 0,
        createdAt: new Date("2026-03-22T00:00:03.000Z"),
        updatedAt: new Date("2026-03-22T00:00:03.000Z"),
      },
      {
        id: foreignRequestedId,
        projectId: otherProject.id,
        userId: otherUser.id,
        type: "image_generate",
        status: "queued",
        priority: 10,
        requestPayload: { prompt: "foreign", model: "nano-banana-2", projectId: otherProject.id },
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReserved: 50,
        creditsReservationStatus: "reserved",
        attemptCount: 0,
        createdAt: new Date("2026-03-22T00:00:04.000Z"),
        updatedAt: new Date("2026-03-22T00:00:04.000Z"),
      },
    ]);

    const app = createTestApp();
    const res = await app.request("/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        taskIds: [requestedQueuedId, requestedSucceededId, foreignRequestedId],
      }),
    });

    expect(res.status).toBe(200);

    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.tasks).toHaveLength(2);

    const requestedQueued = json.data.tasks.find((task: any) => task.id === requestedQueuedId);
    const requestedSucceeded = json.data.tasks.find(
      (task: any) => task.id === requestedSucceededId,
    );

    expect(requestedQueued).toMatchObject({
      id: requestedQueuedId,
      status: "queued",
      queuePosition: null,
      etaSeconds: null,
    });
    expect(requestedSucceeded).toMatchObject({
      id: requestedSucceededId,
      status: "succeeded",
      queuePosition: null,
      etaSeconds: null,
    });
    expect(requestedQueued).not.toHaveProperty("requestPayload");
    expect(requestedSucceeded).not.toHaveProperty("requestPayload");

    expect(json.data.tasks.some((task: any) => task.id === unrequestedQueuedId)).toBe(false);
    expect(json.data.tasks.some((task: any) => task.id === foreignRequestedId)).toBe(false);
  });
});
