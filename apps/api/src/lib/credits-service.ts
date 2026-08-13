/**
 * Credits Service
 * Centralized credit operations with audit trail and pool separation.
 * All credit mutations MUST go through this service.
 *
 * Invariant: user.credits === user.dailyBalance + user.subscriptionBalance + user.permanentBalance
 */

import type { CreditRecordType } from "@repo/shared";
import { count, desc, eq, sql } from "drizzle-orm";
import { db } from "../db";
import { creditRecords, generationTasks, user } from "../db/schema";
import {
  type CreditExecutor,
  ensureDailyGranted,
  ensureSubscriptionAllowance,
  getLockedUserCredits,
  isDateInCurrentSubscriptionPeriod,
  writeCreditRecord,
} from "./credit-allowance-service";
import { formatLocalDate } from "./local-date";

export {
  type CreditExecutor,
  ensureDailyGranted,
  ensureSubscriptionAllowance,
} from "./credit-allowance-service";

interface CreditResult {
  balanceBefore: number;
  balanceAfter: number;
}

async function executeAddPermanent(
  executor: CreditExecutor,
  userId: string,
  amount: number,
  type: CreditRecordType,
  metadata?: Record<string, unknown>,
): Promise<CreditResult> {
  const u = await getLockedUserCredits(executor, userId);
  const balanceBefore = u.credits;
  const balanceAfter = balanceBefore + amount;

  await executor
    .update(user)
    .set({
      permanentBalance: u.permanent_balance + amount,
      credits: balanceAfter,
      updatedAt: new Date(),
    })
    .where(eq(user.id, userId));

  await writeCreditRecord(executor, {
    userId,
    type,
    amount,
    balanceBefore,
    balanceAfter,
    metadata,
  });

  return { balanceBefore, balanceAfter };
}

/**
 * Add credits to the permanent pool (purchase, signup bonus, referral, manual grant, etc).
 */
export async function addPermanentCredits(
  userId: string,
  amount: number,
  type: CreditRecordType,
  metadata?: Record<string, unknown>,
  tx?: CreditExecutor,
): Promise<CreditResult> {
  if (tx) return executeAddPermanent(tx, userId, amount, type, metadata);
  return db.transaction((tx) => executeAddPermanent(tx, userId, amount, type, metadata));
}

interface ReserveResult extends CreditResult {
  fromDaily: number;
  fromSubscription: number;
  fromPermanent: number;
}

async function executeReserve(
  executor: CreditExecutor,
  params: {
    userId: string;
    amount: number;
    type: CreditRecordType;
    taskId: string;
    metadata?: Record<string, unknown>;
  },
): Promise<ReserveResult> {
  await ensureDailyGranted(executor, params.userId);
  const u = await ensureSubscriptionAllowance(executor, params.userId);

  if (u.credits < params.amount) {
    throw new Error("Insufficient credits");
  }

  const fromDaily = Math.min(params.amount, u.daily_balance);
  const remainingAfterDaily = params.amount - fromDaily;
  const fromSubscription = Math.min(remainingAfterDaily, u.subscription_balance);
  const fromPermanent = remainingAfterDaily - fromSubscription;
  const newDaily = u.daily_balance - fromDaily;
  const newSubscription = u.subscription_balance - fromSubscription;
  const newPermanent = u.permanent_balance - fromPermanent;
  const balanceBefore = u.credits;
  const balanceAfter = newDaily + newSubscription + newPermanent;

  await executor
    .update(user)
    .set({
      dailyBalance: newDaily,
      subscriptionBalance: newSubscription,
      permanentBalance: newPermanent,
      credits: balanceAfter,
      updatedAt: new Date(),
    })
    .where(eq(user.id, params.userId));

  await executor
    .update(generationTasks)
    .set({
      creditsReserved: params.amount,
      creditsFromDaily: fromDaily,
      creditsFromSubscription: fromSubscription,
      creditsFromPermanent: fromPermanent,
      creditsReservationStatus: "reserved",
    })
    .where(eq(generationTasks.id, params.taskId));

  await writeCreditRecord(executor, {
    userId: params.userId,
    type: params.type,
    amount: -params.amount,
    balanceBefore,
    balanceAfter,
    metadata: {
      ...(params.metadata ?? {}),
      fromDaily,
      fromSubscription,
      fromPermanent,
      taskId: params.taskId,
      creditsReservationStatus: "reserved",
    },
  });

  return { balanceBefore, balanceAfter, fromDaily, fromSubscription, fromPermanent };
}

