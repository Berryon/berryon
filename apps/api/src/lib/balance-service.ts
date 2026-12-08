/**
 * Balance service.
 *
 * Every balance mutation goes through this module and writes one
 * `balance_ledger` row with the balance before and after it. All amounts are
 * integer micro-USD (1 USD = 1,000,000 µ$).
 *
 * Task lifecycle: reserve (debit at submission) → consume (charge = reserved)
 * or settle (charge = actual, refund the rest) or refund (charge = 0). Each
 * transition only fires from `reserved`, so retries are idempotent.
 */

import type { BalanceLedgerType } from "@repo/shared";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { db } from "../db";
import { balanceLedger, generationTasks, user } from "../db/schema";

export type BalanceExecutor = {
  execute: typeof db.execute;
  select: typeof db.select;
  update: typeof db.update;
  insert: typeof db.insert;
  transaction: typeof db.transaction;
};

export class InsufficientBalanceError extends Error {
  constructor(
    readonly requiredMicroUsd: number,
    readonly balanceMicroUsd: number,
  ) {
    super("Insufficient balance");
    this.name = "InsufficientBalanceError";
  }
}

export function isInsufficientBalanceError(error: unknown): error is InsufficientBalanceError {
  return error instanceof InsufficientBalanceError;
}

interface BalanceResult {
  balanceBeforeMicroUsd: number;
  balanceAfterMicroUsd: number;
}

function assertWholeMicroUsd(amountMicroUsd: number, label: string) {
  if (!Number.isSafeInteger(amountMicroUsd) || amountMicroUsd < 0) {
    throw new Error(`${label} must be a non-negative integer number of micro-USD`);
  }
}

/** Locks the user row for the rest of the transaction and returns its balance. */
export async function getLockedBalanceMicroUsd(
  executor: BalanceExecutor,
  userId: string,
): Promise<number> {
  const [row] = await executor
    .select({ balanceMicroUsd: user.balanceMicroUsd })
    .from(user)
    .where(eq(user.id, userId))
    .for("update");
  if (!row) throw new Error("User not found");
  return row.balanceMicroUsd;
}

export function writeLedgerEntry(
  executor: BalanceExecutor,
  args: {
    userId: string;
    type: BalanceLedgerType;
    amountMicroUsd: number;
    balanceBeforeMicroUsd: number;
    balanceAfterMicroUsd: number;
    metadata?: Record<string, unknown> | null;
  },
) {
  return executor.insert(balanceLedger).values({
    userId: args.userId,
    type: args.type,
    amountMicroUsd: args.amountMicroUsd,
    balanceBeforeMicroUsd: args.balanceBeforeMicroUsd,
    balanceAfterMicroUsd: args.balanceAfterMicroUsd,
    metadata: args.metadata ?? null,
  });
}

async function setBalance(executor: BalanceExecutor, userId: string, balanceMicroUsd: number) {
  await executor
    .update(user)
    .set({ balanceMicroUsd, updatedAt: new Date() })
    .where(eq(user.id, userId));
}

function inTransaction<T>(
  tx: BalanceExecutor | undefined,
  run: (executor: BalanceExecutor) => Promise<T>,
): Promise<T> {
  return tx ? run(tx) : db.transaction((executor) => run(executor));
}

/** Adds to the balance (top-up, signup bonus, manual grant). */
export function addBalance(
  params: {
    userId: string;
    amountMicroUsd: number;
    type: BalanceLedgerType;
    metadata?: Record<string, unknown>;
  },
  tx?: BalanceExecutor,
): Promise<BalanceResult> {
  return inTransaction(tx, async (executor) => {
    assertWholeMicroUsd(params.amountMicroUsd, "amountMicroUsd");
    const balanceBeforeMicroUsd = await getLockedBalanceMicroUsd(executor, params.userId);
    const balanceAfterMicroUsd = balanceBeforeMicroUsd + params.amountMicroUsd;
    await setBalance(executor, params.userId, balanceAfterMicroUsd);
    await writeLedgerEntry(executor, {
      userId: params.userId,
      type: params.type,
      amountMicroUsd: params.amountMicroUsd,
      balanceBeforeMicroUsd,
      balanceAfterMicroUsd,
      metadata: params.metadata,
    });
    return { balanceBeforeMicroUsd, balanceAfterMicroUsd };
  });
}

/**
 * Debits the balance for a generation task and records the amount on the task
 * row for a later refund or settlement. Throws InsufficientBalanceError when
 * the balance can't cover it.
 */
