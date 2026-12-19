import { setActivePricingTariffs, taskChargeReceiptSchema } from "@repo/shared";
import { eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";
import { db } from "../db";
import { aiImages, aiUsageHistory, balanceLedger, generationTasks, user } from "../db/schema";
import { MockAIService, MockR2Service } from "../test/mocks";
import { createTestUser } from "../test/setup";
import { createFalTaskRunner } from "./fal-task-runner";
import { finalizeGenerationTaskSuccess } from "./generation-task-finalization";
import { GenerationTaskRepository } from "./generation-task-repository";
import { submitGenerationTask } from "./generation-task-service";
import { getGenerationTaskStatusUpdates } from "./generation-task-status-service";
import { projectChargeReceipt } from "./task-charge-receipt";

it("settles three uploaded images from a four-image provider request exactly once", async () => {
  const account = await createTestUser({
    balanceMicroUsd: 1_000_000,
    planTier: "pro",
    subscriptionStatus: "active",
  });
  const aiService = new MockAIService();
  const r2Service = new MockR2Service();
  const threeImages = await new MockAIService().generateImages({
    prompt: "angles",
    numberOfImages: 3,
  });
  const generate = vi.spyOn(aiService, "generateImages").mockResolvedValue(threeImages);
  const submitted = await submitGenerationTask({
    type: "image_generate",
    userId: account.id,
    projectId: null,
    aiService,
    request: {
      model: "seedream-4.5",
      prompt: "angles",
      aspectRatio: "1:1",
      imageSize: "2K",
      numberOfImages: 4,
    },
  });
  const repo = new GenerationTaskRepository();
  const task = await repo.claimNextQueuedTask({ staleAfterMs: 30_000 });
  if (!task || task.id !== submitted.id) throw new Error("Missing submitted task");
  const run = createFalTaskRunner({
    aiService,
    r2Service,
    providerConcurrency: { fal: 1, apimart: 1 },
    logger: { log: vi.fn() },
  });
  expect(await run(task)).toEqual({ status: "succeeded" });
  expect(generate).toHaveBeenCalledWith(expect.objectContaining({ numberOfImages: 4 }));
  expect(r2Service.getUploadCalls()).toHaveLength(3);

  const saved = await repo.getTaskById(task.id);
  if (!saved?.results) throw new Error("Missing results");
  expect(saved.status).toBe("succeeded");
  expect(saved.results).toHaveLength(3);
  const reserved = task.reservedMicroUsd;
  expect(reserved).toBeGreaterThan(0);
  const perImage = reserved / 4;
  const charged = 3 * perImage;
  const counts = { requestedCount: 4, deliveredCount: 3 };
  const receipt = taskChargeReceiptSchema.parse(projectChargeReceipt(saved));
  expect(receipt).toEqual({
    reservationStatus: "consumed",
    reservedMicroUsd: reserved,
    chargedMicroUsd: charged,
    refundedMicroUsd: perImage,
    ...counts,
  });
  const [poll] = await getGenerationTaskStatusUpdates({ userId: account.id, taskIds: [task.id] });
  expect(poll.chargeReceipt).toEqual(receipt);
  expect(poll).not.toHaveProperty("requestPayload");

  const images = await db.select().from(aiImages);
  expect(images.map((image) => image.costMicroUsd)).toEqual([perImage, perImage, perImage]);
  // New upload keys ensure the task claim, not a unique storage key, rejects the replay.
  await expect(
    finalizeGenerationTaskSuccess(task, {
      images: images.map((image) => ({ ...image, r2Key: `retry/${image.r2Key}` })),
      durationMs: 1,
    }),
  ).rejects.toThrow("claim was lost");

  expect(await db.select().from(aiImages)).toHaveLength(3);
  expect(await db.select().from(aiUsageHistory)).toMatchObject([
    { chargedMicroUsd: charged, success: true },
  ]);
  const [owner] = await db.select().from(user).where(eq(user.id, account.id));
  expect(owner.balanceMicroUsd).toBe(account.balanceMicroUsd - charged);
  expect(
    await db.select().from(balanceLedger).where(eq(balanceLedger.type, "generation_refund")),
  ).toMatchObject([
    {
      amountMicroUsd: perImage,
      metadata: {
        taskId: task.id,
        reservedMicroUsd: reserved,
        chargedMicroUsd: charged,
        ...counts,
      },
    },
  ]);
});

it("executes a pinned catalog video spec without a process catalog", async () => {
  const account = await createTestUser({ balanceMicroUsd: 0 });
  const aiService = new MockAIService();
  const r2Service = new MockR2Service();
  const repository = new GenerationTaskRepository();
  const id = crypto.randomUUID();
  const executionSpec = {
    version: 1 as const,
    adapterKind: "apimart-video" as const,
    endpoint: "v1/videos/generations",
    input: {
      model: "seedance-3.0",
      prompt: "A harbor at dawn",
      duration: 8,
      size: "adaptive",
      resolution: "720p",
      generate_audio: true,
    },
  };
  const request = {
    prompt: "A harbor at dawn",
    model: "catalog-seedance-3.0",
    duration: 8,
    aspectRatio: "auto",
    resolution: "720p",
  };
  await db.insert(generationTasks).values({
    id,
    userId: account.id,
    type: "video_generate",
    provider: "apimart",
    providerModel: request.model,
    status: "queued",
    priority: 0,
    requestPayload: { ...request, executionSpec },
    reservedMicroUsd: 1,
    reservationStatus: "reserved",
  });
  try {
    setActivePricingTariffs(null);
    const task = await repository.claimNextQueuedTask({ staleAfterMs: 30_000 });
    if (!task) throw new Error("Expected catalog video task claim");
    const run = createFalTaskRunner({
      aiService,
      r2Service,
      providerConcurrency: { fal: 1, apimart: 1 },
      logger: { log: vi.fn() },
    });
    expect(await run(task)).toEqual({ status: "succeeded" });
    expect(aiService.getVideoCalls()).toEqual([{ ...request, executionSpec }]);
  } finally {
    setActivePricingTariffs(null);
  }
});
