import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { generationTasks } from "../../db/schema";
import { createTestProject, createTestUser } from "../../test/setup";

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
  it("returns only requested task ids owned by the current user", async () => {
    const db = getDb();
    currentSessionUserId = `generation-status-test-user-${randomUUID()}`;
    const testUser = await createTestUser({
      id: currentSessionUserId,
      balanceMicroUsd: 10_000_000,
    });
    const otherUser = await createTestUser({ balanceMicroUsd: 10_000_000 });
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
        provider: "fal",
        providerModel: "veo-3.1-fast-generate-preview",
        reservedMicroUsd: 200,
        reservationStatus: "reserved",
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
        reservedMicroUsd: 50,
        reservationStatus: "reserved",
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
        executionEngine: "cloudflare_workflow",
        workflowInstanceId: requestedQueuedId,
        idempotencyKey: `status:${requestedQueuedId}`,
        executionPhase: "waiting_lane",
        stateVersion: 3,
        priority: 8,
        requestPayload: {
          prompt: "requested-queued",
          model: "nano-banana-2",
          projectId: testProject.id,
        },
        provider: "fal",
        providerModel: "nano-banana-2",
        reservedMicroUsd: 50,
        reservationStatus: "reserved",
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
        provider: "fal",
        providerModel: "veo-3.1-fast-generate-preview",
        reservedMicroUsd: 200,
        reservationStatus: "consumed",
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
        reservedMicroUsd: 50,
        reservationStatus: "reserved",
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
        reservedMicroUsd: 50,
        reservationStatus: "reserved",
        attemptCount: 0,
        createdAt: new Date("2026-03-22T00:00:04.000Z"),
        updatedAt: new Date("2026-03-22T00:00:04.000Z"),
      },
    ]);

    const app = createTestApp();
    const lightweightRes = await app.request("/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        taskIds: [requestedQueuedId, requestedSucceededId, foreignRequestedId],
      }),
    });

    expect(lightweightRes.status).toBe(200);

    const lightweightJson: any = await lightweightRes.json();
    expect(lightweightJson.success).toBe(true);
    expect(lightweightJson.data.tasks).toHaveLength(2);

    const requestedQueued = lightweightJson.data.tasks.find(
      (task: any) => task.id === requestedQueuedId,
    );
    const requestedSucceeded = lightweightJson.data.tasks.find(
      (task: any) => task.id === requestedSucceededId,
    );

    expect(requestedQueued).toMatchObject({
      id: requestedQueuedId,
      status: "queued",
      executionEngine: "cloudflare_workflow",
      executionPhase: "waiting_lane",
      stateVersion: 3,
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

    expect(lightweightJson.data.tasks.some((task: any) => task.id === unrequestedQueuedId)).toBe(
      false,
    );
    expect(lightweightJson.data.tasks.some((task: any) => task.id === foreignRequestedId)).toBe(
      false,
    );

    const fullRes = await app.request("/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        taskIds: [requestedQueuedId],
        includePayload: true,
      }),
    });

    expect(fullRes.status).toBe(200);

    const fullJson: any = await fullRes.json();
    expect(fullJson.success).toBe(true);
    expect(fullJson.data.tasks).toHaveLength(1);
    expect(fullJson.data.tasks[0]).toMatchObject({
      id: requestedQueuedId,
      requestPayload: {
        prompt: "requested-queued",
        model: "nano-banana-2",
        projectId: testProject.id,
      },
      queuePosition: null,
      etaSeconds: null,
    });
  });

  it("omits invalid legacy zero dimensions from completed task results", async () => {
    const db = getDb();
    currentSessionUserId = `generation-status-test-user-${randomUUID()}`;
    const testUser = await createTestUser({
      id: currentSessionUserId,
      balanceMicroUsd: 10_000_000,
    });
    const testProject = await createTestProject(testUser.id);
    const taskId = randomUUID();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: testProject.id,
      userId: testUser.id,
      type: "image_generate",
      status: "succeeded",
      priority: 0,
      requestPayload: {
        operation: "upscale",
        payload: {
          projectId: testProject.id,
          imageData: "https://img.berryon.ai/source.png",
          upscaleFactor: "x2",
        },
      },
      provider: "fal",
      providerModel: "fal-ai/seedvr/upscale/image",
      reservedMicroUsd: 5,
      reservationStatus: "consumed",
      attemptCount: 1,
      results: [
        {
          mediaId: randomUUID(),
          url: "https://img.berryon.ai/upscaled.png",
          mediaType: "image",
          width: 0,
          height: 0,
        },
      ],
      finishedAt: new Date("2026-03-22T00:00:02.000Z"),
      createdAt: new Date("2026-03-22T00:00:00.000Z"),
      updatedAt: new Date("2026-03-22T00:00:02.000Z"),
    });

    const app = createTestApp();
    for (const includePayload of [false, true]) {
      const response = await app.request("/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskIds: [taskId], includePayload }),
      });

      expect(response.status).toBe(200);
      const json: any = await response.json();
      expect(json.data.tasks[0].results[0]).toEqual({
        mediaId: expect.any(String),
        url: "https://img.berryon.ai/upscaled.png",
        coverUrl: "https://img.berryon.ai/upscaled.png",
        mediaType: "image",
      });
    }
  });

  it("returns lifecycle fields from lightweight status but omits payload and the cancel marker", async () => {
    const db = getDb();
    currentSessionUserId = `generation-status-contract-${randomUUID()}`;
    const testUser = await createTestUser({
      id: currentSessionUserId,
      balanceMicroUsd: 10_000_000,
    });
    const project = await createTestProject(testUser.id);
    const failedId = randomUUID();
    const cancellingId = randomUUID();
    const startedAt = new Date("2026-10-22T11:59:00.000Z");
    const finishedAt = new Date("2026-10-22T12:00:00.000Z");
    const cancellationRequestedAt = new Date("2026-10-22T12:05:00.000Z");

    await db.insert(generationTasks).values([
      {
        id: failedId,
        projectId: project.id,
        userId: testUser.id,
        type: "image_generate",
        status: "failed",
        priority: 0,
        requestPayload: {
          prompt: "lifecycle-failed",
          model: "nano-banana-2",
          projectId: project.id,
        },
        provider: "fal",
        providerModel: "nano-banana-2",
        reservedMicroUsd: 50,
        reservationStatus: "refunded",
        attemptCount: 1,
        errorCode: "PROVIDER_EXECUTION_FAILED",
        errorMessage: "provider exploded",
        executionEngine: "cloudflare_workflow",
        idempotencyKey: `lifecycle-status:${failedId}`,
        workflowInstanceId: failedId,
        stateVersion: 2,
        startedAt,
        finishedAt,
        createdAt: startedAt,
        updatedAt: finishedAt,
      },
      {
        id: cancellingId,
        projectId: project.id,
        userId: testUser.id,
        type: "image_generate",
        status: "running",
        priority: 0,
        requestPayload: {
          prompt: "lifecycle-cancelling",
          model: "nano-banana-2",
          projectId: project.id,
        },
        provider: "fal",
        providerModel: "nano-banana-2",
        reservedMicroUsd: 50,
        reservationStatus: "reserved",
        attemptCount: 1,
        executionEngine: "cloudflare_workflow",
        idempotencyKey: `lifecycle-status:${cancellingId}`,
        workflowInstanceId: cancellingId,
        executionPhase: "waiting_provider",
        cancellationRequestedAt,
        stateVersion: 3,
        startedAt,
        createdAt: finishedAt,
        updatedAt: cancellationRequestedAt,
      },
    ]);

    const app = createTestApp();
    const lightweightResponse = await app.request("/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskIds: [failedId, cancellingId], includePayload: false }),
    });

    expect(lightweightResponse.status).toBe(200);
    const lightweightJson: any = await lightweightResponse.json();
    const failed = lightweightJson.data.tasks.find((task: any) => task.id === failedId);
    const cancelling = lightweightJson.data.tasks.find((task: any) => task.id === cancellingId);

    // GN10: failure classification stays on the lightweight poll that the canvas runs every tick.
    expect(failed).toMatchObject({
      status: "failed",
      errorCode: "PROVIDER_EXECUTION_FAILED",
      // Diagnostic text can quote a provider; the client renders errorCode instead.
      errorMessage: null,
      results: null,
      reservationStatus: "refunded",
      executionEngine: "cloudflare_workflow",
      executionPhase: null,
      stateVersion: 2,
    });
    // GN11: a pending cancel is visible as a running task; the marker itself is not in this payload.
    expect(cancelling).toMatchObject({
      status: "running",
      executionPhase: "waiting_provider",
      stateVersion: 3,
    });

    // The lightweight update contract intentionally drops both the full request payload and the
    // cancel marker, so the canvas must keep the "cancelling" marker in its own persisted run.
    expect(failed).not.toHaveProperty("requestPayload");
    expect(cancelling).not.toHaveProperty("requestPayload");
    expect(cancelling).not.toHaveProperty("cancellationRequestedAt");

    const fullResponse = await app.request("/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskIds: [cancellingId], includePayload: true }),
    });

    expect(fullResponse.status).toBe(200);
    const fullJson: any = await fullResponse.json();
    expect(fullJson.data.tasks[0]).toMatchObject({
      id: cancellingId,
      requestPayload: {
        prompt: "lifecycle-cancelling",
        model: "nano-banana-2",
        projectId: project.id,
      },
      cancellationRequestedAt: cancellationRequestedAt.toISOString(),
    });
  });
});