export function reserveForTask(
  params: {
    userId: string;
    taskId: string;
    amountMicroUsd: number;
    type: BalanceLedgerType;
    metadata?: Record<string, unknown>;
  },
  tx?: BalanceExecutor,
): Promise<BalanceResult> {
  return inTransaction(tx, async (executor) => {
    assertWholeMicroUsd(params.amountMicroUsd, "amountMicroUsd");
    const balanceBeforeMicroUsd = await getLockedBalanceMicroUsd(executor, params.userId);
    if (balanceBeforeMicroUsd < params.amountMicroUsd) {
      throw new InsufficientBalanceError(params.amountMicroUsd, balanceBeforeMicroUsd);
    }
    const balanceAfterMicroUsd = balanceBeforeMicroUsd - params.amountMicroUsd;

    await setBalance(executor, params.userId, balanceAfterMicroUsd);
    await executor
      .update(generationTasks)
      .set({
        reservedMicroUsd: params.amountMicroUsd,
        chargedMicroUsd: null,
        reservationStatus: "reserved",
      })
      .where(eq(generationTasks.id, params.taskId));
    await writeLedgerEntry(executor, {
      userId: params.userId,
      type: params.type,
      amountMicroUsd: -params.amountMicroUsd,
      balanceBeforeMicroUsd,
      balanceAfterMicroUsd,
      metadata: { ...(params.metadata ?? {}), taskId: params.taskId },
    });
    return { balanceBeforeMicroUsd, balanceAfterMicroUsd };
  });
}

/**
 * Marks a task reserved without debiting anything. Used when no charge
 * applies (self-host mode) so the normal finalize path stays uniform.
 */
export async function markZeroReservation(executor: BalanceExecutor, taskId: string) {
  await executor
    .update(generationTasks)
    .set({ reservedMicroUsd: 0, chargedMicroUsd: null, reservationStatus: "reserved" })
    .where(eq(generationTasks.id, taskId));
}

async function lockReservedTask(executor: BalanceExecutor, taskId: string) {
  const [task] = await executor
    .select({
      id: generationTasks.id,
      userId: generationTasks.userId,
      projectId: generationTasks.projectId,
      reservedMicroUsd: generationTasks.reservedMicroUsd,
      reservationStatus: generationTasks.reservationStatus,
    })
    .from(generationTasks)
    .where(eq(generationTasks.id, taskId))
    .for("update");
  if (!task) throw new Error("Task not found");
  return task;
}

/**
 * Returns a reserved task's full reservation. Idempotent: returns null when
 * the task isn't in `reserved`.
 */
export function refundTaskReservation(
  params: { taskId: string; refundType: BalanceLedgerType; refundReason?: string },
  tx?: BalanceExecutor,
): Promise<(BalanceResult & { refundedMicroUsd: number }) | null> {
  return inTransaction(tx, async (executor) => {
    const task = await lockReservedTask(executor, params.taskId);
    if (task.reservationStatus !== "reserved") return null;

    const refundedMicroUsd = task.reservedMicroUsd;
    const balanceBeforeMicroUsd = await getLockedBalanceMicroUsd(executor, task.userId);
    const balanceAfterMicroUsd = balanceBeforeMicroUsd + refundedMicroUsd;

    await executor
      .update(generationTasks)
      .set({ reservationStatus: "refunded", chargedMicroUsd: 0 })
      .where(eq(generationTasks.id, task.id));

    if (refundedMicroUsd > 0) {
      await setBalance(executor, task.userId, balanceAfterMicroUsd);
      await writeLedgerEntry(executor, {
        userId: task.userId,
        type: params.refundType,
        amountMicroUsd: refundedMicroUsd,
        balanceBeforeMicroUsd,
        balanceAfterMicroUsd,
        metadata: {
          taskId: task.id,
          projectId: task.projectId,
          refundReason: params.refundReason ?? null,
        },
      });
    }

    return { balanceBeforeMicroUsd, balanceAfterMicroUsd, refundedMicroUsd };
  });
}

/**
 * Marks a reserved task consumed: the full reservation becomes the charge.
 * No balance change. Idempotent: no-op unless the task is `reserved`.
 */
export async function consumeTaskReservation(taskId: string, tx?: BalanceExecutor): Promise<void> {
  await inTransaction(tx, async (executor) => {
    await executor
      .update(generationTasks)
      .set({
        reservationStatus: "consumed",
        chargedMicroUsd: sql`${generationTasks.reservedMicroUsd}`,
      })
      .where(
        and(eq(generationTasks.id, taskId), eq(generationTasks.reservationStatus, "reserved")),
      );
  });
}

/**
 * Settles a reservation for a lower final amount and returns the unused part.
 * Intended for providers whose price is only known after completion (per-layer
 * billing). The charge never exceeds the reservation.
 */
