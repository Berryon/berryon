import { eq } from "drizzle-orm";
import { afterEach, expect, it, vi } from "vitest";
import { db } from "../db";
import { generationAttempts, generationTasks } from "../db/schema";
import { setupFalTaskRunner as setup } from "../test/fal-task-runner-fixture";
import { MAX_CHECKPOINT_BYTES } from "../worker/delivery-checkpoint";
import * as balance from "./balance-service";
import { uploadGeneratedImages } from "./generated-image-upload";
import * as finalization from "./generation-task-finalization";

afterEach(() => vi.restoreAllMocks());

it("times out on a locked cleanup row and retains the object without blocking on a write", async () => {
  const { claim, runner, aiService, storage, current, refunds } = await setup();
  aiService.setProviderRequestId(null);
  const task = await claim();
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(finalization, "finalizeGenerationTaskSuccess").mockRejectedValueOnce(
    new Error("lost connection"),
  );
  await db.transaction(async (tx) => {
    await tx.select().from(generationTasks).where(eq(generationTasks.id, task!.id)).for("update");
    expect(await runner()(task!)).toEqual({ status: "deferred" });
  });
  expect(storage.getUploadCalls()).toHaveLength(1);
  expect(storage.getDeleteCalls()).toEqual([]);
  expect(warn).toHaveBeenCalledWith(expect.stringContaining("retaining uploaded media"), {
    taskId: task!.id,
  });
  expect(await current()).toMatchObject({ status: "running", reservationStatus: "reserved" });
  expect(await refunds()).toHaveLength(0);
  expect(await runner()((await claim())!)).toEqual({ status: "succeeded" });
  expect(await current()).toMatchObject({
    status: "succeeded",
    reservationStatus: "consumed",
    attemptCount: 2,
    results: [{ url: expect.stringContaining(storage.getUploadCalls()[0].key) }],
  });
  expect(await refunds()).toHaveLength(0);
  expect(storage.getDeleteCalls()).toEqual([]);
  expect(await db.select().from(generationAttempts)).toHaveLength(0);
  expect(aiService.getGenerateCalls()).toHaveLength(1);
  expect(storage.getUploadCalls()).toHaveLength(1);
});

it.each(["running", "succeeded"])(
  "protects the receipt adopted by a %s successor",
  async (state) => {
    const { claim, runner, aiService, storage, current, refunds } = await setup(
      "image_generate",
      2,
    );
    const first = (await claim())!;
    let successor: typeof first;
    const finalize = finalization.finalizeGenerationTaskSuccess;
    vi.spyOn(finalization, "finalizeGenerationTaskSuccess").mockImplementationOnce(
      async (...args) => {
        successor = (await claim())!;
        if (state === "succeeded")
          expect(await runner()(successor)).toEqual({ status: "succeeded" });
        return finalize(...args);
      },
    );
    expect(await runner()(first)).toEqual({ status: "deferred" });
    expect((await current())?.status).toBe(state);
    if (state === "running") expect(await runner()(successor!)).toEqual({ status: "succeeded" });
    expect((await current())?.results?.map(({ url }) => url)).toEqual(
      storage.getUploadCalls().map(({ key }) => `https://img.berryon.ai/${key}`),
    );
    expect(aiService.getGenerateCalls()).toHaveLength(1);
    expect(storage.getUploadCalls()).toHaveLength(2);
    expect(storage.getDeleteCalls()).toEqual([]);
    expect(await refunds()).toHaveLength(0);
  },
);

it("blocks a stale owner before calling the provider or uploading", async () => {
  const { claim, runner, storage, current, refunds } = await setup();
  const first = (await claim())!;
  const second = (await claim())!;
  expect(await runner()(first)).toEqual({ status: "deferred" });
  expect(await db.select().from(generationAttempts)).toMatchObject([
    { status: "prepared", number: 2, providerOutputs: null },
  ]);
  expect(await runner()(second)).toEqual({ status: "succeeded" });
  expect(storage.getUploadCalls()).toHaveLength(1);
  const [winner] = storage.getUploadCalls();
  expect(storage.getDeleteCalls()).toEqual([]);
  expect((await current())?.results?.[0].url).toContain(winner.key);
  expect(await refunds()).toHaveLength(0);
});

