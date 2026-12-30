import { randomUUID } from "node:crypto";
import { MAX_UPLOAD_SIZE } from "@repo/shared";
import { eq, sql } from "drizzle-orm";
import fc from "fast-check";
import { afterEach, expect, it, vi } from "vitest";
import { db, getDb } from "../db";
import { generationAttempts, generationTasks } from "../db/schema";
import { setupFalTaskRunner as setup } from "../test/fal-task-runner-fixture";
import { MAX_CHECKPOINT_BYTES } from "../worker/delivery-checkpoint";
import { executeTask } from "../worker/execute-task";
import * as balance from "./balance-service";
import { reconcileGenerationUploads } from "./generated-image-upload";
import * as finalization from "./generation-task-finalization";
import * as mediaContext from "./media-byok-context";

afterEach(() => vi.restoreAllMocks());

it("bounds provider calls and refunds across crashes, requeues and delivery failures", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.constantFrom("crash", "requeue", "upload", "success", "provider"), {
        maxLength: 8,
      }),
      async (events) => {
        const { claim, runner, aiService, storage, repository, refunds, current } = await setup();
        // Follow every prefix with enough stale polls to exhaust all remaining claims.
        for (const event of [...events, "crash", "crash", "crash", "crash", "crash"]) {
          const task = await claim();
          if (!task) continue;
          expect(task.attemptCount).toBeLessThanOrEqual(3);
          if (event === "crash") continue;
          if (event === "requeue") {
            await repository.requeueTask(task);
            continue;
          }
          storage.setFailure(event === "upload");
          aiService.setFailure(event === "provider", "network timeout");
          const result = await runner()(task);
          if (result.status === "retryable") await repository.requeueTask(task);
        }
        expect(aiService.getGenerateCalls().length).toBeLessThanOrEqual(3);
        const task = await current();
        expect(["succeeded", "failed"]).toContain(task?.status);
        expect(await refunds()).toHaveLength(task?.status === "failed" ? 1 : 0);
      },
    ),
    { numRuns: 25 },
  );
});

it("survives four consecutive upload failures with one generation and one refund", async () => {
  const { claim, runner, aiService, storage, repository, refunds, current } = await setup();
  storage.setFailure(true);
  for (let i = 0; i < 5; i++) {
    const task = await claim();
    if (!task) continue;
    const result = await runner()(task);
    if (result.status === "retryable") await repository.requeueTask(task);
  }
  expect(storage.getUploadCalls()).toHaveLength(4);
  expect(aiService.getGenerateCalls()).toHaveLength(1);
  expect(await current()).toMatchObject({
    status: "failed",
    reservationStatus: "refunded",
    chargedMicroUsd: 0,
  });
  expect(await refunds()).toMatchObject([{ amountMicroUsd: 50 }]);
});

it("never deletes committed output after a lost acknowledgement, for any media type or batch size", async () => {
  const commit = finalization.finalizeGenerationTaskSuccess;
  vi.spyOn(finalization, "finalizeGenerationTaskSuccess").mockImplementation(async (...args) => {
    await commit(...args);
    throw new Error("lost commit acknowledgement");
  });
  await fc.assert(
    fc.asyncProperty(
      fc.constantFrom("image_generate", "video_generate", "video_edit"),
      fc.integer({ min: 1, max: 4 }),
      async (type, count) => {
        const { claim, runner, storage, current, refunds } = await setup(type, count);
        const task = await claim();
        const result = await runner()(task!);
        expect(await current()).toMatchObject({
          status: "succeeded",
          reservationStatus: "consumed",
        });
        expect(storage.getDeleteCalls()).toEqual([]);
        expect(storage.getUploadCalls()).toHaveLength(type === "image_generate" ? count : 1);
        expect(await refunds()).toHaveLength(0);
        expect(result).toEqual({ status: "succeeded" });
      },
    ),
    {
      numRuns: 12,
      examples: [
        ["image_generate", 1],
        ["video_generate", 1],
        ["video_edit", 1],
      ],
    },
  );
});

