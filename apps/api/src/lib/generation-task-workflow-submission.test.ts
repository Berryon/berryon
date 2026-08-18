import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import { creditRecords, generationDispatchOutbox, generationTasks } from "../db/schema";
import { createTestUser } from "../test/setup";

vi.mock("./generation-execution-engine", () => ({
  getGenerationExecutionEngine: () => "cloudflare_workflow",
  getMigratedWorkflowProvider: () => "fal",
  getWorkflowCapabilityProvider: () => "fal",
  constrainGenerationExecutionEngineToMigratedCapabilities: (input: {
    engine: "cloudflare_workflow";
  }) => input.engine,
}));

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
  it("requires a stable idempotency key", async () => {
    const account = await createTestUser({ credits: 450 });

    await expect(submitGenerationTask(submission(account.id))).rejects.toMatchObject({
      status: 400,
      code: "IDEMPOTENCY_KEY_REQUIRED",
    });
  });

  it("rejects a missing idempotency key before uploading inline media", async () => {
    const account = await createTestUser({ credits: 450 });
    const stageInputUpload = vi.fn();

    await expect(
      submitGenerationTask(
        {
          ...submission(account.id),
          request: {
            ...submission(account.id).request,
            referenceImages: ["data:image/png;base64,AAAA"],
          },
        },
        { stageInputUpload },
      ),
    ).rejects.toMatchObject({
      status: 400,
      code: "IDEMPOTENCY_KEY_REQUIRED",
    });
    expect(stageInputUpload).not.toHaveBeenCalled();
  });

  it("stages inline references before persisting a Workflow command", async () => {
    const db = getDb();
    const account = await createTestUser({
      credits: 450,
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionGrantedAt: `${new Date().toISOString().slice(0, 7)}-01`,
    });
    const upload = vi.fn(async (input: { key: string; data: Buffer }) => ({
      key: input.key,
      url: `https://img.berryon.art/${input.key}`,
      size: input.data.length,
    }));
    const inlineImage =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

    const task = await submitGenerationTask(
      {
        ...submission(account.id),
        request: {
          ...submission(account.id).request,
          referenceImages: [inlineImage],
        },
      },
      {
        idempotencyKey: crypto.randomUUID(),
        stageInputUpload: upload,
      },
    );

    const [stored] = await db
      .select({ requestPayload: generationTasks.requestPayload })
      .from(generationTasks)
      .where(eq(generationTasks.id, task.id));
    expect(task.executionEngine).toBe("cloudflare_workflow");
    expect(upload).toHaveBeenCalledOnce();
    expect(JSON.stringify(stored?.requestPayload)).not.toContain("data:image");
    expect(JSON.stringify(stored?.requestPayload)).toContain(
      "https://img.berryon.art/generation-inputs/",
    );
  });

  it("replays one task, credit reservation, and dispatch outbox row", async () => {
    const db = getDb();
    const account = await createTestUser({
      credits: 450,
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionGrantedAt: `${new Date().toISOString().slice(0, 7)}-01`,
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
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));

    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({
      idempotencyKey,
      executionEngine: "cloudflare_workflow",
      workflowInstanceId: first.id,
      executionPhase: "dispatching",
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
      credits: 450,
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionGrantedAt: `${new Date().toISOString().slice(0, 7)}-01`,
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
      credits: 450,
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionGrantedAt: `${new Date().toISOString().slice(0, 7)}-01`,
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
      creditsReservationStatus: "refunded",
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
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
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
});
