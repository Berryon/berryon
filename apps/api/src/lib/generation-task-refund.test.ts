// This suite covers task/route business behavior; resource ownership is exercised in media-upload-service.test.ts.
vi.mock("./media-resource-access", async (original) => ({
  ...(await original<typeof import("./media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
  readVerifiedImageDimensions: vi.fn(async () => ({ width: 1, height: 1 })),
}));
import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { vi } from "vitest";
import { describe, expect, it } from "vitest";
import { getDb } from "../db";
import { creditRecords, generationTasks, user } from "../db/schema";
import { createMockServices } from "../test/mocks";
import { createTestProject, createTestUser } from "../test/setup";
import { finalizeGenerationTaskFailure } from "./generation-task-finalization";
import { submitGenerationTask } from "./generation-task-service";

const TODAY_LOCAL = new Date().toISOString().slice(0, 10);

describe("generation task refund lifecycle", () => {
  async function expectFailedTaskRefunds(input: {
    taskId: string;
    accountId: string;
    projectId: string;
    providerModel: string;
    reservedCredits?: number;
    refundType?: "generation_refund" | "decompose_refund";
  }) {
    const db = getDb();
    const reservedCredits = input.reservedCredits ?? 12;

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
    expect(storedUser.credits).toBe(1000);

    const [storedTask] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, input.taskId));
    expect(storedTask.creditsReservationStatus).toBe("refunded");
    expect(storedTask.creditsFromPermanent).toBe(reservedCredits);

    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, input.accountId))
      .orderBy(asc(creditRecords.createdAt));
    expect(records).toHaveLength(2);
    expect(records.map((record) => record.amount)).toEqual([-reservedCredits, reservedCredits]);
    expect(records[1]?.type).toBe(input.refundType ?? "generation_refund");
    expect(records[1]?.metadata).toMatchObject({
      projectId: input.projectId,
      refundReason: "task_failed",
    });
  }

  it("refunds reserved credits after fal image generation failure", async () => {
    const account = await createTestUser({ credits: 1000, dailyGrantedAt: TODAY_LOCAL });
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

    expect(task.creditsReserved).toBe(12);

    await expectFailedTaskRefunds({
      taskId,
      accountId: account.id,
      projectId: project.id,
      providerModel: "nano-banana-2",
    });
  });

  it("refunds reserved credits after layer decomposition failure", async () => {
    const account = await createTestUser({ credits: 1000, dailyGrantedAt: TODAY_LOCAL });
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
          imageUrl: "https://img.berryon.art/projects/p/images/orig.png",
        },
      },
      { taskId },
    );

    expect(task.creditsReserved).toBe(0);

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
        provider: "fal",
        providerModel: "seedream-5-pro",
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
    expect(storedTask.creditsReservationStatus).toBe("refunded");

    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
    expect(records).toHaveLength(0);

    const retry = await submitGenerationTask({
      type: "image_decompose",
      userId: account.id,
      projectId: project.id,
      aiService,
      request: {
        projectId: project.id,
        imageUrl: "https://img.berryon.art/projects/p/images/orig.png",
      },
    });
    expect(retry.creditsReserved).toBe(0);
  });
});
