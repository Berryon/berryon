import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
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
