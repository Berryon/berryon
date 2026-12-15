import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "../db";
import { generationTasks } from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";
import { GenerationTaskRepository } from "./generation-task-repository";

describe("generation-task-repository", () => {
  it("claims queued work atomically in priority, createdAt, id order", async () => {
    const db = getDb();
    const repository = new GenerationTaskRepository(db);
    const user = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);

    const earliestId = "00000000-0000-0000-0000-000000000001";
    const secondId = "00000000-0000-0000-0000-000000000002";
    const laterPriorityId = "00000000-0000-0000-0000-000000000003";

    await db.insert(generationTasks).values([
      {
        id: secondId,
        projectId: project.id,
        userId: user.id,
        type: "image_generate",
        status: "queued",
        priority: 0,
        requestPayload: { prompt: "second", model: "nano-banana-2", projectId: project.id },
        provider: "fal",
        providerModel: "nano-banana-2",
        reservedMicroUsd: 50,
        reservationStatus: "reserved",
        attemptCount: 0,
        createdAt: new Date("2026-03-22T00:00:01.000Z"),
        updatedAt: new Date("2026-03-22T00:00:01.000Z"),
      },
      {
        id: earliestId,
        projectId: project.id,
        userId: user.id,
        type: "image_generate",
        status: "queued",
        priority: 0,
        requestPayload: { prompt: "first", model: "nano-banana-2", projectId: project.id },
        provider: "fal",
        providerModel: "nano-banana-2",
        reservedMicroUsd: 50,
        reservationStatus: "reserved",
        attemptCount: 0,
        createdAt: new Date("2026-03-22T00:00:00.000Z"),
        updatedAt: new Date("2026-03-22T00:00:00.000Z"),
      },
      {
        id: laterPriorityId,
        projectId: project.id,
        userId: user.id,
        type: "video_generate",
        status: "queued",
        priority: 5,
        requestPayload: {
          prompt: "later",
          model: "veo-3.1-fast-generate-preview",
          projectId: project.id,
        },
        provider: "fal",
        providerModel: "veo-3.1-fast-generate-preview",
        reservedMicroUsd: 200,
        reservationStatus: "reserved",
        attemptCount: 0,
        createdAt: new Date("2026-03-22T00:00:02.000Z"),
        updatedAt: new Date("2026-03-22T00:00:02.000Z"),
      },
    ]);

    const now = new Date("2026-03-22T01:00:00.000Z");
    const claimed = await Promise.all([
      repository.claimNextQueuedTask({ now, staleAfterMs: 60_000 }),
      repository.claimNextQueuedTask({ now, staleAfterMs: 60_000 }),
    ]);

    expect(claimed.map((task) => task?.id).sort()).toEqual([earliestId, secondId]);

    const storedTasks = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.projectId, project.id));

    const runningIds = storedTasks
      .filter((task) => task.status === "running")
      .map((task) => task.id)
      .sort();

    expect(runningIds).toEqual([earliestId, secondId]);

    for (const task of storedTasks.filter((item) => item.status === "running")) {
      expect(task.attemptCount).toBe(1);
      expect(task.startedAt?.toISOString()).toBe(now.toISOString());
      expect(task.heartbeatAt?.toISOString()).toBe(now.toISOString());
    }

    const queuedTask = storedTasks.find((task) => task.id === laterPriorityId);
    expect(queuedTask?.status).toBe("queued");
    expect(queuedTask?.attemptCount).toBe(0);
  });

  it("does not claim retry-delayed queued tasks until nextAttemptAt", async () => {
    const db = getDb();
    const repository = new GenerationTaskRepository(db);
    const user = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const delayedTaskId = randomUUID();
    const readyTaskId = randomUUID();

    await db.insert(generationTasks).values([
      {
        id: delayedTaskId,
        projectId: project.id,
        userId: user.id,
        type: "image_generate",
        status: "queued",
        priority: 0,
        requestPayload: { prompt: "delayed", model: "nano-banana-2", projectId: project.id },
        provider: "apimart",
        providerModel: "nano-banana-2",
        reservedMicroUsd: 50,
        reservationStatus: "reserved",
        attemptCount: 1,
        nextAttemptAt: new Date("2026-03-22T00:05:00.000Z"),
        createdAt: new Date("2026-03-22T00:00:00.000Z"),
        updatedAt: new Date("2026-03-22T00:00:00.000Z"),
      },
      {
        id: readyTaskId,
        projectId: project.id,
        userId: user.id,
        type: "image_generate",
        status: "queued",
        priority: 1,
        requestPayload: { prompt: "ready", model: "nano-banana-2", projectId: project.id },
        provider: "apimart",
        providerModel: "nano-banana-2",
        reservedMicroUsd: 50,
        reservationStatus: "reserved",
        attemptCount: 0,
        createdAt: new Date("2026-03-22T00:01:00.000Z"),
        updatedAt: new Date("2026-03-22T00:01:00.000Z"),
      },
    ]);

    const firstClaim = await repository.claimNextQueuedTask({
      now: new Date("2026-03-22T00:02:00.000Z"),
      staleAfterMs: 60_000,
    });
    expect(firstClaim?.id).toBe(readyTaskId);

    const delayedClaim = await repository.claimNextQueuedTask({
      now: new Date("2026-03-22T00:05:00.000Z"),
      staleAfterMs: 60_000,
    });
    expect(delayedClaim?.id).toBe(delayedTaskId);
    expect(delayedClaim?.nextAttemptAt).toBeNull();
  });

  it("isolates legacy claims from queued and stale workflow tasks", async () => {
    const db = getDb();
    const repository = new GenerationTaskRepository(db);
    const user = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const queuedLegacyId = randomUUID();
    const queuedWorkflowId = randomUUID();
    const staleLegacyId = randomUUID();
    const staleWorkflowId = randomUUID();
    const now = new Date("2026-03-22T01:00:00.000Z");
    const staleAt = new Date("2026-03-22T00:00:00.000Z");
    const baseTask = {
      projectId: project.id,
      userId: user.id,
      type: "image_generate" as const,
      priority: 0,
      requestPayload: { prompt: "boundary", model: "nano-banana-2", projectId: project.id },
      provider: "fal",
      providerModel: "nano-banana-2",
      reservedMicroUsd: 50,
      reservationStatus: "reserved" as const,
    };

    await db.insert(generationTasks).values([
      {
        ...baseTask,
        id: queuedLegacyId,
        status: "queued" as const,
        createdAt: staleAt,
        updatedAt: staleAt,
      },
      {
        ...baseTask,
        id: queuedWorkflowId,
        status: "queued" as const,
        executionEngine: "cloudflare_workflow" as const,
        idempotencyKey: `queued-${queuedWorkflowId}`,
        workflowInstanceId: `workflow-${queuedWorkflowId}`,
        createdAt: new Date(staleAt.getTime() + 1_000),
        updatedAt: new Date(staleAt.getTime() + 1_000),
      },
      {
        ...baseTask,
        id: staleLegacyId,
        status: "running" as const,
        attemptCount: 1,
        startedAt: staleAt,
        heartbeatAt: staleAt,
        createdAt: new Date(staleAt.getTime() + 2_000),
        updatedAt: staleAt,
      },
      {
        ...baseTask,
        id: staleWorkflowId,
        status: "running" as const,
        executionEngine: "cloudflare_workflow" as const,
        idempotencyKey: `stale-${staleWorkflowId}`,
        workflowInstanceId: `workflow-${staleWorkflowId}`,
        attemptCount: 1,
        startedAt: staleAt,
        heartbeatAt: staleAt,
        createdAt: new Date(staleAt.getTime() + 3_000),
        updatedAt: staleAt,
      },
    ]);

    const firstClaim = await repository.claimNextQueuedTask({ now, staleAfterMs: 60_000 });
    const secondClaim = await repository.claimNextQueuedTask({ now, staleAfterMs: 60_000 });

    expect([firstClaim?.id, secondClaim?.id].sort()).toEqual(
      [queuedLegacyId, staleLegacyId].sort(),
    );

    const workflowTasks = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.executionEngine, "cloudflare_workflow"));

    expect(workflowTasks).toHaveLength(2);
    expect(workflowTasks.map((task) => task.status).sort()).toEqual(["queued", "running"]);
    expect(workflowTasks.map((task) => task.attemptCount).sort()).toEqual([0, 1]);
  });

  it("reclaims stale tasks only up to the cap and leaves healthy running tasks alone", async () => {
    const db = getDb();
    const repository = new GenerationTaskRepository(db);
    const user = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);

    const staleTaskId = randomUUID();
    const healthyTaskId = randomUUID();

    await db.insert(generationTasks).values([
      {
        id: staleTaskId,
        projectId: project.id,
        userId: user.id,
        type: "image_generate",
        status: "running",
        priority: 0,
        requestPayload: { prompt: "stale", model: "nano-banana-2", projectId: project.id },
        provider: "fal",
        providerModel: "nano-banana-2",
        reservedMicroUsd: 50,
        reservationStatus: "reserved",
        attemptCount: 1,
        startedAt: new Date("2026-03-22T00:00:00.000Z"),
        heartbeatAt: new Date("2026-03-22T00:00:05.000Z"),
        createdAt: new Date("2026-03-22T00:00:00.000Z"),
        updatedAt: new Date("2026-03-22T00:00:05.000Z"),
      },
      {
        id: healthyTaskId,
        projectId: project.id,
        userId: user.id,
        type: "image_generate",
        status: "running",
        priority: 1,
        requestPayload: { prompt: "healthy", model: "nano-banana-2", projectId: project.id },
        provider: "fal",
        providerModel: "nano-banana-2",
        reservedMicroUsd: 50,
        reservationStatus: "reserved",
        attemptCount: 1,
        startedAt: new Date("2026-03-22T00:00:10.000Z"),
        heartbeatAt: new Date("2026-03-22T00:05:59.000Z"),
        createdAt: new Date("2026-03-22T00:00:10.000Z"),
        updatedAt: new Date("2026-03-22T00:05:59.000Z"),
      },
    ]);

    const reclaimedAt = new Date("2026-03-22T00:06:00.000Z");
    const reclaimed = await repository.claimNextQueuedTask({
      now: reclaimedAt,
      staleAfterMs: 60_000,
    });

    expect(reclaimed?.id).toBe(staleTaskId);
    expect(reclaimed?.attemptCount).toBe(2);
    expect(reclaimed?.startedAt?.toISOString()).toBe("2026-03-22T00:00:00.000Z");
    expect(reclaimed?.heartbeatAt?.toISOString()).toBe(reclaimedAt.toISOString());

    const healthy = await repository.getTaskById(healthyTaskId);
    expect(healthy?.status).toBe("running");
    expect(healthy?.attemptCount).toBe(1);
    expect(healthy?.heartbeatAt?.toISOString()).toBe("2026-03-22T00:05:59.000Z");
  });

  it.each(["queued", "running"] as const)(
    "settles exhausted %s work without another claim",
    async (status) => {
      const repository = new GenerationTaskRepository();
      const user = await createTestUser();
      const id = randomUUID();
      await getDb()
        .insert(generationTasks)
        .values({
          id,
          userId: user.id,
          type: "image_generate",
          status,
          attemptCount: 3,
          requestPayload: { prompt: "expired", model: "nano-banana-2", projectId: null },
          provider: "fal",
          providerModel: "nano-banana-2",
          reservedMicroUsd: 50,
          reservationStatus: "reserved",
          heartbeatAt: new Date(0),
        });
      expect(
        await Promise.all(
          [1, 2].map(() => repository.claimNextQueuedTask({ staleAfterMs: 60_000 })),
        ),
      ).toEqual([null, null]);
      expect(await repository.getTaskById(id)).toMatchObject({
        status: "failed",
        attemptCount: 3,
        errorCode: "GENERATION_DELIVERY_TIMEOUT",
        reservationStatus: "refunded",
        chargedMicroUsd: 0,
      });
    },
  );

  it("fences stale reclaimed tasks so old workers cannot mutate them anymore", async () => {
    const db = getDb();
    const repository = new GenerationTaskRepository(db);
    const user = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const taskId = randomUUID();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: user.id,
      type: "image_generate",
      status: "running",
      priority: 0,
      requestPayload: { prompt: "stale", model: "nano-banana-2", projectId: project.id },
      provider: "fal",
      providerModel: "nano-banana-2",
      providerTaskId: "provider-original",
      reservedMicroUsd: 50,
      reservationStatus: "reserved",
      attemptCount: 1,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:05.000Z"),
      createdAt: new Date("2026-03-22T00:00:00.000Z"),
      updatedAt: new Date("2026-03-22T00:00:05.000Z"),
    });

    const reclaimed = await repository.claimNextQueuedTask({
      now: new Date("2026-03-22T00:06:00.000Z"),
      staleAfterMs: 60_000,
    });

    expect(reclaimed?.attemptCount).toBe(2);

    const staleWorkerHeartbeat = await repository.updateHeartbeat(
      {
        id: taskId,
        attemptCount: 1,
      },
      {
        now: new Date("2026-03-22T00:06:10.000Z"),
      },
    );
    expect(staleWorkerHeartbeat).toBeNull();

    const currentWorkerHeartbeat = await repository.updateHeartbeat(
      {
        id: taskId,
        attemptCount: reclaimed!.attemptCount,
      },
      {
        now: new Date("2026-03-22T00:06:12.000Z"),
      },
    );
    expect(currentWorkerHeartbeat?.heartbeatAt?.toISOString()).toBe("2026-03-22T00:06:12.000Z");

    const storedTask = await repository.getTaskById(taskId);
    expect(storedTask?.status).toBe("running");
    expect(storedTask?.attemptCount).toBe(2);
    expect(storedTask?.providerTaskId).toBe("provider-original");
  });

  it("never returns the same task to concurrent claimers", async () => {
    const db = getDb();
    const repository = new GenerationTaskRepository(db);
    const user = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const taskId = randomUUID();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: user.id,
      type: "image_generate",
      status: "queued",
      priority: 0,
      requestPayload: { prompt: "single", model: "nano-banana-2", projectId: project.id },
      provider: "fal",
      providerModel: "nano-banana-2",
      reservedMicroUsd: 50,
      reservationStatus: "reserved",
      attemptCount: 0,
    });

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        repository.claimNextQueuedTask({
          now: new Date("2026-03-22T01:00:00.000Z"),
          staleAfterMs: 60_000,
        }),
      ),
    );

    const claimedIds = results.flatMap((task) => (task ? [task.id] : []));
    expect(claimedIds).toEqual([taskId]);

    const storedTask = await repository.getTaskById(taskId);
    expect(storedTask?.status).toBe("running");
    expect(storedTask?.attemptCount).toBe(1);
  });

  it("updates heartbeat and requeue lifecycle transitions", async () => {
    const db = getDb();
    const repository = new GenerationTaskRepository(db);
    const user = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const runningTaskId = randomUUID();

    await db.insert(generationTasks).values({
      id: runningTaskId,
      projectId: project.id,
      userId: user.id,
      type: "video_generate",
      status: "running",
      priority: 0,
      requestPayload: {
        prompt: "running",
        model: "veo-3.1-fast-generate-preview",
        projectId: project.id,
      },
      provider: "fal",
      providerModel: "veo-3.1-fast-generate-preview",
      reservedMicroUsd: 200,
      reservationStatus: "reserved",
      attemptCount: 1,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    const heartbeatAt = new Date("2026-03-22T00:01:00.000Z");
    const heartbeat = await repository.updateHeartbeat(
      {
        id: runningTaskId,
        attemptCount: 1,
      },
      { now: heartbeatAt },
    );
    expect(heartbeat?.heartbeatAt?.toISOString()).toBe(heartbeatAt.toISOString());
    expect(heartbeat?.status).toBe("running");

    const retryableTaskId = randomUUID();
    await db.insert(generationTasks).values({
      id: retryableTaskId,
      projectId: project.id,
      userId: user.id,
      type: "image_generate",
      status: "running",
      priority: 0,
      requestPayload: { prompt: "retry", model: "nano-banana-2", projectId: project.id },
      provider: "fal",
      providerModel: "nano-banana-2",
      reservedMicroUsd: 50,
      reservationStatus: "reserved",
      attemptCount: 2,
      startedAt: new Date("2026-03-22T00:03:10.000Z"),
      heartbeatAt: new Date("2026-03-22T00:03:10.000Z"),
    });

    const requeued = await repository.requeueTask(
      {
        id: retryableTaskId,
        attemptCount: 2,
      },
      {
        now: new Date("2026-03-22T00:03:20.000Z"),
        errorCode: "PROVIDER_RETRYABLE",
        errorMessage: "provider busy",
        retryAfterMs: 120_000,
      },
    );
    expect(requeued?.status).toBe("queued");
    expect(requeued?.heartbeatAt).toBeNull();
    expect(requeued?.errorCode).toBe("PROVIDER_RETRYABLE");
    expect(requeued?.nextAttemptAt?.toISOString()).toBe("2026-03-22T00:05:20.000Z");
  });
});
