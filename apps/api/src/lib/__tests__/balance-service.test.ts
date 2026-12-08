import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../../db";
import { balanceLedger, creditRecords, generationTasks, user } from "../../db/schema";
import { createTestUser } from "../../test/setup";

const {
  addBalance,
  consumeTaskReservation,
  InsufficientBalanceError,
  refundTaskReservation,
  reserveForTask,
  settleTaskReservation,
  spendBalanceDirect,
} = await import("../balance-service");

async function insertTask(userId: string): Promise<string> {
  const taskId = randomUUID();
  const projectId = randomUUID();
  await db.execute(/* sql */ `
    INSERT INTO projects (id, user_id, name, canvas_data, created_at, updated_at)
    VALUES ('${projectId}', '${userId}', 'p', '[]'::jsonb, NOW(), NOW())
  `);
  await db.execute(/* sql */ `
    INSERT INTO generation_tasks (id, project_id, user_id, type, status, request_payload,
                                  provider, provider_model, created_at, updated_at)
    VALUES ('${taskId}', '${projectId}', '${userId}', 'image_generate', 'queued',
            '{}'::jsonb, 'fal', 'fal/nano-banana', NOW(), NOW())
  `);
  return taskId;
}

async function fetchBalance(id: string) {
  const [row] = await db
    .select({ balanceMicroUsd: user.balanceMicroUsd, credits: user.credits })
    .from(user)
    .where(eq(user.id, id));
  return row;
}

async function fetchTask(id: string) {
  const [task] = await db.select().from(generationTasks).where(eq(generationTasks.id, id));
  return task;
}

async function ledgerFor(userId: string) {
  return db.select().from(balanceLedger).where(eq(balanceLedger.userId, userId));
}

describe("addBalance", () => {
  it("adds micro-USD and writes one ledger entry with before and after balances", async () => {
    const u = await createTestUser({ balanceMicroUsd: 15_000 });
    const result = await addBalance({
      userId: u.id,
      amountMicroUsd: 10_000_000,
      type: "purchase",
      metadata: { stripeSessionId: "cs_test" },
    });

    expect(result).toEqual({ balanceBeforeMicroUsd: 15_000, balanceAfterMicroUsd: 10_015_000 });
    expect((await fetchBalance(u.id)).balanceMicroUsd).toBe(10_015_000);
    const [entry] = await ledgerFor(u.id);
    expect(entry).toMatchObject({
      type: "purchase",
      amountMicroUsd: 10_000_000,
      balanceBeforeMicroUsd: 15_000,
      balanceAfterMicroUsd: 10_015_000,
      metadata: { stripeSessionId: "cs_test" },
    });
  });

  it("keeps both of two concurrent top-ups", async () => {
    const u = await createTestUser({ balanceMicroUsd: 0 });
    await Promise.all([
      addBalance({ userId: u.id, amountMicroUsd: 1_000_000, type: "purchase" }),
      addBalance({ userId: u.id, amountMicroUsd: 2_500_000, type: "purchase" }),
    ]);
    expect((await fetchBalance(u.id)).balanceMicroUsd).toBe(3_500_000);
    expect(await ledgerFor(u.id)).toHaveLength(2);
  });

  it("never writes the legacy credit columns or ledger", async () => {
    const u = await createTestUser({ balanceMicroUsd: 0 });
    await addBalance({ userId: u.id, amountMicroUsd: 1_000_000, type: "manual_grant" });
    expect((await fetchBalance(u.id)).credits).toBe(0);
    expect(await db.select().from(creditRecords).where(eq(creditRecords.userId, u.id))).toEqual([]);
  });

  it("rejects fractional or negative amounts", async () => {
    const u = await createTestUser({ balanceMicroUsd: 0 });
    await expect(
      addBalance({ userId: u.id, amountMicroUsd: 0.5, type: "manual_grant" }),
    ).rejects.toThrow();
    await expect(
      addBalance({ userId: u.id, amountMicroUsd: -1, type: "manual_grant" }),
    ).rejects.toThrow();
  });
});

describe("reserveForTask", () => {
  it("debits the balance and records the reservation on the task", async () => {
    const u = await createTestUser({ balanceMicroUsd: 100_000 });
    const taskId = await insertTask(u.id);
    await reserveForTask({ userId: u.id, taskId, amountMicroUsd: 17_500, type: "generation" });

    expect((await fetchBalance(u.id)).balanceMicroUsd).toBe(82_500);
    const task = await fetchTask(taskId);
    expect(task.reservedMicroUsd).toBe(17_500);
    expect(task.chargedMicroUsd).toBeNull();
    expect(task.reservationStatus).toBe("reserved");
    const [entry] = await ledgerFor(u.id);
    expect(entry).toMatchObject({
      type: "generation",
      amountMicroUsd: -17_500,
      balanceBeforeMicroUsd: 100_000,
      balanceAfterMicroUsd: 82_500,
      metadata: { taskId },
    });
  });

  it("throws InsufficientBalanceError and changes nothing when the balance is short", async () => {
    const u = await createTestUser({ balanceMicroUsd: 17_499 });
    const taskId = await insertTask(u.id);
    const call = reserveForTask({
      userId: u.id,
      taskId,
      amountMicroUsd: 17_500,
      type: "generation",
    });
    await expect(call).rejects.toBeInstanceOf(InsufficientBalanceError);
    expect((await fetchBalance(u.id)).balanceMicroUsd).toBe(17_499);
    expect((await fetchTask(taskId)).reservationStatus).toBe("pending");
    expect(await ledgerFor(u.id)).toHaveLength(0);
  });
});

