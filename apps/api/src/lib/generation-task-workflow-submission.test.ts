import { type PricingTariffSnapshot, setActivePricingTariffs } from "@repo/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import { balanceLedger, generationDispatchOutbox, generationTasks } from "../db/schema";
import { createTestUser } from "../test/setup";
import { computePricingVersionHex } from "./pricing-version";

vi.mock("./generation-execution-engine", async (original) => ({
  ...(await original<typeof import("./generation-execution-engine")>()),
  getGenerationExecutionEngine: () => "cloudflare_workflow",
}));

import { isPromptModerationEnabled } from "./generation-prompt-moderation";
import { retryGenerationTasks, submitGenerationTask } from "./generation-task-service";

const aiService = {
  canExecuteModel: () => true,
  canExecuteProvider: () => true,
};

function submission(userId: string) {
  return {
    type: "image_generate" as const,
    userId,
    projectId: null,
    aiService,
    request: {
      prompt: "A stable command",
      model: "nano-banana-2" as const,
      aspectRatio: "1:1" as const,
      imageSize: "1K" as const,
      numberOfImages: 1,
    },
  };
}

describe("Cloudflare Workflow generation submission", () => {
  it("dispatches editable artwork through the configured Workflow exactly once", async () => {
    const account = await createTestUser({
      balanceMicroUsd: 4_500_000,
      planTier: "pro",
      subscriptionStatus: "active",
    });
    const base = submission(account.id);
    const command = {
      ...base,
      request: { ...base.request, model: "nano-banana-3" as const, editableSvg: true },
    };
    const options = { idempotencyKey: crypto.randomUUID() };
    const task = await submitGenerationTask(command, options);
    expect(task.executionEngine).toBe("cloudflare_workflow");
    expect((await submitGenerationTask(command, options)).id).toBe(task.id);
    const db = getDb();
    const [row] = await db.select().from(generationTasks).where(eq(generationTasks.id, task.id));
    expect(row?.requestPayload).toMatchObject({
      executionSpec: { adapterKind: "apimart-image", input: { task: "svg", n: 1 } },
    });
    expect(
      await db
        .select()
        .from(generationDispatchOutbox)
        .where(eq(generationDispatchOutbox.taskId, task.id)),
    ).toHaveLength(1);
    expect(
      await db.select().from(balanceLedger).where(eq(balanceLedger.userId, account.id)),
    ).toHaveLength(1);
  });

  it("requires a stable idempotency key", async () => {
    const account = await createTestUser({ balanceMicroUsd: 4_500_000 });

    await expect(submitGenerationTask(submission(account.id))).rejects.toMatchObject({
      status: 400,
      code: "IDEMPOTENCY_KEY_REQUIRED",
    });
  });

  it("rejects inline media before creating a task or reserving credits", async () => {
    const account = await createTestUser({ balanceMicroUsd: 4_500_000 });
    await expect(
      submitGenerationTask(
        {
          ...submission(account.id),
          request: {
            ...submission(account.id).request,
            referenceImages: ["data:image/png;base64,AAAA"],
          },
        },
        { idempotencyKey: crypto.randomUUID() },
      ),
    ).rejects.toMatchObject({ status: 400 });
    expect(
      await getDb().select().from(generationTasks).where(eq(generationTasks.userId, account.id)),
    ).toHaveLength(0);
    expect(
      await getDb().select().from(balanceLedger).where(eq(balanceLedger.userId, account.id)),
    ).toHaveLength(0);
  });

  it("rejects a fresh keyed Midjourney v8.2 prompt before creating a task or reservation", async () => {
    const account = await createTestUser({ balanceMicroUsd: 4_500_000 });
    vi.stubEnv("APIMART_API_KEY", "test-moderation-key");
    vi.stubEnv("GENERATION_PROMPT_MODERATION_IN_TEST", "1");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      throw new Error("Prompt moderation must not call APIMart");
    });
    try {
      expect(isPromptModerationEnabled()).toBe(true);
      await expect(
        submitGenerationTask(
          {
            ...submission(account.id),
            request: {
              model: "midjourney-v8.2",
              prompt: "x".repeat(1007),
              aspectRatio: "1:1",
              imageSize: "1K",
              numberOfImages: 4,
            },
          },
          { idempotencyKey: crypto.randomUUID() },
        ),
      ).rejects.toMatchObject({ status: 400, code: "MIDJOURNEY_PROMPT_TOO_LONG" });
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
      vi.unstubAllEnvs();
    }
    expect(
      await getDb().select().from(generationTasks).where(eq(generationTasks.userId, account.id)),
    ).toHaveLength(0);
    expect(
      await getDb().select().from(balanceLedger).where(eq(balanceLedger.userId, account.id)),
    ).toHaveLength(0);
  });

  it("replays one task, credit reservation, and dispatch outbox row", async () => {
    const db = getDb();
    const account = await createTestUser({
      balanceMicroUsd: 4_500_000,
      planTier: "pro",
      subscriptionStatus: "active",
    });
    const idempotencyKey = crypto.randomUUID();

    const [first, replay] = await Promise.all([
      submitGenerationTask(submission(account.id), { idempotencyKey }),
      submitGenerationTask(submission(account.id), { idempotencyKey }),
    ]);

    expect(replay.id).toBe(first.id);
    expect(first).toMatchObject({
      executionEngine: "cloudflare_workflow",
      executionPhase: "dispatching",
    });

    const tasks = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.userId, account.id));
    const outbox = await db
      .select()
      .from(generationDispatchOutbox)
      .where(eq(generationDispatchOutbox.taskId, first.id));
    const reservations = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, account.id));

    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({
      idempotencyKey,
      executionEngine: "cloudflare_workflow",
      workflowInstanceId: first.id,
      executionPhase: "dispatching",
      requestPayload: {
        executionSpec: {
          version: 1,
          adapterKind: "fal-image",
          endpoint: "fal-ai/nano-banana-2",
        },
      },
    });
    expect(outbox).toHaveLength(1);
    expect(
      reservations.filter(
        (record) =>
          record.metadata &&
          typeof record.metadata === "object" &&
          "taskId" in record.metadata &&
          record.metadata.taskId === first.id,
      ),
    ).toHaveLength(1);
  });

  it("rejects reusing a key for a different command", async () => {
    const account = await createTestUser({
      balanceMicroUsd: 4_500_000,
      planTier: "pro",
      subscriptionStatus: "active",
    });
    const idempotencyKey = crypto.randomUUID();

    await submitGenerationTask(submission(account.id), { idempotencyKey });

    await expect(
      submitGenerationTask(
        {
          ...submission(account.id),
          source: "marketing_tool",
        },
        { idempotencyKey },
      ),
    ).rejects.toMatchObject({
      status: 409,
      code: "IDEMPOTENCY_KEY_REUSED",
    });
  });

  it("replays an explicit retry as one new Workflow task", async () => {
    const db = getDb();
    const account = await createTestUser({
      balanceMicroUsd: 4_500_000,
      planTier: "pro",
      subscriptionStatus: "active",
    });
    const originalTaskId = crypto.randomUUID();
    await db.insert(generationTasks).values({
      id: originalTaskId,
      userId: account.id,
      type: "image_generate",
      status: "failed",
      requestPayload: {
        operation: "generate",
        payload: {
          prompt: "Retry this",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
      },
      provider: "fal",
      providerModel: "nano-banana-2",
      reservedMicroUsd: 18_000,
      reservationStatus: "refunded",
    });
    const retryRequestId = crypto.randomUUID();
    const retryInput = {
      userId: account.id,
      taskIds: [originalTaskId],
      retryRequestId,
      aiService,
    };

    const [first] = await retryGenerationTasks(retryInput);
    const [replay] = await retryGenerationTasks(retryInput);

    expect(replay?.id).toBe(first?.id);
    const tasks = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.userId, account.id));
    const outbox = await db.select().from(generationDispatchOutbox);
    const reservations = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, account.id));
    expect(tasks).toHaveLength(2);
    expect(outbox).toHaveLength(1);
    expect(
      reservations.filter(
        (record) =>
          record.metadata &&
          typeof record.metadata === "object" &&
          "taskId" in record.metadata &&
          record.metadata.taskId === first?.id,
      ),
    ).toHaveLength(1);
  });

  it("rejects retrying a stored oversized Midjourney prompt without a new task or reservation", async () => {
    const db = getDb();
    const account = await createTestUser({ balanceMicroUsd: 4_500_000 });
    const originalTaskId = crypto.randomUUID();
    await db.insert(generationTasks).values({
      id: originalTaskId,
      userId: account.id,
      type: "image_generate",
      status: "failed",
      requestPayload: {
        operation: "generate",
        payload: {
          model: "midjourney-v8.2",
          prompt: "x".repeat(1007),
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 4,
        },
      },
      provider: "apimart",
      providerModel: "midjourney-v8.2",
      reservedMicroUsd: 82_560,
      reservationStatus: "refunded",
    });
    await expect(
      retryGenerationTasks({
        userId: account.id,
        taskIds: [originalTaskId],
        retryRequestId: crypto.randomUUID(),
        aiService,
      }),
    ).rejects.toMatchObject({ status: 400, code: "MIDJOURNEY_PROMPT_TOO_LONG" });
    expect(
      await db.select().from(generationTasks).where(eq(generationTasks.userId, account.id)),
    ).toHaveLength(1);
    expect(
      await db.select().from(balanceLedger).where(eq(balanceLedger.userId, account.id)),
    ).toHaveLength(0);
  });
});

