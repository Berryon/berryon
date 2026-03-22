import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../db";
import { creditRecords, generationTasks, user } from "../db/schema";
import { cleanupDatabase, createTestProject, createTestUser } from "../test/setup";
import { submitGenerationTask } from "./generation-task-service";

describe("generation-task-service", () => {
  beforeEach(async () => {
    await cleanupDatabase();
  });

  it("rolls back the reservation when task insert fails after credits are reserved", async () => {
    const db = getDb();
    const testUser = await createTestUser({ credits: 1000 });
    const testProject = await createTestProject(testUser.id);
    const duplicateTaskId = randomUUID();

    await db.insert(generationTasks).values({
      id: duplicateTaskId,
      projectId: testProject.id,
      userId: testUser.id,
      type: "image_generate",
      status: "queued",
      priority: 0,
      requestPayload: { prompt: "existing-task" },
      provider: "fal",
      providerModel: "nano-banana-2",
      creditsReserved: 50,
      creditsReservationStatus: "reserved",
      attemptCount: 0,
    });

    await expect(
      (submitGenerationTask as unknown as (input: unknown, options: unknown) => Promise<unknown>)(
        {
          type: "image_generate",
          userId: testUser.id,
          projectId: testProject.id,
          aiService: {
            canExecuteModel: () => true,
          },
          request: {
            projectId: testProject.id,
            prompt: "new task",
            negativePrompt: undefined,
            aspectRatio: "1:1",
            imageSize: "1K",
            model: "nano-banana-2",
            numberOfImages: 1,
            referenceImages: undefined,
          },
        },
        {
          taskId: duplicateTaskId,
        },
      ),
    ).rejects.toThrow();

    const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
    expect(updatedUser.credits).toBe(1000);

    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, testUser.id));
    expect(records).toHaveLength(0);

    const tasks = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.userId, testUser.id));
    expect(tasks).toHaveLength(1);
    expect(tasks[0].id).toBe(duplicateTaskId);
  });
});