describe("refundTaskReservation", () => {
  it("returns the full reservation once", async () => {
    const u = await createTestUser({ balanceMicroUsd: 1_000_000 });
    const taskId = await insertTask(u.id);
    await reserveForTask({ userId: u.id, taskId, amountMicroUsd: 710_000, type: "video" });

    const first = await refundTaskReservation({
      taskId,
      refundType: "video_refund",
      refundReason: "task_failed",
    });
    expect(first).toMatchObject({ refundedMicroUsd: 710_000, balanceAfterMicroUsd: 1_000_000 });
    expect(await refundTaskReservation({ taskId, refundType: "video_refund" })).toBeNull();

    expect((await fetchBalance(u.id)).balanceMicroUsd).toBe(1_000_000);
    const task = await fetchTask(taskId);
    expect(task.reservationStatus).toBe("refunded");
    expect(task.chargedMicroUsd).toBe(0);
    const refunds = (await ledgerFor(u.id)).filter((entry) => entry.type === "video_refund");
    expect(refunds).toHaveLength(1);
    expect(refunds[0]?.metadata).toMatchObject({ taskId, refundReason: "task_failed" });
  });
});

describe("consumeTaskReservation", () => {
  it("charges the full reservation without moving the balance and is idempotent", async () => {
    const u = await createTestUser({ balanceMicroUsd: 1_000_000 });
    const taskId = await insertTask(u.id);
    await reserveForTask({ userId: u.id, taskId, amountMicroUsd: 15_000, type: "generation" });
    await consumeTaskReservation(taskId);
    await consumeTaskReservation(taskId);

    const task = await fetchTask(taskId);
    expect(task.reservationStatus).toBe("consumed");
    expect(task.chargedMicroUsd).toBe(15_000);
    expect((await fetchBalance(u.id)).balanceMicroUsd).toBe(985_000);
    expect(await refundTaskReservation({ taskId, refundType: "generation_refund" })).toBeNull();
    expect(await ledgerFor(u.id)).toHaveLength(1);
  });
});

describe("settleTaskReservation", () => {
  it("charges the actual amount and returns the unused reservation", async () => {
    const u = await createTestUser({ balanceMicroUsd: 1_000_000 });
    const taskId = await insertTask(u.id);
    await reserveForTask({ userId: u.id, taskId, amountMicroUsd: 573_750, type: "decompose" });

    await expect(
      settleTaskReservation({
        taskId,
        actualMicroUsd: 303_750,
        refundType: "decompose_refund",
        metadata: { actualLayerCount: 9 },
      }),
    ).resolves.toEqual({ chargedMicroUsd: 303_750, refundedMicroUsd: 270_000 });

    expect((await fetchBalance(u.id)).balanceMicroUsd).toBe(696_250);
    const task = await fetchTask(taskId);
    expect(task.reservedMicroUsd).toBe(573_750);
    expect(task.chargedMicroUsd).toBe(303_750);
    expect(task.reservationStatus).toBe("consumed");
    const returned = (await ledgerFor(u.id)).find((entry) => entry.type === "decompose_refund");
    expect(returned).toMatchObject({
      amountMicroUsd: 270_000,
      balanceBeforeMicroUsd: 426_250,
      balanceAfterMicroUsd: 696_250,
    });
    expect(returned?.metadata).toMatchObject({
      actualLayerCount: 9,
      reservedMicroUsd: 573_750,
      chargedMicroUsd: 303_750,
      refundReason: "settled_below_reservation",
    });
  });

  it("never charges more than the reservation", async () => {
    const u = await createTestUser({ balanceMicroUsd: 1_000_000 });
    const taskId = await insertTask(u.id);
    await reserveForTask({ userId: u.id, taskId, amountMicroUsd: 100_000, type: "decompose" });
    await expect(
      settleTaskReservation({ taskId, actualMicroUsd: 500_000, refundType: "decompose_refund" }),
    ).resolves.toEqual({ chargedMicroUsd: 100_000, refundedMicroUsd: 0 });
    expect((await fetchBalance(u.id)).balanceMicroUsd).toBe(900_000);
  });
});

describe("spendBalanceDirect", () => {
  it("debits the balance and writes a ledger entry", async () => {
    const u = await createTestUser({ balanceMicroUsd: 20_000 });
    await spendBalanceDirect({
      userId: u.id,
      amountMicroUsd: 10_000,
      type: "generation",
      metadata: { operation: "image_to_prompt" },
    });
    expect((await fetchBalance(u.id)).balanceMicroUsd).toBe(10_000);
    await expect(
      spendBalanceDirect({ userId: u.id, amountMicroUsd: 10_001, type: "generation" }),
    ).rejects.toBeInstanceOf(InsufficientBalanceError);
  });
});