/**
 * Reserve credits for a generation task. Pool priority: daily, subscription, permanent.
 * Records which pool each portion came from on the task row for source-aware refund.
 */
export async function reserveCredits(
  params: {
    userId: string;
    amount: number;
    type: CreditRecordType;
    taskId: string;
    metadata?: Record<string, unknown>;
  },
  tx?: CreditExecutor,
): Promise<ReserveResult> {
  if (tx) return executeReserve(tx, params);
  return db.transaction((tx) => executeReserve(tx, params));
}

interface RefundResult extends CreditResult {
  refundDaily: number;
  refundSubscription: number;
  refundPermanent: number;
  crossedDay: boolean;
  crossedSubscriptionPeriod: boolean;
}

async function executeRefund(
  executor: CreditExecutor,
  params: {
    taskId: string;
    refundType: CreditRecordType;
    refundReason?: string;
  },
): Promise<RefundResult | null> {
  const [task] = await executor
    .select()
    .from(generationTasks)
    .where(eq(generationTasks.id, params.taskId))
    .for("update");

  if (!task) throw new Error("Task not found");
  if (task.creditsReservationStatus !== "reserved") return null;

  await ensureDailyGranted(executor, task.userId);
  const u = await ensureSubscriptionAllowance(executor, task.userId);

  const reserveDateLocal = formatLocalDate(task.createdAt, u.timezone);
  const todayLocal = formatLocalDate(new Date(), u.timezone);
  const crossedDay = reserveDateLocal !== todayLocal;
  const crossedSubscriptionPeriod = !isDateInCurrentSubscriptionPeriod(task.createdAt, u);

  const refundDaily = crossedDay ? 0 : task.creditsFromDaily;
  const refundSubscription = crossedSubscriptionPeriod ? 0 : task.creditsFromSubscription;
  const refundPermanent =
    task.creditsFromPermanent +
    (crossedDay ? task.creditsFromDaily : 0) +
    (crossedSubscriptionPeriod ? task.creditsFromSubscription : 0);
  const totalRefund = refundDaily + refundSubscription + refundPermanent;

  const balanceBefore = u.credits;
  const balanceAfter = balanceBefore + totalRefund;

  await executor
    .update(user)
    .set({
      dailyBalance: u.daily_balance + refundDaily,
      subscriptionBalance: u.subscription_balance + refundSubscription,
      permanentBalance: u.permanent_balance + refundPermanent,
      credits: balanceAfter,
      updatedAt: new Date(),
    })
    .where(eq(user.id, task.userId));

  await executor
    .update(generationTasks)
    .set({ creditsReservationStatus: "refunded" })
    .where(eq(generationTasks.id, params.taskId));

  if (totalRefund > 0) {
    await writeCreditRecord(executor, {
      userId: task.userId,
      type: params.refundType,
      amount: totalRefund,
      balanceBefore,
      balanceAfter,
      metadata: {
        taskId: params.taskId,
        projectId: task.projectId,
        refundDaily,
        refundSubscription,
        refundPermanent,
        crossedDay,
        crossedSubscriptionPeriod,
        refundReason: params.refundReason ?? null,
        creditsReservationStatus: "refunded",
      },
    });
  }

  return {
    balanceBefore,
    balanceAfter,
    refundDaily,
    refundSubscription,
    refundPermanent,
    crossedDay,
    crossedSubscriptionPeriod,
  };
}

