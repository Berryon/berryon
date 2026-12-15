import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { db } from "../db";
import { generationAttempts, generationTasks } from "../db/schema";
import { cancelGenerationTasks } from "../lib/generation-task-cancellation";
import { GenerationTaskRepository } from "../lib/generation-task-repository";
import { createTestProject, createTestUser } from "../test/setup";
import {
  beginProviderSubmission,
  clearTerminalDeliveries,
  loadDelivery,
  MAX_CHECKPOINT_BYTES,
  saveDelivery,
} from "./delivery-checkpoint";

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
  expect(await beginProviderSubmission(task)).toBe("saved");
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
          imageData: Buffer.alloc(MAX_CHECKPOINT_BYTES + 1),
          width: 1,
          height: 1,
          mimeType: "image/png",
          durationMs: 100,
        },
      ],
    }),
  ).toBe(false);
  expect(await db.select().from(generationAttempts)).toMatchObject([
    { status: "submitting", providerOutputs: null },
  ]);
});

it("rejects concurrent writes beyond the byte budget and releases capacity on a lost claim", async () => {
  const task = await setup();
  const delivery = {
    durationMs: 1,
    providerRequestId: null,
    images: [
      {
        imageData: Buffer.alloc(MAX_CHECKPOINT_BYTES),
        width: 1,
        height: 1,
        mimeType: "image/png",
        durationMs: 1,
      },
    ],
  };
  // The first four writes reserve the entire budget before yielding to the DB.
  const stale = { ...task, attemptCount: 2 };
  const pending = Array.from({ length: 4 }, () => saveDelivery(stale, delivery));
  const small = {
    ...delivery,
    images: [{ ...delivery.images[0], imageData: Buffer.from("image") }],
  };
  expect(await saveDelivery(task, small)).toBe(false);
  expect(await Promise.all(pending)).toEqual([false, false, false, false]);
  expect(await saveDelivery(task, small)).toBe(true);
  expect(await db.select().from(generationAttempts)).toHaveLength(1);
});

it("clears a queued legacy task's checkpoint immediately on cancellation", async () => {
  const task = await setup();
  expect(
    await saveDelivery(task, {
      durationMs: 1,
      providerRequestId: null,
      images: [
        {
          imageData: Buffer.from("image"),
          width: 1,
          height: 1,
          mimeType: "image/png",
          durationMs: 1,
        },
      ],
    }),
  ).toBe(true);
  await new GenerationTaskRepository().requeueTask(task);
  expect(await cancelGenerationTasks({ userId: task.userId, taskIds: [task.id] })).toMatchObject([
    { status: "cancelled" },
  ]);
  expect(await db.select().from(generationAttempts)).toHaveLength(0);
});
