import { randomUUID } from "node:crypto";
import { MAX_UPLOAD_SIZE } from "@repo/shared";
import { eq } from "drizzle-orm";
import fc from "fast-check";
import { afterEach, expect, it, vi } from "vitest";
import { db, getDb } from "../db";
import { balanceLedger, generationAttempts, generationTasks } from "../db/schema";
import { MockAIService, MockR2Service } from "../test/mocks";
import { createTestProject, createTestUser } from "../test/setup";
import { executeTask } from "../worker/execute-task";
import { createFalTaskRunner } from "./fal-task-runner";
import * as finalization from "./generation-task-finalization";
import { GenerationTaskRepository } from "./generation-task-repository";

afterEach(() => vi.restoreAllMocks());

async function setup(
  type: "image_generate" | "video_generate" | "video_edit" = "image_generate",
  numberOfImages = 1,
  provider = "fal",
) {
  const user = await createTestUser({ balanceMicroUsd: 0 });
  const project = await createTestProject(user.id);
  const id = randomUUID();
  const model = type === "image_generate" ? "nano-banana-2" : "happy-horse";
  await db.insert(generationTasks).values({
    id,
    userId: user.id,
    projectId: project.id,
    type,
    provider,
    providerModel: model,
    requestPayload: {
      projectId: project.id,
      prompt: "test",
      ...(type === "image_generate" ? { numberOfImages } : {}),
      model,
      ...(type === "video_edit"
        ? {
            videoUrl: "https://example.org/input.mp4",
            inputWidth: 1280,
            inputHeight: 720,
            inputDuration: 5,
            resolution: "720p",
          }
        : {}),
    },
    reservedMicroUsd: 50,
    reservationStatus: "reserved",
  });
  const aiService = new MockAIService();
  aiService.setProviderRequestId(randomUUID());
  const storage = new MockR2Service();
  const repository = new GenerationTaskRepository();
  const runner = () =>
    createFalTaskRunner({
      aiService,
      r2Service: storage,
      providerConcurrency: { fal: 1, apimart: 1 },
      logger: { log: () => {} },
    });
  let clock = Date.now();
  const claim = () => {
    clock += 61_000;
    return repository.claimNextQueuedTask({ staleAfterMs: 60_000, now: new Date(clock) });
  };
  const current = () => repository.getTaskById(id);
  const refunds = () => db.select().from(balanceLedger).where(eq(balanceLedger.userId, user.id));
  return { aiService, storage, runner, claim, current, refunds, repository };
}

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
    const database = getDb();
    const transaction = database.transaction.bind(database);
    vi.spyOn(database, "transaction").mockImplementationOnce((callback, config) =>
      transaction(async (tx) => {
        await callback(tx);
        throw new Error("forced rollback");
      }, config),
    );
    expect(await runner()(first!)).toMatchObject({ status: "retryable" });
    expect(storage.getDeleteCalls()).toEqual([storage.getUploadCalls()[0].key]);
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
    expect(storage.getUploadCalls()[1].data).toEqual(storage.getUploadCalls()[0].data);
    expect(await db.select().from(generationAttempts)).toHaveLength(0);
    expect(await refunds()).toHaveLength(0);
  },
);

it("retains media and logs when a completion cannot be reconciled", async () => {
  const { claim, runner, storage } = await setup();
  const task = await claim();
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(finalization, "finalizeGenerationTaskSuccess").mockImplementationOnce(async () => {
    vi.spyOn(getDb(), "select").mockImplementationOnce(() => {
      throw new Error("unavailable");
    });
    throw new Error("ambiguous commit");
  });
  expect(await runner()(task!)).toMatchObject({ status: "retryable" });
  expect(storage.getDeleteCalls()).toEqual([]);
  expect(warn).toHaveBeenCalledWith(expect.stringContaining("retaining uploaded media"), {
    taskId: task!.id,
  });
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
