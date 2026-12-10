// This suite covers task/route business behavior; resource ownership is exercised in media-upload-service.test.ts.
vi.mock("./media-resource-access", async (original) => ({
  ...(await original<typeof import("./media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
  readVerifiedImageDimensions: vi.fn(async () => ({ width: 1, height: 1 })),
}));

import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import { balanceLedger, generationTasks, user } from "../db/schema";
import { createMockServices } from "../test/mocks";
import { createTestProject, createTestUser } from "../test/setup";
import { finalizeGenerationTaskFailure } from "./generation-task-finalization";
import { submitGenerationTask } from "./generation-task-service";

describe("generation task refund lifecycle", () => {
  async function expectFailedTaskRefunds(input: {
    taskId: string;
    accountId: string;
    projectId: string;
    providerModel: string;
    reservedMicroUsd: number;
    refundType?: "generation_refund" | "decompose_refund";
  }) {
    const db = getDb();
    const { reservedMicroUsd } = input;

    await db
      .update(generationTasks)
      .set({
        status: "running",
        attemptCount: 1,
        startedAt: new Date(),
        heartbeatAt: new Date(),
      })
      .where(eq(generationTasks.id, input.taskId));

    await finalizeGenerationTaskFailure(
      {
        id: input.taskId,
        projectId: input.projectId,
        userId: input.accountId,
        type: "image_generate",
        provider: "apimart",
        providerModel: input.providerModel,
        attemptCount: 1,
      },
      {
        errorCode: "PROVIDER_CONTENT_POLICY",
        errorMessage: "provider rejected the prompt",
        durationMs: 250,
      },
    );

    const [storedUser] = await db.select().from(user).where(eq(user.id, input.accountId));
    expect(storedUser.balanceMicroUsd).toBe(10_000_000);

    const [storedTask] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, input.taskId));
    expect(storedTask.reservationStatus).toBe("refunded");
    expect(storedTask.chargedMicroUsd).toBe(0);

    const records = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, input.accountId))
      .orderBy(asc(balanceLedger.createdAt));
    expect(records).toHaveLength(2);
    expect(records.map((record) => record.amountMicroUsd)).toEqual([
      -reservedMicroUsd,
      reservedMicroUsd,
    ]);
    expect(records[1]?.type).toBe(input.refundType ?? "generation_refund");
    expect(records[1]?.metadata).toMatchObject({
      projectId: input.projectId,
      refundReason: "task_failed",
    });
  }

  it("refunds the reservation after fal image generation failure", async () => {
    const account = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(account.id);
    const { aiService } = createMockServices();
    const taskId = randomUUID();

    const task = await submitGenerationTask(
      {
        type: "image_generate",
        userId: account.id,
        projectId: project.id,
        aiService,
        request: {
          projectId: project.id,
          prompt: "blocked prompt",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
      },
      { taskId },
    );

    expect(task.reservedMicroUsd).toBe(18_000);

    await expectFailedTaskRefunds({
      taskId,
      accountId: account.id,
      projectId: project.id,
      providerModel: "nano-banana-2",
      reservedMicroUsd: 18_000,
    });
  });

  it("refunds the full Layerize reservation after decomposition failure and charges retries normally", async () => {
    const account = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(account.id);
    const { aiService } = createMockServices();
    const taskId = randomUUID();

    const task = await submitGenerationTask(
      {
        type: "image_decompose",
        userId: account.id,
        projectId: project.id,
        aiService,
        request: {
          projectId: project.id,
          imageUrl: "https://img.berryon.ai/projects/p/images/orig.png",
        },
      },
      { taskId },
    );

    // No complimentary first run: Nano Banana 3 reserves the 7-layer 2K list price.
    expect(task.reservedMicroUsd).toBe(437_640);

    const db = getDb();
    await db
      .update(generationTasks)
      .set({
        status: "running",
        attemptCount: 1,
        startedAt: new Date(),
        heartbeatAt: new Date(),
      })
      .where(eq(generationTasks.id, taskId));

    await finalizeGenerationTaskFailure(
      {
        id: taskId,
        projectId: project.id,
        userId: account.id,
        type: "image_generate",
        provider: "apimart",
        providerModel: "nano-banana-3",
        attemptCount: 1,
      },
      {
        errorCode: "PROVIDER_CONTENT_POLICY",
        errorMessage: "provider rejected the image",
        durationMs: 250,
      },
    );

    const [storedTask] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, taskId));
    expect(storedTask.reservationStatus).toBe("refunded");

    const records = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, account.id));
    expect(records.map((record) => [record.type, record.amountMicroUsd])).toEqual(
      expect.arrayContaining([
        ["decompose", -437_640],
        ["decompose_refund", 437_640],
      ]),
    );
    const [refundedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(refundedUser.balanceMicroUsd).toBe(10_000_000);

    const retry = await submitGenerationTask({
      type: "image_decompose",
      userId: account.id,
      projectId: project.id,
      aiService,
      request: {
        projectId: project.id,
        imageUrl: "https://img.berryon.ai/projects/p/images/orig.png",
      },
    });
    expect(retry.reservedMicroUsd).toBe(437_640);
  });
});
