import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { getDb } from "../db";
import { generationTasks } from "../db/schema";
import { createTestUser } from "../test/setup";
import { submitGenerationTask } from "./generation-task-service";

it("queues Agent generation immediately and reserves credits", async () => {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const account = await createTestUser({
    credits: 450,
    dailyGrantedAt: today,
    planTier: "pro",
    subscriptionStatus: "active",
    subscriptionGrantedAt: `${today.slice(0, 7)}-01`,
  });

  const task = await submitGenerationTask({
    type: "image_generate",
    userId: account.id,
    projectId: null,
    source: "agent",
    aiService: {
      canExecuteModel: () => true,
      canExecuteProvider: () => true,
    },
    request: {
      prompt: "Generate now",
      model: "nano-banana-2",
      aspectRatio: "1:1",
      imageSize: "1K",
      numberOfImages: 1,
    },
  });

  const storedTask = await db.query.generationTasks.findFirst({
    where: eq(generationTasks.id, task.id),
  });
  expect(storedTask).toMatchObject({
    source: "agent",
    status: "queued",
    creditsReservationStatus: "reserved",
  });
  expect(storedTask?.creditsReserved).toBeGreaterThan(0);
});