it.each(["image_generate", "video_generate", "video_edit"] as const)(
  "a fresh worker resumes %s after a real settlement rollback",
  async (type) => {
    const { claim, runner, storage, aiService, current, refunds } = await setup(type);
    const first = await claim();
    const consume = balance.consumeTaskReservation;
    vi.spyOn(balance, "consumeTaskReservation").mockImplementationOnce(async (...args) => {
      await consume(...args);
      throw new Error("forced rollback");
    });
    expect(await runner()(first!)).toMatchObject({ status: "retryable" });
    expect(storage.getDeleteCalls()).toEqual([]);
    expect(await current()).toMatchObject({ status: "running", reservationStatus: "reserved" });
    // Simulate a crash before executeTask requeues the checkpointed task.
    const second = await claim();
    expect(await runner()(second!)).toEqual({ status: "succeeded" });
    expect(await current()).toMatchObject({
      status: "succeeded",
      reservationStatus: "consumed",
      attemptCount: 2,
    });
    expect([
      ...aiService.getGenerateCalls(),
      ...aiService.getVideoCalls(),
      ...aiService.getEditVideoCalls(),
    ]).toHaveLength(1);
    expect(storage.getUploadCalls()).toHaveLength(1);
    expect((await current())?.results?.[0].url).toContain(storage.getUploadCalls()[0].key);
    expect(storage.getDeleteCalls()).toEqual([]);
    expect(await db.select().from(generationAttempts)).toHaveLength(0);
    expect(await refunds()).toHaveLength(0);
  },
);

it("retains media and logs when a completion cannot be reconciled", async () => {
  const { claim, runner, storage } = await setup();
  const task = await claim();
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(finalization, "finalizeGenerationTaskSuccess").mockImplementationOnce(async () => {
    vi.spyOn(getDb(), "transaction").mockImplementationOnce(() => {
      throw new Error("unavailable");
    });
    throw new Error("ambiguous commit");
  });
  expect(await runner()(task!)).toMatchObject({ status: "deferred" });
  expect(storage.getDeleteCalls()).toEqual([]);
  expect(warn).toHaveBeenCalledWith(expect.stringContaining("retaining uploaded media"), {
    taskId: task!.id,
  });
});

it("preserves a receipt when its acknowledgement is lost and settlement rolls back", async () => {
  const { claim, runner, aiService, storage, current, refunds } = await setup();
  const task = (await claim())!;
  aiService.setProviderRequestId(null);
  const database = getDb();
  const transaction = database.transaction.bind(database);
  vi.spyOn(database, "transaction")
    .mockImplementationOnce(transaction)
    .mockImplementationOnce(async (callback, config) => {
      await transaction(callback, config);
      throw new Error("lost checkpoint acknowledgement");
    });
  vi.spyOn(finalization, "finalizeGenerationTaskSuccess").mockRejectedValueOnce(
    new Error("rollback"),
  );
  expect(await runner()(task)).toEqual({ status: "deferred" });
  expect((await current())?.reservationStatus).toBe("reserved");
  expect(await runner()((await claim())!)).toEqual({ status: "succeeded" });
  expect(storage.getDeleteCalls()).toEqual([]);
  expect(storage.getUploadCalls()).toHaveLength(1);
  expect(aiService.getGenerateCalls()).toHaveLength(1);
  expect(await refunds()).toHaveLength(0);
});

it.each([true, false])("uses only verified Muse videos (snapshot present: %s)", async (present) => {
  const { claim, runner, aiService, refunds } = await setup("video_generate");
  const task = (await claim())!;
  const url = `https://cdn.berryon.ai/generation-prepared/muse/2026-12-18/${"a".repeat(64)}.mp4`;
  const model = "muse-video-2";
  const requestPayload = {
    operation: "video_generate",
    payload: {
      model,
      prompt: "move",
      aspectRatio: "16:9",
      duration: 5,
      referenceVideos: ["https://cdn.berryon.ai/assets/owner/source.mp4"],
      referenceVideoSeconds: [4.25],
    },
    ...(present && {
      executionSpec: {
        version: 1,
        adapterKind: "fal-video",
        endpoint: "meta/muse-video-2/video-to-video",
        input: { video_urls: [url] },
      },
    }),
  };
  const result = await runner()({ ...task, providerModel: model, requestPayload });
  if (present) {
    expect(result).toMatchObject({ status: "succeeded" });
    expect(aiService.getVideoCalls()).toMatchObject([
      { model, referenceVideos: [url], referenceVideoSeconds: [4.25] },
    ]);
    expect(await refunds()).toHaveLength(0);
  } else {
    expect(result).toMatchObject({ status: "failed" });
    expect(aiService.getVideoCalls()).toHaveLength(0);
    expect(await refunds()).toMatchObject([{ amountMicroUsd: 50 }]);
  }
});

