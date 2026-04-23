/**
 * Credits Service
 * Centralized credit operations with audit trail and pool separation.
 * All credit mutations MUST go through this service.
 *
 * Invariant: user.credits === user.dailyBalance + user.permanentBalance
 */

import { type CreditRecordType } from "@repo/shared";
import { count, desc, eq, sql } from "drizzle-orm";
import { db } from "../db";
import { creditRecords, generationTasks, user } from "../db/schema";
import { validateEnv } from "../env";
import { formatLocalDate } from "./local-date";

const env = validateEnv();

interface CreditResult {
  balanceBefore: number;
  balanceAfter: number;
}

export type CreditExecutor = {
  execute: typeof db.execute;
  select: typeof db.select;
  update: typeof db.update;
  insert: typeof db.insert;
  transaction: typeof db.transaction;
};

type UserCreditRow = {
  credits: number;
  daily_balance: number;
  permanent_balance: number;
  timezone: string;
  daily_granted_at: string | null;
};

async function getLockedUserCredits(
  executor: CreditExecutor,
  userId: string,
): Promise<UserCreditRow> {
  const result = await executor.execute(sql`
    SELECT credits, daily_balance, permanent_balance, timezone,
           to_char(daily_granted_at, 'YYYY-MM-DD') AS daily_granted_at
    FROM "user"
    WHERE id = ${userId}
    FOR UPDATE
  `);

  const [row] = result as unknown as Array<UserCreditRow>;
  if (!row) {
    throw new Error("User not found");
  }
  return row;
}

function writeRecord(
  executor: CreditExecutor,
  args: {
    userId: string;
    type: CreditRecordType;
    amount: number;
    balanceBefore: number;
    balanceAfter: number;
    metadata?: Record<string, unknown> | null;
  },
) {
  return executor.insert(creditRecords).values({
    userId: args.userId,
    type: args.type,
    amount: args.amount,
    balanceBefore: args.balanceBefore,
    balanceAfter: args.balanceAfter,
    metadata: args.metadata ?? null,
  });
}

/**
 * Ensure the user has today's daily grant.
 * - Compares user.daily_granted_at against today's date in user.timezone.
 * - If different, zeroes yesterday's balance (writing a `daily_expire` record
 *   if it was > 0) and grants env.DAILY_GRANT_CREDITS (writing a `daily_grant`
 *   record if > 0).
 * - Locks the user row for update; safe under concurrency.
 */