/**
 * Refund a reserved task's credits. Idempotent — returns null if not in 'reserved' state.
 * Cross-day rule: if the task was created on a different local day from now,
 * the daily portion is redirected into the permanent pool (prevents polluting
 * today's fresh daily allowance).
 */
export async function refundCredits(
  params: { taskId: string; refundType: CreditRecordType; refundReason?: string },
  tx?: CreditExecutor,
): Promise<RefundResult | null> {
  if (tx) return executeRefund(tx, params);
  return db.transaction((tx) => executeRefund(tx, params));
}

/**
 * Mark a reserved task as 'consumed'. No balance change — credits were deducted at reservation.
 * Idempotent — no-op if status isn't 'reserved'.
 */
export async function consumeReservation(taskId: string, tx?: CreditExecutor): Promise<void> {
  const run = (executor: CreditExecutor) =>
    executor
      .update(generationTasks)
      .set({ creditsReservationStatus: "consumed" })
      .where(
        sql`${generationTasks.id} = ${taskId} AND ${generationTasks.creditsReservationStatus} = 'reserved'`,
      );

  if (tx) {
    await run(tx);
    return;
  }
  await db.transaction(run);
}

/**
 * Settle a reservation for a lower final amount and return the unused portion
 * to the original credit pools. Intended for providers whose final price is
 * only known after completion (for example, per-output layer billing).
 */
export async function settleReservation(
  params: {
    taskId: string;
    actualAmount: number;
    refundType: CreditRecordType;
    metadata?: Record<string, unknown>;
  },
  tx?: CreditExecutor,
): Promise<{ actualAmount: number; refundedAmount: number } | null> {
  const run = async (executor: CreditExecutor) => {
    const [task] = await executor
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, params.taskId))
      .for("update");

    if (!task || task.creditsReservationStatus !== "reserved") return null;

    const actualAmount = Math.max(0, Math.min(task.creditsReserved, params.actualAmount));
    const refundedAmount = task.creditsReserved - actualAmount;
    if (refundedAmount === 0) {
      await executor
        .update(generationTasks)
        .set({ creditsReservationStatus: "consumed" })
        .where(eq(generationTasks.id, task.id));
      return { actualAmount, refundedAmount };
    }

    await ensureDailyGranted(executor, task.userId);
    const u = await ensureSubscriptionAllowance(executor, task.userId);

    // Refund in reverse reservation order so the portion retained as the
    // actual charge preserves the original daily-first spending policy.
    const sourceRefundPermanent = Math.min(refundedAmount, task.creditsFromPermanent);
    const afterPermanent = refundedAmount - sourceRefundPermanent;
    const sourceRefundSubscription = Math.min(afterPermanent, task.creditsFromSubscription);
    const sourceRefundDaily = afterPermanent - sourceRefundSubscription;
    const reserveDateLocal = formatLocalDate(task.createdAt, u.timezone);
    const todayLocal = formatLocalDate(new Date(), u.timezone);
    const crossedDay = reserveDateLocal !== todayLocal;
    const crossedSubscriptionPeriod = !isDateInCurrentSubscriptionPeriod(task.createdAt, u);
    const refundDaily = crossedDay ? 0 : sourceRefundDaily;
    const refundSubscription = crossedSubscriptionPeriod ? 0 : sourceRefundSubscription;
    const refundPermanent =
      sourceRefundPermanent +
      (crossedDay ? sourceRefundDaily : 0) +
      (crossedSubscriptionPeriod ? sourceRefundSubscription : 0);
    const balanceBefore = u.credits;
    const balanceAfter = balanceBefore + refundedAmount;

    await executor
      .update(user)
      .set({
        dailyBalance: u.daily_balance + refundDaily,
        subscriptionBalance: u.subscription_balance + refundSubscription,
        permanentBalance: u.permanent_balance + refundPermanent,
        credits: balanceAfter,
        updatedAt: new Date(),
      })
      .where(eq(user.id, task.userId));

    await executor
      .update(generationTasks)
      .set({
        creditsReserved: actualAmount,
        creditsFromDaily: task.creditsFromDaily - sourceRefundDaily,
        creditsFromSubscription: task.creditsFromSubscription - sourceRefundSubscription,
        creditsFromPermanent: task.creditsFromPermanent - sourceRefundPermanent,
        creditsReservationStatus: "consumed",
      })
      .where(eq(generationTasks.id, task.id));

    await writeCreditRecord(executor, {
      userId: task.userId,
      type: params.refundType,
      amount: refundedAmount,
      balanceBefore,
      balanceAfter,
      metadata: {
        ...(params.metadata ?? {}),
        taskId: task.id,
        reservedAmount: task.creditsReserved,
        actualAmount,
        refundedAmount,
        refundDaily,
        refundSubscription,
        refundPermanent,
        crossedDay,
        crossedSubscriptionPeriod,
        refundReason: "unused_layer_reservation",
      },
    });

    return { actualAmount, refundedAmount };
  };

  if (tx) return run(tx);
  return db.transaction(run);
}