it("retries a large video upload in place without writing video bytes to PostgreSQL", async () => {
  const { claim, runner, aiService, storage } = await setup("video_generate");
  const video = vi.spyOn(aiService, "generateVideo").mockResolvedValue({
    videoData: Buffer.alloc(MAX_UPLOAD_SIZE + 1),
    mimeType: "video/mp4",
    durationMs: 100,
  });
  const upload = vi
    .spyOn(storage, "upload")
    .mockRejectedValueOnce(new Error("storage unavailable"));
  const task = await claim();
  expect(await runner()(task!)).toEqual({ status: "succeeded" });
  expect(video).toHaveBeenCalledOnce();
  expect(upload).toHaveBeenCalledTimes(2);
  expect(await db.select().from(generationAttempts)).toHaveLength(0);
});

it("requeues APIMart delivery and reuses the original result and request ID", async () => {
  const { claim, runner, aiService, storage, repository, current } = await setup(
    "image_generate",
    2,
    "apimart",
  );
  const run = async () => {
    const task = await claim();
    if (!task) throw new Error("Expected a due task");
    await executeTask(task, {
      runTask: runner(),
      repository,
      heartbeatIntervalMs: 5000,
      logger: { log: () => {}, error: () => {} },
    });
  };
  storage.setFailure(true);
  await run();
  const queued = await current();
  expect(queued).toMatchObject({
    status: "queued",
    providerRequestId: expect.any(String),
    nextAttemptAt: expect.any(Date),
  });
  expect(await repository.claimNextQueuedTask({ staleAfterMs: 60_000 })).toBeNull();
  storage.setFailure(false);
  await run();
  expect(await current()).toMatchObject({
    status: "succeeded",
    providerRequestId: queued?.providerRequestId,
    reservationStatus: "consumed",
  });
  expect(aiService.getGenerateCalls()).toHaveLength(1);
  expect(storage.getUploadCalls().map(({ data }) => data.toString())).toEqual([
    "mock-image-data-0",
    "mock-image-data-1",
    "mock-image-data-0",
    "mock-image-data-1",
  ]);
  expect(await db.select().from(generationAttempts)).toHaveLength(0);
});

it.each(["image_generate", "video_generate", "video_edit"] as const)(
  "deletes only the stale %s worker's uploads after another claim succeeds",
  async (type) => {
    const { claim, runner, storage, current, refunds } = await setup(type, 2);
    const stale = await claim();
    const winner = await claim();
    expect(await runner()(winner!)).toEqual({ status: "succeeded" });
    const winningKeys = storage.getUploadCalls().map(({ key }) => key);
    expect(await runner()(stale!)).toEqual({ status: "deferred" });
    expect(storage.getUploadCalls()).toHaveLength(winningKeys.length);
    // An upload started by a previous worker version can still arrive after settlement.
    const staleKeys = winningKeys.map(() => randomUUID());
    const keys = new Map(
      [...winningKeys, ...staleKeys].map((key) => [key, `https://img.berryon.ai/${key}`] as const),
    );
    expect(await reconcileGenerationUploads(stale!, keys, storage)).toBe("lost");
    expect(storage.getDeleteCalls()).toEqual(staleKeys);
    expect((await current())?.results?.map(({ url }) => url)).toEqual(
      winningKeys.map((key) => `https://img.berryon.ai/${key}`),
    );
    expect(await refunds()).toHaveLength(0);
  },
);

it("cleans up a partially uploaded batch and resumes the entire batch in order", async () => {
  const { claim, runner, aiService, storage, current, refunds } = await setup("image_generate", 3);
  const upload = storage.upload.bind(storage);
  vi.spyOn(storage, "upload")
    .mockImplementationOnce(upload)
    .mockRejectedValueOnce(new Error("second upload failed"));
  expect(await runner()((await claim())!)).toMatchObject({ status: "retryable" });
  const partial = storage.getUploadCalls();
  expect(partial).toHaveLength(2);
  expect(storage.getDeleteCalls()).toEqual(expect.arrayContaining(partial.map(({ key }) => key)));
  expect(await runner()((await claim())!)).toEqual({ status: "succeeded" });
  expect(
    storage
      .getUploadCalls()
      .slice(2)
      .map(({ data }) => data.toString()),
  ).toEqual(["mock-image-data-0", "mock-image-data-1", "mock-image-data-2"]);
  expect((await current())?.results).toHaveLength(3);
  expect(aiService.getGenerateCalls()).toHaveLength(1);
  expect(await refunds()).toHaveLength(0);
  expect(await db.select().from(generationAttempts)).toHaveLength(0);
});

