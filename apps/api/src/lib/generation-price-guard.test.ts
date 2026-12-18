import { randomUUID } from "node:crypto";
import { MUSE_VIDEO_2_PROMO_END_MS } from "@repo/shared";
import { eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";
import { getDb } from "../db";
import { balanceLedger, generationTasks } from "../db/schema";
import { env } from "../env";
import { createTestUser } from "../test/setup";
import { retryGenerationTasks, submitGenerationTask } from "./generation-task-service";

const request = {
  prompt: "A blue boat",
  model: "seedream-4.5",
  aspectRatio: "1:1",
  imageSize: "2K",
  numberOfImages: 2,
} as const;
const aiService = {
  canExecuteModel: () => true,
  canExecuteProvider: (provider: string) => provider === "fal",
};

it("rejects more expensive retries without a new task or a debit", async () => {
  const db = getDb();
  const { id: userId } = await createTestUser({ balanceMicroUsd: 4_500_000 });
  const id = randomUUID();
  await db.insert(generationTasks).values({
    id,
    userId,
    type: "image_generate",
    status: "cancelled",
    priority: 0,
    requestPayload: { operation: "generate", payload: request },
    provider: "fal",
    providerModel: request.model,
    reservedMicroUsd: 95000,
    reservationStatus: "refunded",
    attemptCount: 1,
  });
  await expect(retryGenerationTasks({ userId, taskIds: [id], aiService })).rejects.toMatchObject({
    status: 409,
    code: "QUOTE_CHANGED",
    details: { microUsd: 96000 },
  });
  expect(await db.select().from(generationTasks)).toHaveLength(1);
  expect(await db.select().from(balanceLedger)).toHaveLength(0);
});

it("blocks paused routes atomically and records the user cap separately from the actual quote", async () => {
  const db = getDb();
  const { id: userId } = await createTestUser({ balanceMicroUsd: 4_500_000 });
  const submit = () =>
    submitGenerationTask(
      { userId, projectId: null, type: "image_generate", aiService, request },
      { approvedMicroUsd: 100000, approvalIsCap: true },
    );
  const original = env.GENERATION_PAUSED_MODELS;
  try {
    env.GENERATION_PAUSED_MODELS = "apimart/seedance-2.0, fal/seedream-4.5";
    await expect(submit()).rejects.toMatchObject({
      status: 503,
      code: "MODEL_PROVIDER_UNAVAILABLE",
    });
    expect(await db.select().from(generationTasks)).toHaveLength(0);
    expect(await db.select().from(balanceLedger)).toHaveLength(0);
    env.GENERATION_PAUSED_MODELS = "apimart/seedream-4.5";
    await submit();
    const [debit] = await db.select().from(balanceLedger);
    expect(debit.metadata).toMatchObject({
      pricingVersion: expect.stringMatching(/^[0-9a-f]{16}$/),
      approvedMicroUsd: 100000,
      quotedMicroUsd: 96000,
      estimatedSupplierMicroUsd: 80000,
    });
  } finally {
    env.GENERATION_PAUSED_MODELS = original;
  }
});

it("reprices new Muse tasks at the cutoff while preserving accepted debits on replay", async () => {
  const db = getDb();
  const { id: userId } = await createTestUser({ balanceMicroUsd: 4_500_000 });
  const before = MUSE_VIDEO_2_PROMO_END_MS - 1;
  const input = {
    type: "video_generate" as const,
    userId,
    projectId: null,
    aiService,
    request: {
      model: "muse-video-2" as const,
      prompt: "A blue boat",
      duration: 4,
      aspectRatio: "16:9" as const,
      atMs: before,
    },
  };
  const options = { approvedMicroUsd: 192_000, approvalIsCap: true, idempotencyKey: randomUUID() };
  const clock = vi.spyOn(Date, "now").mockReturnValue(before);
  try {
    await expect(
      submitGenerationTask(input, { idempotencyKey: options.idempotencyKey }),
    ).rejects.toMatchObject({
      status: 409,
      code: "QUOTE_CHANGED",
      details: { microUsd: 192_000 },
    });
    expect(await db.select().from(generationTasks)).toHaveLength(0);
    expect(await db.select().from(balanceLedger)).toHaveLength(0);
    const accepted = await submitGenerationTask(input, options);
    clock.mockReturnValue(MUSE_VIDEO_2_PROMO_END_MS);
    expect((await submitGenerationTask(input, { idempotencyKey: options.idempotencyKey })).id).toBe(
      accepted.id,
    );
    const stale = { ...options, idempotencyKey: randomUUID() };
    const changed = { status: 409, code: "QUOTE_CHANGED", details: { microUsd: 384_000 } };
    await expect(
      submitGenerationTask({ ...input, source: "ui" }, { idempotencyKey: stale.idempotencyKey }),
    ).rejects.toMatchObject(changed);
    await expect(submitGenerationTask(input, stale)).rejects.toMatchObject(changed);
    await db
      .update(generationTasks)
      .set({ status: "failed" })
      .where(eq(generationTasks.id, accepted.id));
    await expect(
      retryGenerationTasks({
        userId,
        taskIds: [accepted.id],
        retryRequestId: randomUUID(),
        aiService,
      }),
    ).rejects.toMatchObject(changed);
    expect(await db.select().from(generationTasks)).toHaveLength(1);
    const [debit, ...extra] = await db.select().from(balanceLedger);
    expect(extra).toHaveLength(0);
    expect(debit.metadata).toMatchObject({
      pricingAtMs: before,
      pricingMultiplier: 0.5,
      estimatedSupplierMicroUsd: 160_000,
      approvedMicroUsd: 192_000,
      quotedMicroUsd: 192_000,
      pricingVersion: expect.stringMatching(/^[0-9a-f]{16}$/),
    });
    await submitGenerationTask(input, { ...stale, approvedMicroUsd: 384_000 });
    const ledger = await db.select().from(balanceLedger);
    expect(ledger).toHaveLength(2);
    expect(ledger.map((entry) => entry.metadata)).toContainEqual(
      expect.objectContaining({
        pricingAtMs: MUSE_VIDEO_2_PROMO_END_MS,
        pricingMultiplier: 1,
        quotedMicroUsd: 384_000,
        estimatedSupplierMicroUsd: 320_000,
      }),
    );
  } finally {
    clock.mockRestore();
  }
});

it("keeps Agent Muse submissions independent of the UI price cap", async () => {
  const { id: userId } = await createTestUser({ balanceMicroUsd: 4_500_000 });
  await submitGenerationTask(
    {
      type: "video_generate",
      source: "agent",
      userId,
      projectId: null,
      aiService,
      request: { model: "muse-video-2", duration: 4, aspectRatio: "16:9", prompt: "A blue boat" },
    },
    { idempotencyKey: randomUUID() },
  );
  expect(await getDb().select().from(balanceLedger)).toHaveLength(1);
});
