import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";
import { db } from "../db";
import { generationAttempts, generationTasks } from "../db/schema";
import { cancelGenerationTasks } from "../lib/generation-task-cancellation";
import { GenerationTaskRepository } from "../lib/generation-task-repository";
import { runWithUserMediaByok } from "../lib/media-byok-context";
import { createProviderRequestIdRecorder } from "../lib/provider-request-id-recorder";
import { createTestProject, createTestUser } from "../test/setup";
import {
  beginProviderSubmission,
  clearTerminalDeliveries,
  loadDelivery,
  MAX_CHECKPOINT_BYTES,
  saveDelivery,
  saveUploadedDelivery,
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

it.each([true, false])(
  "gives a result saved for an older request its full day only in self-host mode (%s)",
  async (selfHost) => {
    vi.stubEnv("SELF_HOST_MODE", String(selfHost));
    try {
      const task = await setup();
      const [before] = await db.select().from(generationAttempts);
      const image = {
        imageData: Buffer.from([1]),
        width: 1,
        height: 1,
        mimeType: "image/png",
        durationMs: 1,
      };
      expect(
        await saveDelivery(task, {
          providerRequestId: randomUUID(),
          durationMs: 1,
          images: [image],
        }),
      ).toBe(true);
      const [after] = await db.select().from(generationAttempts);
      expect(after.providerDeadlineAt?.getTime()).toBe(
        selfHost
          ? before.createdAt.getTime() + 24 * 60 * 60_000
          : before.providerDeadlineAt?.getTime(),
      );
    } finally {
      vi.unstubAllEnvs();
    }
  },
);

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

it.each(["false", "true"])(
  "keeps Docker leases and gates request recovery with SELF_HOST_MODE=%s",
  async (mode) => {
    vi.stubEnv("SELF_HOST_MODE", mode);
    try {
      const first = await setup();
      const requestId = randomUUID();
      await runWithUserMediaByok({ apimartApiKey: "personal" }, async () => {
        const recorder = createProviderRequestIdRecorder(first);
        recorder.record(requestId);
        await recorder.flush();
      });
      const repo = new GenerationTaskRepository();
      expect(await repo.claimNextQueuedTask({ staleAfterMs: 300000 })).toBeNull();
      const next = await repo.claimNextQueuedTask({
        staleAfterMs: 300000,
        now: new Date(Date.now() + 301000),
      });
      expect(next?.providerRequestId).toBe(requestId);
      const result = await loadDelivery(next!);
      if (mode === "false") {
        expect(result).toBe("invalid");
        expect(await db.select().from(generationAttempts)).toMatchObject([
          { status: "submitting", number: 1, providerOutputs: null },
        ]);
        return;
      }
      expect(result).toMatchObject({ recovery: { requestId } });
      expect(
        await loadDelivery({
          ...next!,
          requestPayload: { ...next!.requestPayload, prompt: "changed" },
        }),
      ).toBe("invalid");
      expect(await beginProviderSubmission(next!)).toBe("lost");
      const delivery = {
        images: [
          {
            imageData: Buffer.from("output"),
            width: 1,
            height: 1,
            mimeType: "image/png",
            durationMs: 1,
          },
        ],
        durationMs: 1,
        providerRequestId: requestId,
      };
      expect(await saveDelivery(first, delivery)).toBe(false);
      const third = await repo.claimNextQueuedTask({
        staleAfterMs: 300000,
        now: new Date(Date.now() + 602000),
      });
      const fourth = await repo.claimNextQueuedTask({
        staleAfterMs: 300000,
        now: new Date(Date.now() + 903000),
      });
      expect(fourth?.attemptCount).toBe(4);
      expect(await loadDelivery(fourth!)).toMatchObject({ recovery: { requestId } });
      expect(await saveDelivery(third!, delivery)).toBe(false);
      expect(await saveDelivery(fourth!, delivery)).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  },
);

it.each(["bytes", "receipt"])(
  "reclaims %s saved on attempt three, even after another crash",
  async (kind) => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    try {
      const first = await setup();
      const record = createProviderRequestIdRecorder(first);
      await runWithUserMediaByok({ apimartApiKey: "personal" }, async () => record.record("paid"));
      const active = new Map([[first.id, Promise.resolve()]]);
      const repo = new GenerationTaskRepository(db, undefined, active);
      const reclaim = (n: number) =>
        repo.claimNextQueuedTask({ staleAfterMs: 60000, now: new Date(Date.now() + 61000 * n) });
      expect(await reclaim(1)).toBeNull();
      active.clear();
      await reclaim(1);
      const third = (await reclaim(2))!;
      const base = { durationMs: 1, providerRequestId: "paid" };
      const image = { width: 1, height: 1, mimeType: "image/png" };
      if (kind === "bytes")
        expect(
          await saveDelivery(third, {
            ...base,
            images: [{ ...image, durationMs: 1, imageData: Buffer.from("image") }],
          }),
        ).toBe(true);
      else
        expect(
          await saveUploadedDelivery(third, {
            ...base,
            images: [{ ...image, r2Key: "key", r2Url: "https://example.org/key", fileSize: 5 }],
          }),
        ).toBe("saved");
      for (const n of [3, 4]) {
        const next = (await reclaim(n))!;
        expect(next.attemptCount).toBe(n + 1);
        expect(await loadDelivery(next)).toMatchObject(
          kind === "bytes" ? base : { uploaded: base },
        );
        expect(await beginProviderSubmission(next)).toBe("lost");
      }
    } finally {
      vi.unstubAllEnvs();
    }
  },
);