const outputs = generationAttempts.providerOutputs;
it.each([
  ["empty outputs", sql`'[]'::jsonb`],
  ["empty images", sql`jsonb_set(${outputs}, '{0,images}', '[]')`],
  [
    "invalid base64",
    sql`jsonb_set(${outputs}, '{0,images,0,imageData}', '"bW9jay1pbWFnZS1kYXRhLTA!"')`,
  ],
  [
    "changed bytes",
    sql`jsonb_set(${outputs}, '{0,images,0,imageData}', '"bW9jay1pbWFnZS1kYXRhLTE="')`,
  ],
  ["wrong length", sql`jsonb_set(${outputs}, '{0,images,0,byteLength}', '18')`],
  ["empty MIME", sql`jsonb_set(${outputs}, '{0,images,0,mimeType}', '""')`],
  ["wrong task type", sql`jsonb_set(${outputs}, '{0,taskType}', '"video_edit"')`],
  ["wrong fingerprint", null],
] as const)("rejects %s without regenerating, uploading or charging", async (_, corruption) => {
  const { claim, runner, aiService, storage, current, refunds } = await setup();
  storage.setFailure(true);
  expect(await runner()((await claim())!)).toMatchObject({ status: "retryable" });
  storage.setFailure(false);
  await db
    .update(generationAttempts)
    .set(corruption ? { providerOutputs: corruption } : { inputFingerprint: "0".repeat(64) });
  const second = await claim();
  expect(await runner()(second!)).toMatchObject({ status: "failed" });
  expect(await current()).toMatchObject({
    status: "failed",
    reservationStatus: "refunded",
    attemptCount: 2,
  });
  expect(await claim()).toBeNull();
  expect(aiService.getGenerateCalls()).toHaveLength(1);
  expect(storage.getUploadCalls()).toHaveLength(1);
  expect(await refunds()).toMatchObject([{ amountMicroUsd: 50 }]);
  expect(await db.select().from(generationAttempts)).toHaveLength(0);
});

it("keeps the bad checkpoint and reservation when a refund throws, then settles once", async () => {
  const { claim, runner, aiService, storage, current, refunds } = await setup("video_edit");
  storage.setFailure(true);
  expect(await runner()((await claim())!)).toMatchObject({ status: "retryable" });
  await db.update(generationAttempts).set({
    providerOutputs: sql`jsonb_set(${outputs}, '{0,video,sha256}', ${JSON.stringify("0".repeat(64))}::jsonb)`,
  });
  const refund = balance.refundTaskReservation;
  vi.spyOn(balance, "refundTaskReservation").mockImplementationOnce(async (...args) => {
    await refund(...args);
    throw new Error("refund interrupted");
  });
  await expect(runner()((await claim())!)).rejects.toThrow("refund interrupted");
  expect(await current()).toMatchObject({ status: "running", reservationStatus: "reserved" });
  expect(await refunds()).toHaveLength(0);
  expect(await db.select().from(generationAttempts)).toHaveLength(1);
  expect(await runner()((await claim())!)).toMatchObject({ status: "failed" });
  expect(await current()).toMatchObject({ status: "failed", reservationStatus: "refunded" });
  expect(await refunds()).toMatchObject([{ amountMicroUsd: 50 }]);
  expect(aiService.getEditVideoCalls()).toHaveLength(1);
  expect(storage.getUploadCalls()).toHaveLength(1);
  expect(await db.select().from(generationAttempts)).toHaveLength(0);
});

it("backs off once for an oversized video, then refunds once if both uploads fail", async () => {
  const { claim, runner, aiService, storage, current, refunds } = await setup("video_generate");
  const video = vi.spyOn(aiService, "generateVideo").mockResolvedValue({
    videoData: Buffer.alloc(MAX_CHECKPOINT_BYTES + 1),
    mimeType: "video/mp4",
    durationMs: 100,
  });
  const times: number[] = [];
  vi.spyOn(storage, "upload").mockImplementation(async () => {
    times.push(performance.now());
    throw new Error("storage unavailable");
  });
  expect(await runner()((await claim())!)).toMatchObject({ status: "failed" });
  expect(video).toHaveBeenCalledOnce();
  expect(times).toHaveLength(2);
  expect(times[1] - times[0]).toBeGreaterThanOrEqual(1990);
  expect(await claim()).toBeNull();
  expect(await current()).toMatchObject({ status: "failed", reservationStatus: "refunded" });
  expect(await refunds()).toMatchObject([{ amountMicroUsd: 50 }]);
  expect(await db.select().from(generationAttempts)).toHaveLength(0);
});