export async function ensureDailyGranted(
  executor: CreditExecutor,
  userId: string,
): Promise<UserCreditRow> {
  const u = await getLockedUserCredits(executor, userId);
  const todayLocal = formatLocalDate(new Date(), u.timezone);
  if (u.daily_granted_at === todayLocal) return u;

  const expireAmount = u.daily_balance;
  const grantAmount = env.DAILY_GRANT_CREDITS;
  const creditsBefore = u.credits;
  const creditsAfterExpire = creditsBefore - expireAmount;
  const creditsAfter = creditsAfterExpire + grantAmount;

  await executor
    .update(user)
    .set({
      dailyBalance: grantAmount,
      dailyGrantedAt: todayLocal,
      credits: creditsAfter,
      updatedAt: new Date(),
    })
    .where(eq(user.id, userId));

  if (expireAmount > 0) {
    await writeRecord(executor, {
      userId,
      type: "daily_expire",
      amount: -expireAmount,
      balanceBefore: creditsBefore,
      balanceAfter: creditsAfterExpire,
    });
  }

  if (grantAmount > 0) {
    await writeRecord(executor, {
      userId,
      type: "daily_grant",
      amount: grantAmount,
      balanceBefore: creditsAfterExpire,
      balanceAfter: creditsAfter,
    });
  }

  // Return an updated snapshot so callers don't need to re-lock/re-read.
  return {
    credits: creditsAfter,
    daily_balance: grantAmount,
    permanent_balance: u.permanent_balance,
    timezone: u.timezone,
    daily_granted_at: todayLocal,
  };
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

  await writeRecord(executor, {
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
  const u = await ensureDailyGranted(executor, params.userId);

  if (u.credits < params.amount) {
    throw new Error("Insufficient credits");
  }

  const fromDaily = Math.min(params.amount, u.daily_balance);
  const fromPermanent = params.amount - fromDaily;
  const newDaily = u.daily_balance - fromDaily;
  const newPermanent = u.permanent_balance - fromPermanent;
  const balanceBefore = u.credits;
  const balanceAfter = newDaily + newPermanent;

  await executor
    .update(user)
    .set({
      dailyBalance: newDaily,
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
      creditsFromPermanent: fromPermanent,
      creditsReservationStatus: "reserved",
    })
    .where(eq(generationTasks.id, params.taskId));

  await writeRecord(executor, {
    userId: params.userId,
    type: params.type,
    amount: -params.amount,
    balanceBefore,
    balanceAfter,
    metadata: {
      ...(params.metadata ?? {}),
      fromDaily,
      fromPermanent,
      taskId: params.taskId,
      creditsReservationStatus: "reserved",
    },
  });

  return { balanceBefore, balanceAfter, fromDaily, fromPermanent };
}

/**
 * Reserve credits for a generation task. Pool priority: daily first, then permanent.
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
  refundPermanent: number;
  crossedDay: boolean;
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

  const u = await ensureDailyGranted(executor, task.userId);

  const reserveDateLocal = formatLocalDate(task.createdAt, u.timezone);
  const todayLocal = formatLocalDate(new Date(), u.timezone);
  const crossedDay = reserveDateLocal !== todayLocal;

  const refundDaily = crossedDay ? 0 : task.creditsFromDaily;
  const refundPermanent = crossedDay
    ? task.creditsFromDaily + task.creditsFromPermanent
    : task.creditsFromPermanent;
  const totalRefund = refundDaily + refundPermanent;

  const balanceBefore = u.credits;
  const balanceAfter = balanceBefore + totalRefund;

  await executor
    .update(user)
    .set({
      dailyBalance: u.daily_balance + refundDaily,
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
    await writeRecord(executor, {
      userId: task.userId,
      type: params.refundType,
      amount: totalRefund,
      balanceBefore,
      balanceAfter,
      metadata: {
        taskId: params.taskId,
        refundDaily,
        refundPermanent,
        crossedDay,
        refundReason: params.refundReason ?? null,
        creditsReservationStatus: "refunded",
      },
    });
  }

  return { balanceBefore, balanceAfter, refundDaily, refundPermanent, crossedDay };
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
export async function consumeReservation(
  taskId: string,
  tx?: CreditExecutor,
): Promise<void> {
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
    const u = await ensureDailyGranted(executor, params.userId);

    if (u.credits < params.amount) {
      throw new Error("Insufficient credits");
    }

    const fromDaily = Math.min(params.amount, u.daily_balance);
    const fromPermanent = params.amount - fromDaily;
    const balanceBefore = u.credits;
    const balanceAfter = balanceBefore - params.amount;

    await executor
      .update(user)
      .set({
        dailyBalance: u.daily_balance - fromDaily,
        permanentBalance: u.permanent_balance - fromPermanent,
        credits: balanceAfter,
        updatedAt: new Date(),
      })
      .where(eq(user.id, params.userId));

    await writeRecord(executor, {
      userId: params.userId,
      type: params.type,
      amount: -params.amount,
      balanceBefore,
      balanceAfter,
      metadata: {
        ...(params.metadata ?? {}),
        fromDaily,
        fromPermanent,
      },
    });

    return { balanceBefore, balanceAfter, fromDaily, fromPermanent };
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

// ---------------------------------------------------------------------------
// TEMPORARY BACKWARD-COMPAT SHIMS — remove in Task 12 after all callers migrate.
// Kept so Task 4 can land as a standalone commit without breaking tsc on the
// callers that will be rewritten in Tasks 7, 8, 9, 12.
// ---------------------------------------------------------------------------

/** @deprecated shim — use addPermanentCredits. */
export async function addCredits(
  userId: string,
  amount: number,
  type: CreditRecordType,
  metadata?: Record<string, unknown>,
  tx?: CreditExecutor,
): Promise<CreditResult> {
  return addPermanentCredits(userId, amount, type, metadata, tx);
}

/** @deprecated shim — use spendCreditsDirect or reserveCredits. */
export async function deductCredits(
  userId: string,
  amount: number,
  type: CreditRecordType,
  metadata?: Record<string, unknown>,
  tx?: CreditExecutor,
): Promise<CreditResult> {
  const res = await spendCreditsDirect({ userId, amount, type, metadata }, tx);
  return { balanceBefore: res.balanceBefore, balanceAfter: res.balanceAfter };
}
