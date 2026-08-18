import { describe, expect, it } from "vitest";
import { db } from "../db";
import { createTestProject, createTestUser } from "../test/setup";
import {
  generationAttempts,
  generationDispatchOutbox,
  generationLaneLeases,
  generationTasks,
} from "./schema";

async function createTask(userId: string, projectId: string, overrides = {}) {
  const [task] = await db
    .insert(generationTasks)
    .values({
      projectId,
      userId,
      type: "image_generate",
      requestPayload: { prompt: "schema foundation" },
      provider: "fal",
      providerModel: "nano-banana-2",
      ...overrides,
    })
    .returning();

  return task;
}

describe("generation runtime schema", () => {
  it("preserves legacy defaults while exposing workflow fields", async () => {
    const testUser = await createTestUser();
    const testProject = await createTestProject(testUser.id);
    const task = await createTask(testUser.id, testProject.id);

    expect(task).toMatchObject({
      executionEngine: "legacy_worker",
      executionPhase: null,
      workflowInstanceId: null,
      cancellationRequestedAt: null,
      stateVersion: 0,
      attemptCount: 0,
      nextAttemptAt: null,
      heartbeatAt: null,
    });
  });

  it("persists the attempt, dispatch outbox, and lane lease relationship", async () => {
    const testUser = await createTestUser();
    const testProject = await createTestProject(testUser.id);
    const task = await createTask(testUser.id, testProject.id, {
      executionEngine: "cloudflare_workflow",
      idempotencyKey: "schema-test-request",
      workflowInstanceId: "schema-test-workflow",
      executionPhase: "dispatching",
    });

    const [attempt] = await db
      .insert(generationAttempts)
      .values({
        taskId: task.id,
        number: 1,
        submissionKey: "schema-test-submission",
        provider: task.provider,
        providerModel: task.providerModel,
        providerEndpoint: "fal-ai/nano-banana-2",
        inputFingerprint: "a".repeat(64),
        providerDeadlineAt: new Date(Date.now() + 600_000),
        status: "prepared",
      })
      .returning();

    const [outbox] = await db
      .insert(generationDispatchOutbox)
      .values({
        taskId: task.id,
        workflowInstanceId: task.workflowInstanceId ?? task.id,
      })
      .returning();

    const [lease] = await db
      .insert(generationLaneLeases)
      .values({
        laneKey: "fal:image",
        taskId: task.id,
        attemptId: attempt.id,
        leaseToken: "schema-test-lease",
        expiresAt: new Date(Date.now() + 60_000),
      })
      .returning();

    expect(attempt).toMatchObject({ taskId: task.id, number: 1, status: "prepared" });
    expect(outbox).toMatchObject({
      taskId: task.id,
      workflowInstanceId: "schema-test-workflow",
      status: "pending",
      attemptCount: 0,
    });
    expect(lease).toMatchObject({
      laneKey: "fal:image",
      taskId: task.id,
      attemptId: attempt.id,
    });
  });

  it("enforces per-user idempotency and one attempt submission identity", async () => {
    const testUser = await createTestUser();
    const testProject = await createTestProject(testUser.id);
    const firstTask = await createTask(testUser.id, testProject.id, {
      idempotencyKey: "same-request",
    });

    await expect(
      createTask(testUser.id, testProject.id, { idempotencyKey: "same-request" }),
    ).rejects.toThrow();

    await db.insert(generationAttempts).values({
      taskId: firstTask.id,
      number: 1,
      submissionKey: "same-submission",
      provider: "fal",
      providerModel: "nano-banana-2",
      providerEndpoint: "fal-ai/nano-banana-2",
      inputFingerprint: "b".repeat(64),
      providerDeadlineAt: new Date(Date.now() + 600_000),
      status: "prepared",
    });

    await expect(
      db.insert(generationAttempts).values({
        taskId: firstTask.id,
        number: 2,
        submissionKey: "same-submission",
        provider: "fal",
        providerModel: "nano-banana-2",
        providerEndpoint: "fal-ai/nano-banana-2",
        inputFingerprint: "b".repeat(64),
        providerDeadlineAt: new Date(Date.now() + 600_000),
        status: "prepared",
      }),
    ).rejects.toThrow();
  });

  it("rejects invalid workflow values at the database boundary", async () => {
    const testUser = await createTestUser();
    const testProject = await createTestProject(testUser.id);

    await expect(
      createTask(testUser.id, testProject.id, {
        executionEngine: "unknown" as "legacy_worker",
      }),
    ).rejects.toThrow();

    await expect(
      createTask(testUser.id, testProject.id, {
        executionEngine: "cloudflare_workflow",
      }),
    ).rejects.toThrow();

    await expect(
      createTask(testUser.id, testProject.id, {
        executionPhase: "unknown" as "dispatching",
      }),
    ).rejects.toThrow();

    await expect(
      createTask(testUser.id, testProject.id, {
        idempotencyKey: "x".repeat(201),
      }),
    ).rejects.toThrow();
  });
});