it("rejects a changed upload reference without settling or deleting the substituted object", async () => {
  const { claim, runner, aiService, storage, current, refunds } = await setup();
  vi.spyOn(finalization, "finalizeGenerationTaskSuccess").mockRejectedValueOnce(
    new Error("rollback"),
  );
  expect(await runner()((await claim())!)).toMatchObject({ status: "retryable" });
  const key = storage.getUploadCalls()[0].key;
  await db.update(generationAttempts).set({
    providerOutputs: sql`replace(${outputs}::text, ${key}, 'other/image.png')::jsonb`,
  });
  expect(await runner()((await claim())!)).toMatchObject({ status: "failed" });
  expect((await current())?.reservationStatus).toBe("refunded");
  expect(await refunds()).toMatchObject([{ amountMicroUsd: 50 }]);
  expect(storage.getDeleteCalls()).toEqual([]);
  expect(aiService.getGenerateCalls()).toHaveLength(1);
  expect(storage.getUploadCalls()).toHaveLength(1);
});

it("does not dispatch a stale task after waiting for the provider gate", async () => {
  const { claim, runner, aiService } = await setup();
  const first = (await claim())!;
  const another = await setup();
  const second = (await another.claim())!;
  const run = runner();
  let signalEntered!: () => void;
  let resume!: () => void;
  const entered = new Promise<void>((resolve) => {
    signalEntered = resolve;
  });
  const resumed = new Promise<void>((resolve) => {
    resume = resolve;
  });
  const generate = aiService.generateImages.bind(aiService);
  const calls = vi.spyOn(aiService, "generateImages").mockImplementationOnce(async (params) => {
    signalEntered();
    await resumed;
    return generate(params);
  });
  const active = run(first);
  await entered;
  // The second callback runs synchronously until it reaches the occupied gate.
  const enqueue = vi.spyOn(mediaContext, "runWithUserMediaByok");
  const queued = run(second);
  try {
    await vi.waitFor(() => expect(enqueue).toHaveReturnedTimes(1));
    await finalization.finalizeGenerationTaskFailure(second, {
      errorCode: "GENERATION_DELIVERY_TIMEOUT",
      errorMessage: "lost",
      durationMs: 0,
    });
  } finally {
    resume();
  }
  await active;
  expect(await queued).toMatchObject({ status: "deferred" });
  expect(calls).toHaveBeenCalledTimes(1);
  expect(await another.refunds()).toHaveLength(1);
});

it("does not resubmit a legacy running task missing a checkpoint on upgrade", async () => {
  const { claim, runner, aiService, refunds } = await setup();
  const first = (await claim())!;
  await db.delete(generationAttempts).where(eq(generationAttempts.taskId, first.id));
  await db
    .update(generationTasks)
    .set({ providerRequestId: "already-accepted" })
    .where(eq(generationTasks.id, first.id));
  expect(await runner()((await claim())!)).toMatchObject({ status: "failed" });
  expect(aiService.getGenerateCalls()).toHaveLength(0);
  expect(await refunds()).toHaveLength(1);
});

it("does not reopen an ambiguous network failure without a request ID", async () => {
  const { claim, runner, aiService, refunds } = await setup();
  aiService.setFailure(true, "network timeout");
  expect(await runner()((await claim())!)).toMatchObject({ status: "failed" });
  expect(await claim()).toBeNull();
  expect(await refunds()).toHaveLength(1);
});

it.each([null, "accepted-by-legacy"])(
  "never advances a prepared row over a skipped legacy claim (%s)",
  async (providerRequestId) => {
    const { claim, runner, aiService, repository, refunds } = await setup();
    const first = (await claim())!;
    vi.spyOn(aiService, "generateImages").mockRejectedValueOnce(
      Object.assign(new Error("rate limited"), { status: 429 }),
    );
    expect(await runner()(first)).toMatchObject({ status: "retryable" });
    await repository.requeueTask(first);
    // A worker predating the recovery table ran the second claim and requeued
    // after failing to download a paid result. It did not touch the prepared row.
    await db
      .update(generationTasks)
      .set({ attemptCount: 2, providerRequestId })
      .where(eq(generationTasks.id, first.id));
    const third = (await claim())!;
    expect(third.attemptCount).toBe(3);
    expect(await runner()(third)).toMatchObject({ status: "failed" });
    expect(aiService.generateImages).toHaveBeenCalledTimes(1);
    expect(await refunds()).toHaveLength(1);
  },
);
