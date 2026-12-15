import { randomUUID } from "node:crypto";
import { MAX_UPLOAD_SIZE } from "@repo/shared";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { db } from "../db";
import { generationAttempts, generationTasks } from "../db/schema";
import { GenerationTaskRepository } from "../lib/generation-task-repository";
import { createTestProject, createTestUser } from "../test/setup";
import { clearTerminalDeliveries, loadDelivery, saveDelivery } from "./delivery-checkpoint";

async function setup() {
  const user = await createTestUser();
  const project = await createTestProject(user.id);
  await db.insert(generationTasks).values({
    userId: user.id,
    projectId: project.id,
    provider: "apimart",
    providerModel: "nano-banana-2",
    requestPayload: { projectId: project.id, prompt: "test", model: "nano-banana-2" },
    type: "image_generate",
  });
  const repository = new GenerationTaskRepository();
  const task = await repository.claimNextQueuedTask({ staleAfterMs: 60_000 });
  if (!task) throw new Error("missing task");
  return task;
}

it("fences the checkpoint and preserves ordered image bytes only while active", async () => {
  const task = await setup();
  const base = {
    imageData: Buffer.from([0, 255]),
    width: 1,
    height: 1,
    mimeType: "image/png",
    durationMs: 100,
  };
  const delivery = {
    providerRequestId: randomUUID(),
    durationMs: 100,
    images: [{ ...base, imageData: Buffer.from([1, 2]) }, base],
  };
  const next = { ...task, attemptCount: 2 };
  expect(await saveDelivery(next, delivery)).toBe(false);
  expect(await saveDelivery(task, delivery)).toBe(true);
  await clearTerminalDeliveries();
  expect(await loadDelivery(next)).toEqual(delivery);
  await db
    .update(generationTasks)
    .set({ status: "cancelled" })
    .where(eq(generationTasks.id, task.id));
  await clearTerminalDeliveries();
  expect(await db.select().from(generationAttempts)).toHaveLength(0);
});

it("keeps oversized results out of PostgreSQL", async () => {
  const task = await setup();
  expect(
    await saveDelivery(task, {
      providerRequestId: null,
      durationMs: 100,
      images: [
        {
          imageData: Buffer.alloc(MAX_UPLOAD_SIZE + 1),
          width: 1,
          height: 1,
          mimeType: "image/png",
          durationMs: 100,
        },
      ],
    }),
  ).toBe(false);
  expect(await db.select().from(generationAttempts)).toHaveLength(0);
});