export function settleTaskReservation(
  params: {
    taskId: string;
    actualMicroUsd: number;
    refundType: BalanceLedgerType;
    metadata?: Record<string, unknown>;
  },
  tx?: BalanceExecutor,
): Promise<{ chargedMicroUsd: number; refundedMicroUsd: number } | null> {
  return inTransaction(tx, async (executor) => {
    const task = await lockReservedTask(executor, params.taskId);
    if (task.reservationStatus !== "reserved") return null;

    const chargedMicroUsd = Math.max(
      0,
      Math.min(task.reservedMicroUsd, Math.round(params.actualMicroUsd)),
    );
    const refundedMicroUsd = task.reservedMicroUsd - chargedMicroUsd;

    await executor
      .update(generationTasks)
      .set({ reservationStatus: "consumed", chargedMicroUsd })
      .where(eq(generationTasks.id, task.id));

    if (refundedMicroUsd > 0) {
      const balanceBeforeMicroUsd = await getLockedBalanceMicroUsd(executor, task.userId);
      const balanceAfterMicroUsd = balanceBeforeMicroUsd + refundedMicroUsd;
      await setBalance(executor, task.userId, balanceAfterMicroUsd);
      await writeLedgerEntry(executor, {
        userId: task.userId,
        type: params.refundType,
        amountMicroUsd: refundedMicroUsd,
        balanceBeforeMicroUsd,
        balanceAfterMicroUsd,
        metadata: {
          ...(params.metadata ?? {}),
          taskId: task.id,
          projectId: task.projectId,
          reservedMicroUsd: task.reservedMicroUsd,
          chargedMicroUsd,
          refundReason: "settled_below_reservation",
        },
      });
    }

    return { chargedMicroUsd, refundedMicroUsd };
  });
}

/**
 * Debits the balance for a synchronous operation with no generation task row.
 */
export function spendBalanceDirect(
  params: {
    userId: string;
    amountMicroUsd: number;
    type: BalanceLedgerType;
    metadata?: Record<string, unknown>;
  },
  tx?: BalanceExecutor,
): Promise<BalanceResult> {
  return inTransaction(tx, async (executor) => {
    assertWholeMicroUsd(params.amountMicroUsd, "amountMicroUsd");
    const balanceBeforeMicroUsd = await getLockedBalanceMicroUsd(executor, params.userId);
    if (balanceBeforeMicroUsd < params.amountMicroUsd) {
      throw new InsufficientBalanceError(params.amountMicroUsd, balanceBeforeMicroUsd);
    }
    const balanceAfterMicroUsd = balanceBeforeMicroUsd - params.amountMicroUsd;
    await setBalance(executor, params.userId, balanceAfterMicroUsd);
    await writeLedgerEntry(executor, {
      userId: params.userId,
      type: params.type,
      amountMicroUsd: -params.amountMicroUsd,
      balanceBeforeMicroUsd,
      balanceAfterMicroUsd,
      metadata: params.metadata,
    });
    return { balanceBeforeMicroUsd, balanceAfterMicroUsd };
  });
}

/**
 * Debits the balance for usage that already happened, such as an Agent run's
 * supplier tokens. The supplier has charged us either way, so this never
 * refuses: the balance may go negative and blocks the next run instead.
 * Callers own idempotency.
 */
export function chargeUsageAllowingNegative(
  params: {
    userId: string;
    amountMicroUsd: number;
    type: BalanceLedgerType;
    metadata?: Record<string, unknown>;
  },
  tx?: BalanceExecutor,
): Promise<BalanceResult> {
  return inTransaction(tx, async (executor) => {
    assertWholeMicroUsd(params.amountMicroUsd, "amountMicroUsd");
    const balanceBeforeMicroUsd = await getLockedBalanceMicroUsd(executor, params.userId);
    const balanceAfterMicroUsd = balanceBeforeMicroUsd - params.amountMicroUsd;
    await setBalance(executor, params.userId, balanceAfterMicroUsd);
    await writeLedgerEntry(executor, {
      userId: params.userId,
      type: params.type,
      amountMicroUsd: -params.amountMicroUsd,
      balanceBeforeMicroUsd,
      balanceAfterMicroUsd,
      metadata: params.metadata,
    });
    return { balanceBeforeMicroUsd, balanceAfterMicroUsd };
  });
}

export async function getBalanceMicroUsd(userId: string): Promise<number> {
  const [row] = await db
    .select({ balanceMicroUsd: user.balanceMicroUsd })
    .from(user)
    .where(eq(user.id, userId));
  if (!row) throw new Error("User not found");
  return row.balanceMicroUsd;
}

/** Paginated ledger for one user, newest first. */
export async function getLedgerHistory(userId: string, page: number, limit: number) {
  const offset = (page - 1) * limit;
  const [entries, [totalRow]] = await Promise.all([
    db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, userId))
      .orderBy(desc(balanceLedger.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ value: count() }).from(balanceLedger).where(eq(balanceLedger.userId, userId)),
  ]);
  return { entries, total: totalRow?.value ?? 0 };
}
