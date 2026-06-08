import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { generationTasks } from "../../db/schema";
import {
  browseGenerationTasks,
  getGenerationTaskStatuses,
} from "../../lib/generation-task-service";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

let currentSessionUserId = `generation-delete-test-user-${randomUUID()}`;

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

import deleteRoute from "./delete";

function createTestApp() {
  const app = new Hono();
  app.route("/delete", deleteRoute);
  return app;
}

function taskValues(input: {
  id: string;
  projectId: string;
  userId: string;
  status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
  prompt: string;
  deletedAt?: Date | null;
}) {
  return {
    id: input.id,
    projectId: input.projectId,
    userId: input.userId,
    type: "image_generate" as const,
    status: input.status,
    priority: 0,
    requestPayload: {
      prompt: input.prompt,
      model: "nano-banana-2",
      projectId: input.projectId,
    },
    provider: "fal",
    providerModel: "nano-banana-2",
    creditsReserved: 50,
    creditsReservationStatus:
      input.status === "succeeded" ? ("consumed" as const) : ("refunded" as const),
    attemptCount: input.status === "queued" ? 0 : 1,
    deletedAt: input.deletedAt ?? null,
  };
}

describe("generation-tasks delete route", () => {
  beforeEach(async () => {
    await cleanupDatabase();
  });

  it("soft deletes only completed tasks owned by the current user", async () => {
    const db = getDb();
    currentSessionUserId = `generation-delete-test-user-${randomUUID()}`;
    const testUser = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const otherUser = await createTestUser({ credits: 1000 });
    const testProject = await createTestProject(testUser.id);
    const otherProject = await createTestProject(otherUser.id);

    const succeededTaskId = randomUUID();
    const failedTaskId = randomUUID();
    const cancelledTaskId = randomUUID();
    const queuedTaskId = randomUUID();
    const runningTaskId = randomUUID();
    const foreignSucceededTaskId = randomUUID();
    const alreadyDeletedTaskId = randomUUID();
    const alreadyDeletedAt = new Date("2026-06-08T00:00:00.000Z");

    await db.insert(generationTasks).values([
      taskValues({
        id: succeededTaskId,
        projectId: testProject.id,
        userId: testUser.id,
        status: "succeeded",
        prompt: "delete-succeeded",
      }),
      taskValues({
        id: failedTaskId,
        projectId: testProject.id,
        userId: testUser.id,
        status: "failed",
        prompt: "delete-failed",
      }),
      taskValues({
        id: cancelledTaskId,
        projectId: testProject.id,
        userId: testUser.id,
        status: "cancelled",
        prompt: "delete-cancelled",
      }),
      taskValues({
        id: queuedTaskId,
        projectId: testProject.id,
        userId: testUser.id,
        status: "queued",
        prompt: "leave-queued",
      }),
      taskValues({
        id: runningTaskId,
        projectId: testProject.id,
        userId: testUser.id,
        status: "running",
        prompt: "leave-running",
      }),
      taskValues({
        id: foreignSucceededTaskId,
        projectId: otherProject.id,
        userId: otherUser.id,
        status: "succeeded",
        prompt: "foreign-succeeded",
      }),
      taskValues({
        id: alreadyDeletedTaskId,
        projectId: testProject.id,
        userId: testUser.id,
        status: "succeeded",
        prompt: "already-deleted",
        deletedAt: alreadyDeletedAt,
      }),
    ]);

    const app = createTestApp();
    const res = await app.request("/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        taskIds: [
          succeededTaskId,
          failedTaskId,
          cancelledTaskId,
          queuedTaskId,
          runningTaskId,
          foreignSucceededTaskId,
          alreadyDeletedTaskId,
        ],
      }),
    });

    expect(res.status).toBe(200);

    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.taskIds.sort()).toEqual(
      [cancelledTaskId, failedTaskId, succeededTaskId].sort(),
    );

    const storedTasks = await db.select().from(generationTasks);
    const byId = new Map(storedTasks.map((task) => [task.id, task]));

    expect(byId.get(succeededTaskId)?.deletedAt).toBeInstanceOf(Date);
    expect(byId.get(failedTaskId)?.deletedAt).toBeInstanceOf(Date);
    expect(byId.get(cancelledTaskId)?.deletedAt).toBeInstanceOf(Date);
    expect(byId.get(queuedTaskId)?.deletedAt).toBeNull();
    expect(byId.get(runningTaskId)?.deletedAt).toBeNull();
    expect(byId.get(foreignSucceededTaskId)?.deletedAt).toBeNull();
    expect(byId.get(alreadyDeletedTaskId)?.deletedAt?.toISOString()).toBe(
      alreadyDeletedAt.toISOString(),
    );

    const browsed = await browseGenerationTasks({
      userId: testUser.id,
      projectId: testProject.id,
      size: 20,
      cursor: null,
    });
    expect(browsed.tasks.map((task) => task.id).sort()).toEqual(
      [queuedTaskId, runningTaskId].sort(),
    );

    const statuses = await getGenerationTaskStatuses({
      userId: testUser.id,
      taskIds: [succeededTaskId, queuedTaskId, alreadyDeletedTaskId],
      includeQueueMetadata: false,
    });
    expect(statuses.map((task) => task.id)).toEqual([queuedTaskId]);

    const [foreignTask] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, foreignSucceededTaskId));
    expect(foreignTask.deletedAt).toBeNull();
  });
});
