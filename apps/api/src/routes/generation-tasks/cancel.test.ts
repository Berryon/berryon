import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { creditRecords, generationDispatchOutbox, generationTasks, user } from "../../db/schema";
import { createTestProject, createTestUser } from "../../test/setup";

let currentSessionUserId = `generation-cancel-test-user-${randomUUID()}`;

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

import cancelRoute from "./cancel";

const TODAY_LOCAL = new Date().toISOString().slice(0, 10);

function createTestApp() {
  const app = new Hono();
  app.route("/cancel", cancelRoute);
  return app;
}

describe("generation-tasks cancel route", () => {
  it("cancels queued and stale running tasks, rejects running tasks inside the 3-minute window", async () => {
    const db = getDb();
    currentSessionUserId = `generation-cancel-test-user-${randomUUID()}`;
    const testUser = await createTestUser({
      id: currentSessionUserId,
      credits: 890,
      dailyGrantedAt: TODAY_LOCAL,
    });
    const otherUser = await createTestUser({ credits: 930, dailyGrantedAt: TODAY_LOCAL });
    const testProject = await createTestProject(testUser.id);
    const otherProject = await createTestProject(otherUser.id);

    const queuedTaskId = randomUUID();
    const staleRunningTaskId = randomUUID();
    const freshRunningTaskId = randomUUID();
    const foreignQueuedTaskId = randomUUID();

    await db.insert(generationTasks).values([
      {
        id: queuedTaskId,
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "queued",
        priority: 0,
        requestPayload: { prompt: "cancel-me", model: "nano-banana-2", projectId: testProject.id },
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReserved: 50,
        creditsFromPermanent: 50,
        creditsReservationStatus: "reserved",
        attemptCount: 0,
      },
      {
        id: staleRunningTaskId,
        projectId: testProject.id,
        userId: testUser.id,
        type: "video_generate",
        status: "running",
        priority: 0,
        requestPayload: {
          prompt: "cancel-stale-running",
          model: "veo-3.1-fast-generate-preview",
          projectId: testProject.id,
        },
        provider: "fal",
        providerModel: "veo-3.1-fast-generate-preview",
        creditsReserved: 60,
        creditsFromPermanent: 60,
        creditsReservationStatus: "reserved",
        attemptCount: 1,
        startedAt: new Date(Date.now() - 60 * 60 * 1000),
      },
      {
        id: freshRunningTaskId,
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "running",
        priority: 0,
        requestPayload: {
          prompt: "keep-fresh-running",
          model: "nano-banana-2",
          projectId: testProject.id,
        },
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReserved: 40,
        creditsFromPermanent: 40,
        creditsReservationStatus: "reserved",
        attemptCount: 1,
        startedAt: new Date(Date.now() - 60 * 1000),
      },
      {
        id: foreignQueuedTaskId,
        projectId: otherProject.id,
        userId: otherUser.id,
        type: "image_generate",
        status: "queued",
        priority: 0,
        requestPayload: {
          prompt: "foreign-queued",
          model: "nano-banana-2",
          projectId: otherProject.id,
        },
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReserved: 70,
        creditsFromPermanent: 70,
        creditsReservationStatus: "reserved",
        attemptCount: 0,
      },
    ]);

    const app = createTestApp();
    const res = await app.request("/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        taskIds: [queuedTaskId, staleRunningTaskId, freshRunningTaskId, foreignQueuedTaskId],
      }),
    });

    expect(res.status).toBe(200);

    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.tasks).toHaveLength(2);
    expect(json.data.tasks[0]).toMatchObject({
      id: queuedTaskId,
      status: "cancelled",
      creditsReservationStatus: "refunded",
    });
    expect(json.data.tasks[1]).toMatchObject({
      id: staleRunningTaskId,
      status: "cancelled",
      creditsReservationStatus: "refunded",
    });

    const [cancelledTask] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, queuedTaskId));
    expect(cancelledTask.status).toBe("cancelled");
    expect(cancelledTask.creditsReservationStatus).toBe("refunded");
    expect(cancelledTask.finishedAt).not.toBeNull();

    const [staleRunningTask] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, staleRunningTaskId));
    expect(staleRunningTask.status).toBe("cancelled");
    expect(staleRunningTask.creditsReservationStatus).toBe("refunded");
    expect(staleRunningTask.finishedAt).not.toBeNull();

    // A running task inside the 3-minute window must not be cancelled server-side.
    const [freshRunningTask] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, freshRunningTaskId));
    expect(freshRunningTask.status).toBe("running");
    expect(freshRunningTask.creditsReservationStatus).toBe("reserved");
    expect(freshRunningTask.finishedAt).toBeNull();

    const [foreignTask] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, foreignQueuedTaskId));
    expect(foreignTask.status).toBe("queued");

    const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
    expect(updatedUser.credits).toBe(1000);

    const refundRecords = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, testUser.id))
      .orderBy(desc(creditRecords.createdAt))
      .limit(2);
    const refundAmounts = refundRecords.map((record) => record.amount).sort((a, b) => a - b);
    expect(refundAmounts).toEqual([50, 60]);
    expect(refundRecords).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ metadata: expect.objectContaining({ taskId: queuedTaskId }) }),
        expect.objectContaining({
          metadata: expect.objectContaining({ taskId: staleRunningTaskId }),
        }),
      ]),
    );
  });

  it("cancels a queued Workflow task, refunds once, and leaves its outbox row", async () => {
    const db = getDb();
    currentSessionUserId = `generation-cancel-workflow-queued-${randomUUID()}`;
    const account = await createTestUser({
      id: currentSessionUserId,
      credits: 950,
      dailyGrantedAt: TODAY_LOCAL,
    });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      status: "queued",
      priority: 0,
      requestPayload: { prompt: "workflow-cancel", model: "nano-banana-2" },
      provider: "fal",
      providerModel: "nano-banana-2",
      creditsReserved: 50,
      creditsFromPermanent: 50,
      creditsReservationStatus: "reserved",
      executionEngine: "cloudflare_workflow",
      idempotencyKey: `cancel:${taskId}`,
      workflowInstanceId: taskId,
      executionPhase: "dispatching",
      stateVersion: 4,
    });
    await db.insert(generationDispatchOutbox).values({
      taskId,
      workflowInstanceId: taskId,
    });

    const app = createTestApp();
    const response = await app.request("/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskIds: [taskId] }),
    });
    const json: any = await response.json();

    expect(response.status).toBe(200);
    expect(json.data.tasks).toHaveLength(1);
    expect(json.data.tasks[0]).toMatchObject({
      id: taskId,
      status: "cancelled",
      creditsReservationStatus: "refunded",
      stateVersion: 5,
    });

    const [cancelledTask] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, taskId));
    expect(cancelledTask.status).toBe("cancelled");
    expect(cancelledTask.finishedAt).not.toBeNull();
    expect(cancelledTask.stateVersion).toBe(5);
    expect(cancelledTask.creditsReservationStatus).toBe("refunded");

    const [outbox] = await db
      .select()
      .from(generationDispatchOutbox)
      .where(eq(generationDispatchOutbox.taskId, taskId));
    expect(outbox.status).toBe("pending");

    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser.credits).toBe(1000);
    expect(
      await db.select().from(creditRecords).where(eq(creditRecords.userId, account.id)),
    ).toHaveLength(1);

    const repeatedResponse = await app.request("/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskIds: [taskId] }),
    });
    const repeatedJson: any = await repeatedResponse.json();
    expect(repeatedResponse.status).toBe(200);
    expect(repeatedJson.data.tasks).toHaveLength(0);
    expect(
      await db.select().from(creditRecords).where(eq(creditRecords.userId, account.id)),
    ).toHaveLength(1);
  });

  it("cancels a queued Workflow task without moving credits when no reservation is held", async () => {
    const db = getDb();
    currentSessionUserId = `generation-cancel-workflow-unreserved-${randomUUID()}`;
    const account = await createTestUser({
      id: currentSessionUserId,
      credits: 950,
      dailyGrantedAt: TODAY_LOCAL,
    });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      status: "queued",
      priority: 0,
      requestPayload: { prompt: "workflow-cancel-unreserved", model: "nano-banana-2" },
      provider: "fal",
      providerModel: "nano-banana-2",
      creditsReserved: 0,
      creditsReservationStatus: "pending",
      executionEngine: "cloudflare_workflow",
      idempotencyKey: `cancel-unreserved:${taskId}`,
      workflowInstanceId: taskId,
      executionPhase: "dispatching",
      stateVersion: 2,
    });

    const response = await createTestApp().request("/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskIds: [taskId] }),
    });
    const json: any = await response.json();

    expect(response.status).toBe(200);
    expect(json.data.tasks).toHaveLength(1);
    expect(json.data.tasks[0]).toMatchObject({
      id: taskId,
      status: "cancelled",
      creditsReservationStatus: "pending",
      stateVersion: 3,
      cancellationRequestedAt: null,
    });

    const [storedTask] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, taskId));
    expect(storedTask).toMatchObject({
      status: "cancelled",
      creditsReservationStatus: "pending",
    });
    expect(storedTask.finishedAt).not.toBeNull();

    // Nothing was reserved, so cancellation must not write a refund record or move the balance.
    const [storedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(storedUser.credits).toBe(950);
    expect(
      await db.select().from(creditRecords).where(eq(creditRecords.userId, account.id)),
    ).toHaveLength(0);
  });

  it("refunds exactly 40 credits when a queued Bria decomposition is cancelled", async () => {
    const db = getDb();
    currentSessionUserId = `generation-cancel-bria-${randomUUID()}`;
    const account = await createTestUser({
      id: currentSessionUserId,
      credits: 960,
      dailyGrantedAt: TODAY_LOCAL,
    });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      status: "queued",
      priority: 0,
      requestPayload: {
        operation: "decompose",
        inputPreparation: "media-v1",
        payload: {
          projectId: project.id,
          imageUrl: "https://img.berryon.art/projects/p/images/source.webp",
          model: "bria-ad-delayer",
          textMode: "font",
        },
      },
      provider: "fal",
      providerModel: "bria-ad-delayer",
      creditsReserved: 40,
      creditsFromPermanent: 40,
      creditsReservationStatus: "reserved",
      executionEngine: "cloudflare_workflow",
      idempotencyKey: `cancel-bria:${taskId}`,
      workflowInstanceId: taskId,
      executionPhase: "dispatching",
      stateVersion: 1,
    });

    const response = await createTestApp().request("/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskIds: [taskId] }),
    });

    expect(response.status).toBe(200);
    const [storedTask] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, taskId));
    expect(storedTask).toMatchObject({
      status: "cancelled",
      creditsReserved: 40,
      creditsReservationStatus: "refunded",
    });

    const [storedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(storedUser.credits).toBe(1000);
    const [refund] = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
    expect(refund).toMatchObject({
      type: "decompose_refund",
      amount: 40,
      balanceBefore: 960,
      balanceAfter: 1000,
      metadata: expect.objectContaining({ taskId }),
    });
  });

  it("requests cancellation for a running Workflow without terminalizing or refunding", async () => {
    const db = getDb();
    currentSessionUserId = `generation-cancel-workflow-running-${randomUUID()}`;
    const account = await createTestUser({
      id: currentSessionUserId,
      credits: 950,
      dailyGrantedAt: TODAY_LOCAL,
    });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      status: "running",
      priority: 0,
      requestPayload: { prompt: "workflow-running-cancel", model: "nano-banana-2" },
      provider: "fal",
      providerModel: "nano-banana-2",
      creditsReserved: 50,
      creditsFromPermanent: 50,
      creditsReservationStatus: "reserved",
      executionEngine: "cloudflare_workflow",
      idempotencyKey: `cancel:${taskId}`,
      workflowInstanceId: taskId,
      executionPhase: "waiting_provider",
      stateVersion: 7,
      startedAt: new Date(Date.now() - 60 * 60 * 1000),
    });

    const app = createTestApp();
    const request = () =>
      app.request("/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskIds: [taskId] }),
      });

    const firstResponse = await request();
    const firstJson: any = await firstResponse.json();
    expect(firstResponse.status).toBe(200);
    expect(firstJson.data.tasks).toHaveLength(1);
    expect(firstJson.data.tasks[0]).toMatchObject({
      id: taskId,
      status: "running",
      creditsReservationStatus: "reserved",
      stateVersion: 8,
    });
    expect(firstJson.data.tasks[0].cancellationRequestedAt).toEqual(expect.any(String));

    const secondResponse = await request();
    const secondJson: any = await secondResponse.json();
    expect(secondResponse.status).toBe(200);
    expect(secondJson.data.tasks).toHaveLength(1);
    expect(secondJson.data.tasks[0]).toMatchObject({
      id: taskId,
      status: "running",
      creditsReservationStatus: "reserved",
      stateVersion: 8,
      cancellationRequestedAt: firstJson.data.tasks[0].cancellationRequestedAt,
    });

    const [storedTask] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, taskId));
    expect(storedTask.status).toBe("running");
    expect(storedTask.finishedAt).toBeNull();
    expect(storedTask.stateVersion).toBe(8);
    expect(storedTask.creditsReservationStatus).toBe("reserved");
    expect(storedTask.cancellationRequestedAt).not.toBeNull();
    const [updatedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updatedUser.credits).toBe(950);
    expect(
      await db.select().from(creditRecords).where(eq(creditRecords.userId, account.id)),
    ).toHaveLength(0);
  });

  it("terminally cancels a stale submission_unknown Workflow and refunds once", async () => {
    const db = getDb();
    currentSessionUserId = `generation-cancel-workflow-unknown-${randomUUID()}`;
    const account = await createTestUser({
      id: currentSessionUserId,
      credits: 950,
      dailyGrantedAt: TODAY_LOCAL,
    });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      status: "running",
      priority: 0,
      requestPayload: { prompt: "unknown submission", model: "gpt-image-2" },
      provider: "apimart",
      providerModel: "gpt-image-2",
      creditsReserved: 50,
      creditsFromPermanent: 50,
      creditsReservationStatus: "reserved",
      executionEngine: "cloudflare_workflow",
      idempotencyKey: `cancel:${taskId}`,
      workflowInstanceId: taskId,
      executionPhase: "submission_unknown",
      stateVersion: 3,
      startedAt: new Date(Date.now() - 4 * 60 * 1000),
    });

    const request = () =>
      createTestApp().request("/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskIds: [taskId] }),
      });
    const response = await request();
    const json: any = await response.json();

    expect(response.status).toBe(200);
    expect(json.data.tasks[0]).toMatchObject({
      id: taskId,
      status: "cancelled",
      executionPhase: null,
      creditsReservationStatus: "refunded",
      stateVersion: 4,
    });
    expect((await request()).status).toBe(200);
    expect(
      await db.select().from(creditRecords).where(eq(creditRecords.userId, account.id)),
    ).toHaveLength(1);
  });

  it("leaves every terminal task immutable", async () => {
    const db = getDb();
    currentSessionUserId = `generation-cancel-terminal-${randomUUID()}`;
    const account = await createTestUser({ id: currentSessionUserId, dailyGrantedAt: TODAY_LOCAL });
    const project = await createTestProject(account.id);
    const terminalTasks = [
      { id: randomUUID(), status: "succeeded" as const, stateVersion: 3 },
      { id: randomUUID(), status: "failed" as const, stateVersion: 5 },
      { id: randomUUID(), status: "cancelled" as const, stateVersion: 9 },
    ];
    const finishedAt = new Date("2026-08-18T01:02:03.000Z");

    await db.insert(generationTasks).values(
      terminalTasks.map((task) => ({
        id: task.id,
        projectId: project.id,
        userId: account.id,
        type: "image_generate" as const,
        status: task.status,
        priority: 0,
        requestPayload: { prompt: task.status, model: "nano-banana-2" },
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReservationStatus: "refunded" as const,
        executionEngine: "cloudflare_workflow" as const,
        idempotencyKey: `cancel:${task.id}`,
        workflowInstanceId: task.id,
        finishedAt,
        updatedAt: finishedAt,
        stateVersion: task.stateVersion,
      })),
    );

    const response = await createTestApp().request("/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskIds: terminalTasks.map((task) => task.id) }),
    });
    const json: any = await response.json();

    expect(response.status).toBe(200);
    expect(json.data.tasks).toHaveLength(0);

    const storedTasks = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.userId, account.id));
    expect(storedTasks).toHaveLength(3);
    for (const task of terminalTasks) {
      const stored = storedTasks.find((candidate) => candidate.id === task.id);
      expect(stored).toMatchObject({
        id: task.id,
        status: task.status,
        stateVersion: task.stateVersion,
        creditsReservationStatus: "refunded",
        cancellationRequestedAt: null,
      });
      expect(stored?.finishedAt?.toISOString()).toBe(finishedAt.toISOString());
      expect(stored?.updatedAt.toISOString()).toBe(finishedAt.toISOString());
    }
  });
});
