import { randomUUID } from "node:crypto";
import { BERRYON_ACCOUNT_LIMITS } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import { generationTasks } from "../db/schema";
import { createTestUser } from "../test/setup";

vi.mock("./generation-execution-engine", () => ({
  getGenerationExecutionEngine: () => "cloudflare_workflow",
  getMigratedWorkflowProvider: () => "fal",
  getWorkflowCapabilityProvider: () => "fal",
  constrainGenerationExecutionEngineToMigratedCapabilities: (input: {
    engine: "cloudflare_workflow";
  }) => input.engine,
}));

vi.mock("./generation-runtime-dispatch", () => ({
  dispatchGenerationTask: vi.fn().mockResolvedValue({
    attempted: true,
    dispatched: true,
    httpStatus: 202,
  }),
}));

import { dispatchGenerationTask } from "./generation-runtime-dispatch";
import { retryGenerationTasks, submitGenerationTask } from "./generation-task-service";

const aiService = {
  canExecuteModel: () => true,
  canExecuteProvider: () => true,
};

function imageSubmission(userId: string, source: "ui" | "agent" = "ui") {
  return {
    type: "image_generate" as const,
    userId,
    projectId: null,
    source,
    aiService,
    request: {
      prompt: "dispatch boundary",
      model: "nano-banana-2" as const,
      aspectRatio: "1:1" as const,
      imageSize: "1K" as const,
      numberOfImages: 1,
    },
  };
}

describe("generation runtime dispatch integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("dispatches a directly submitted Workflow task after the transaction returns", async () => {
    const db = getDb();
    const account = await createTestUser({
      balanceMicroUsd: 4_500_000,
      planTier: "pro",
      subscriptionStatus: "active",
    });

    const task = await submitGenerationTask(imageSubmission(account.id), {
      idempotencyKey: randomUUID(),
    });

    expect(vi.mocked(dispatchGenerationTask)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(dispatchGenerationTask)).toHaveBeenCalledWith(
      expect.objectContaining({
        id: task.id,
        executionEngine: "cloudflare_workflow",
        status: "queued",
        executionPhase: "dispatching",
      }),
    );
    const [stored] = await db
      .select({ provider: generationTasks.provider })
      .from(generationTasks)
      .where(eq(generationTasks.id, task.id));
    expect(stored.provider).toBe("fal");
  });

  it("rejects an Agent task immediately when all concurrent slots are occupied", async () => {
    const db = getDb();
    const account = await createTestUser({ balanceMicroUsd: 4_500_000 });
    const activeTaskIds = Array.from(
      { length: BERRYON_ACCOUNT_LIMITS.maxActiveGenerationTasks },
      () => randomUUID(),
    );

    await db.insert(generationTasks).values(
      activeTaskIds.map((id) => ({
        id,
        userId: account.id,
        type: "image_generate" as const,
        status: "queued" as const,
        requestPayload: {
          operation: "generate",
          payload: {
            prompt: "already active",
            model: "nano-banana-2",
            aspectRatio: "1:1",
            imageSize: "1K",
            numberOfImages: 1,
          },
        },
        provider: "apimart",
        providerModel: "nano-banana-2",
      })),
    );

    vi.mocked(dispatchGenerationTask).mockClear();
    await expect(
      submitGenerationTask(imageSubmission(account.id, "agent"), {
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: "ACTIVE_GENERATION_LIMIT_REACHED" });
    expect(vi.mocked(dispatchGenerationTask)).not.toHaveBeenCalled();
  });

  it("dispatches an explicit Workflow retry after its clone transaction returns", async () => {
    const db = getDb();
    const account = await createTestUser({
      balanceMicroUsd: 4_500_000,
      planTier: "pro",
      subscriptionStatus: "active",
    });
    const sourceTaskId = randomUUID();

    await db.insert(generationTasks).values({
      id: sourceTaskId,
      userId: account.id,
      type: "image_generate",
      status: "failed",
      requestPayload: {
        operation: "generate",
        payload: {
          prompt: "retry me",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
      },
      provider: "apimart",
      providerModel: "nano-banana-2",
      reservedMicroUsd: 18_000,
      reservationStatus: "refunded",
    });

    const retryRequestId = randomUUID();
    const [retried] = await retryGenerationTasks({
      userId: account.id,
      taskIds: [sourceTaskId],
      retryRequestId,
      aiService,
    });

    expect(retried?.executionEngine).toBe("cloudflare_workflow");
    expect(vi.mocked(dispatchGenerationTask)).toHaveBeenCalledWith(
      expect.objectContaining({
        id: retried?.id,
        executionEngine: "cloudflare_workflow",
        status: "queued",
        executionPhase: "dispatching",
      }),
    );

    const workflowTasks = await db
      .select()
      .from(generationTasks)
      .where(
        and(
          eq(generationTasks.userId, account.id),
          eq(generationTasks.executionEngine, "cloudflare_workflow"),
        ),
      );
    expect(workflowTasks).toHaveLength(1);
  });
});