it("rolls back exhausted-claim settlement when the refund throws and safely retries", async () => {
  const { claim, current, refunds } = await setup();
  for (let attempt = 1; attempt <= 3; attempt++) {
    expect((await claim())?.attemptCount).toBe(attempt);
  }
  const exhausted = await current();
  const refund = balance.refundTaskReservation;
  vi.spyOn(balance, "refundTaskReservation").mockImplementationOnce(async (...args) => {
    await refund(...args);
    throw new Error("refund interrupted");
  });
  await expect(claim()).rejects.toThrow("refund interrupted");
  expect(await current()).toEqual(exhausted);
  expect(await refunds()).toHaveLength(0);
  expect(await claim()).toBeNull();
  expect(await claim()).toBeNull();
  expect(await current()).toMatchObject({
    status: "failed",
    reservationStatus: "refunded",
    attemptCount: 3,
  });
  expect(await refunds()).toMatchObject([{ amountMicroUsd: 50 }]);
});

it("discards a stale partial batch without touching the winning images", async () => {
  const { claim, runner, storage } = await setup("image_generate", 2);
  const stale = await claim();
  expect(await runner()((await claim())!)).toEqual({ status: "succeeded" });
  const winnerKeys = storage.getUploadCalls().map(({ key }) => key);
  const upload = vi
    .spyOn(storage, "upload")
    .mockRejectedValueOnce(new Error("storage unavailable"));
  const image = {
    imageData: Buffer.from("image"),
    width: 1,
    height: 1,
    mimeType: "image/png",
    durationMs: 1,
  };
  expect(await uploadGeneratedImages(stale!, [image, image], storage)).toBe("lost");
  expect(storage.getDeleteCalls()).toEqual(upload.mock.calls.map(([{ key }]) => key));
  for (const key of winnerKeys) expect(storage.getDeleteCalls()).not.toContain(key);
});

it.each([false, true])(
  "does not regenerate a partial oversized batch after a cleanup timeout (also lock attempt: %s)",
  async (lockAttempt) => {
    const { claim, runner, aiService, storage, current, refunds } = await setup(
      "image_generate",
      2,
    );
    aiService.setProviderRequestId(null);
    const generate = aiService.generateImages.bind(aiService);
    vi.spyOn(aiService, "generateImages").mockImplementation(async (params) => {
      const generated = await generate(params);
      generated.images[0].imageData = Buffer.alloc(MAX_CHECKPOINT_BYTES + 1);
      return generated;
    });
    const first = (await claim())!;
    const upload = storage.upload.bind(storage);
    await expect(
      db.transaction(async (tx) => {
        const lockUntilCancellationRollsBack = async () => {
          await tx
            .select()
            .from(generationTasks)
            .where(eq(generationTasks.id, first.id))
            .for("update");
          if (lockAttempt)
            await tx
              .select()
              .from(generationAttempts)
              .where(eq(generationAttempts.taskId, first.id))
              .for("update");
          throw new Error("second upload failed");
        };
        vi.spyOn(storage, "upload")
          .mockImplementationOnce(upload)
          .mockImplementationOnce(lockUntilCancellationRollsBack);
        expect(await runner()(first)).toEqual({ status: "deferred" });
        throw new Error("rollback cancellation");
      }),
    ).rejects.toThrow("rollback cancellation");
    expect(storage.getUploadCalls()).toHaveLength(1);
    expect(storage.getDeleteCalls()).toEqual([]);
    expect(await current()).toMatchObject({ status: "running", reservationStatus: "reserved" });
    expect(await refunds()).toHaveLength(0);
    const result = await runner()((await claim())!);
    expect(aiService.getGenerateCalls()).toHaveLength(1);
    expect(result.status).toBe("failed");
    expect(await current()).toMatchObject({ status: "failed", reservationStatus: "refunded" });
    expect(await refunds()).toMatchObject([{ amountMicroUsd: 50 }]);
    expect(await claim()).toBeNull();
    expect(await db.select().from(generationAttempts)).toHaveLength(0);
  },
);