it("rejects a stale approval, a revision change before debit and a model pause without charging", async () => {
  const account = await createTestUser({
    balanceMicroUsd: 4_500_000,
    planTier: "pro",
    subscriptionStatus: "active",
  });
  const tariff: PricingTariffSnapshot = {
    schemaVersion: 1,
    revision: "sale",
    updatedAt: "2026-01-01T00:00:00Z",
    profiles: {
      "image-basic": {
        sizeMicroUsdMatrix: { "1K": 25000 },
        markupRate: 0.4,
        promo: { multiplier: 0.9, endsAt: "2099-01-01T00:00:00Z" },
      },
    },
  };
  const submit = (approvedMicroUsd: number, beforeReserve?: () => Promise<void>) =>
    submitGenerationTask(submission(account.id), {
      idempotencyKey: crypto.randomUUID(),
      approvedMicroUsd,
      beforeReserve,
    });
  try {
    setActivePricingTariffs(tariff);
    await expect(submit(18000)).rejects.toMatchObject({ status: 409, code: "QUOTE_CHANGED" });
    await expect(
      submit(31500, async () => {
        setActivePricingTariffs({ ...tariff, revision: "new", markupRate: 0.3 });
      }),
    ).rejects.toMatchObject({ status: 409, code: "QUOTE_CHANGED" });
    setActivePricingTariffs({ ...tariff, revision: "pause", pausedModels: ["nano-banana-2"] });
    await expect(submit(31500)).rejects.toMatchObject({
      status: 503,
      code: "MODEL_PROVIDER_UNAVAILABLE",
    });
    const db = getDb();
    expect(
      await db.select().from(generationTasks).where(eq(generationTasks.userId, account.id)),
    ).toHaveLength(0);
    setActivePricingTariffs(tariff);
    await submit(31500);
    const ledger = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, account.id));
    expect(ledger).toHaveLength(1);
    expect(ledger[0]?.metadata).toMatchObject({
      estimatedSupplierMicroUsd: 25000,
      quotedMicroUsd: 31500,
      tariffRevision: "sale",
      pricingVersion: computePricingVersionHex(tariff),
    });
  } finally {
    setActivePricingTariffs(null);
  }
});
