// This suite covers task/route business behavior; resource ownership is exercised in media-upload-service.test.ts.
vi.mock("./media-resource-access", async (original) => ({
  ...(await original<typeof import("./media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
  readVerifiedImageDimensions: vi.fn(async () => ({ width: 1, height: 1 })),
}));
import { eq } from "drizzle-orm";
import { vi } from "vitest";
import { describe, expect, it } from "vitest";
import { getDb } from "../db";
import { creditRecords, generationTasks, user } from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";
import { finalizeGenerationTaskSuccess } from "./generation-task-finalization";
import { cancelGenerationTasks, submitGenerationTask } from "./generation-task-service";

const TODAY_LOCAL = new Date().toISOString().slice(0, 10);
const aiService = {
  canExecuteModel: () => true,
  canExecuteProvider: (provider: "fal" | "apimart") => provider === "apimart",
};

function submitLayerize(userId: string, projectId: string, suffix: string) {
  return submitGenerationTask({
    type: "image_decompose" as const,
    userId,
    projectId,
    aiService,
    request: {
      projectId,
      imageUrl: `https://img.berryon.art/source-${suffix}.png`,
    },
  });
}

function buildStoredTaskInput(
  task: Awaited<ReturnType<typeof submitLayerize>>,
  projectId: string,
  userId: string,
) {
  return {
    id: task.id,
    projectId,
    userId,
    status: "running" as const,
    type: "image_generate" as const,
    provider: "apimart" as const,
    providerModel: "seedream-5-pro",
    providerTaskId: null,
    creditsReserved: task.creditsReserved,
    requestPayload: task.requestPayload,
    attemptCount: 1,
  };
}

function buildImages(count: number, prefix: string) {
  return Array.from({ length: count }, (_, index) => ({
    r2Key: `projects/test/${prefix}-${index}.png`,
    r2Url: `https://img.berryon.art/projects/test/${prefix}-${index}.png`,
    width: 1024,
    height: 1024,
    fileSize: 100,
    mimeType: "image/png",
  }));
}

describe("layerize billing lifecycle", () => {
  it("allows only one complimentary reservation under concurrent submissions", async () => {
    const account = await createTestUser({ credits: 100, dailyGrantedAt: TODAY_LOCAL });
    const project = await createTestProject(account.id);

    const tasks = await Promise.all([
      submitLayerize(account.id, project.id, "a"),
      submitLayerize(account.id, project.id, "b"),
    ]);

    expect(tasks.map((task) => task.creditsReserved).sort((a, b) => a - b)).toEqual([0, 32]);
  });

  it("records the first successful layerize as free without changing the balance", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 100, dailyGrantedAt: TODAY_LOCAL });
    const project = await createTestProject(account.id);
    const task = await submitLayerize(account.id, project.id, "free");

    await db
      .update(generationTasks)
      .set({ status: "running", attemptCount: 1 })
      .where(eq(generationTasks.id, task.id));
    await finalizeGenerationTaskSuccess(buildStoredTaskInput(task, project.id, account.id), {
      durationMs: 1_234,
      images: buildImages(2, "free-layer"),
    });

    const [storedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(storedUser.credits).toBe(100);

    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ type: "decompose_free", amount: 0 });
    expect(records[0]?.metadata).toMatchObject({
      actualLayerCount: 2,
      providerCostCredits: 10,
      sponsoredCredits: 10,
      complimentaryReason: "first_successful_layerize",
    });

    const nextTask = await submitLayerize(account.id, project.id, "after-free");
    expect(nextTask.creditsReserved).toBe(32);
  });

  it("keeps the complimentary offer after a cancelled attempt", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 100, dailyGrantedAt: TODAY_LOCAL });
    const project = await createTestProject(account.id);
    const task = await submitLayerize(account.id, project.id, "cancelled");

    const [cancelled] = await cancelGenerationTasks({
      userId: account.id,
      taskIds: [task.id],
    });
    expect(cancelled).toMatchObject({
      status: "cancelled",
      creditsReserved: 0,
      creditsReservationStatus: "refunded",
    });
    expect(
      await db.select().from(creditRecords).where(eq(creditRecords.userId, account.id)),
    ).toHaveLength(0);

    const retry = await submitLayerize(account.id, project.id, "after-cancel");
    expect(retry.creditsReserved).toBe(0);
  });

  it("returns the unused part of the 32-credit cap after a smaller split", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 100, dailyGrantedAt: TODAY_LOCAL });
    const project = await createTestProject(account.id);
    await db.insert(creditRecords).values({
      userId: account.id,
      type: "decompose_free",
      amount: 0,
      balanceBefore: 100,
      balanceAfter: 100,
      metadata: { complimentaryReason: "first_successful_layerize" },
    });

    const task = await submitLayerize(account.id, project.id, "small-paid");
    await db
      .update(generationTasks)
      .set({ status: "running", attemptCount: 1 })
      .where(eq(generationTasks.id, task.id));
    await finalizeGenerationTaskSuccess(buildStoredTaskInput(task, project.id, account.id), {
      durationMs: 1_234,
      images: buildImages(2, "small-paid-layer"),
    });

    const [storedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(storedUser.credits).toBe(90);
    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
    const returned = records.find((record) => record.type === "decompose_refund");
    expect(returned).toMatchObject({ amount: 22 });
    expect(returned?.metadata).toMatchObject({
      reservedAmount: 32,
      actualAmount: 10,
      refundedAmount: 22,
      actualLayerCount: 2,
    });
  });

  it("caps a paid settlement at 32 and records the sponsored provider cost", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 100, dailyGrantedAt: TODAY_LOCAL });
    const project = await createTestProject(account.id);
    await db.insert(creditRecords).values({
      userId: account.id,
      type: "decompose_free",
      amount: 0,
      balanceBefore: 100,
      balanceAfter: 100,
      metadata: { complimentaryReason: "first_successful_layerize" },
    });

    const task = await submitLayerize(account.id, project.id, "paid");
    expect(task.creditsReserved).toBe(32);
    await db
      .update(generationTasks)
      .set({ status: "running", attemptCount: 1 })
      .where(eq(generationTasks.id, task.id));
    await finalizeGenerationTaskSuccess(buildStoredTaskInput(task, project.id, account.id), {
      durationMs: 1_234,
      images: buildImages(9, "paid-layer"),
    });

    const [storedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(storedUser.credits).toBe(68);

    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
    const reservation = records.find(
      (record) =>
        record.type === "decompose" &&
        (record.metadata as Record<string, unknown> | null)?.taskId === task.id,
    );
    expect(reservation?.metadata).toMatchObject({
      actualLayerCount: 9,
      actualAmount: 32,
      providerCostCredits: 42,
      sponsoredCredits: 10,
      settlementStatus: "settled",
    });
    expect(records.some((record) => record.type === "decompose_refund")).toBe(false);
  });
});