/**
 * For synchronous (non-queued) spends like inpaint / upscale / background-remove
 * where the task row doesn't drive the pool split, create a synthetic zero-task
 * reservation and immediately consume it. Returns balance result + pool split.
 *
 * Implementation: for these flows we don't persist a generation_task row, so we
 * deduct directly without touching generation_tasks.
 */
export async function spendCreditsDirect(
  params: {
    userId: string;
    amount: number;
    type: CreditRecordType;
    metadata?: Record<string, unknown>;
  },
  tx?: CreditExecutor,
): Promise<ReserveResult> {
  const run = async (executor: CreditExecutor) => {
    await ensureDailyGranted(executor, params.userId);
    const u = await ensureSubscriptionAllowance(executor, params.userId);

    if (u.credits < params.amount) {
      throw new Error("Insufficient credits");
    }

    const fromDaily = Math.min(params.amount, u.daily_balance);
    const remainingAfterDaily = params.amount - fromDaily;
    const fromSubscription = Math.min(remainingAfterDaily, u.subscription_balance);
    const fromPermanent = remainingAfterDaily - fromSubscription;
    const balanceBefore = u.credits;
    const balanceAfter = balanceBefore - params.amount;

    await executor
      .update(user)
      .set({
        dailyBalance: u.daily_balance - fromDaily,
        subscriptionBalance: u.subscription_balance - fromSubscription,
        permanentBalance: u.permanent_balance - fromPermanent,
        credits: balanceAfter,
        updatedAt: new Date(),
      })
      .where(eq(user.id, params.userId));

    await writeCreditRecord(executor, {
      userId: params.userId,
      type: params.type,
      amount: -params.amount,
      balanceBefore,
      balanceAfter,
      metadata: {
        ...(params.metadata ?? {}),
        fromDaily,
        fromSubscription,
        fromPermanent,
      },
    });

    return { balanceBefore, balanceAfter, fromDaily, fromSubscription, fromPermanent };
  };

  if (tx) return run(tx);
  return db.transaction(run);
}

/**
 * Get paginated credit history for a user (unchanged from previous implementation).
 */
export async function getCreditsHistory(
  userId: string,
  page: number,
  limit: number,
): Promise<{
  records: (typeof creditRecords.$inferSelect)[];
  total: number;
}> {
  const offset = (page - 1) * limit;
  const [records, [totalRow]] = await Promise.all([
    db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, userId))
      .orderBy(desc(creditRecords.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ value: count() }).from(creditRecords).where(eq(creditRecords.userId, userId)),
  ]);

  return { records, total: totalRow?.value ?? 0 };
}
