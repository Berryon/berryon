/**
 * Credits Service
 * Centralized credit operations with audit trail.
 * All credit mutations (add/deduct) MUST go through this service.
 */

import type { CreditRecordType } from "@repo/shared";
import { count, desc, eq } from "drizzle-orm";
import { db } from "../db";
import { creditRecords, user } from "../db/schema";

interface CreditResult {
  balanceBefore: number;
  balanceAfter: number;
}

// Transaction-compatible database interface (db or tx both work)
type DbLike = {
  select: typeof db.select;
  update: typeof db.update;
  insert: typeof db.insert;
};

async function executeAddCredits(
  executor: DbLike,
  userId: string,
  amount: number,
  type: CreditRecordType,
  metadata?: Record<string, unknown>,
): Promise<CreditResult> {
  const [userRecord] = await executor
    .select({ credits: user.credits })
    .from(user)
    .where(eq(user.id, userId));
  if (!userRecord) throw new Error("User not found");

  const balanceBefore = userRecord.credits;
  const balanceAfter = balanceBefore + amount;

  await executor
    .update(user)
    .set({ credits: balanceAfter, updatedAt: new Date() })
    .where(eq(user.id, userId));

  await executor.insert(creditRecords).values({
    userId,
    type,
    amount,
    balanceBefore,
    balanceAfter,
    metadata: metadata ?? null,
  });

  return { balanceBefore, balanceAfter };
}

async function executeDeductCredits(
  executor: DbLike,
  userId: string,
  amount: number,
  type: CreditRecordType,
  metadata?: Record<string, unknown>,
): Promise<CreditResult> {
  const [userRecord] = await executor
    .select({ credits: user.credits })
    .from(user)
    .where(eq(user.id, userId));
  if (!userRecord) throw new Error("User not found");

  const balanceBefore = userRecord.credits;
  if (balanceBefore < amount) {
    throw new Error("Insufficient credits");
  }

  const balanceAfter = balanceBefore - amount;

  await executor
    .update(user)
    .set({ credits: balanceAfter, updatedAt: new Date() })
    .where(eq(user.id, userId));

  await executor.insert(creditRecords).values({
    userId,
    type,
    amount: -amount,
    balanceBefore,
    balanceAfter,
    metadata: metadata ?? null,
  });

  return { balanceBefore, balanceAfter };
}

/**
 * Add credits to a user and create an audit record.
 * If `tx` is provided, runs within that transaction. Otherwise creates its own.
 */
export async function addCredits(
  userId: string,
  amount: number,
  type: CreditRecordType,
  metadata?: Record<string, unknown>,
  tx?: DbLike,
): Promise<CreditResult> {
  if (tx) return executeAddCredits(tx, userId, amount, type, metadata);
  return db.transaction((tx) => executeAddCredits(tx, userId, amount, type, metadata));
}

/**
 * Deduct credits from a user and create an audit record.
 * Throws if user has insufficient credits.
 * If `tx` is provided, runs within that transaction. Otherwise creates its own.
 */
export async function deductCredits(
  userId: string,
  amount: number,
  type: CreditRecordType,
  metadata?: Record<string, unknown>,
  tx?: DbLike,
): Promise<CreditResult> {
  if (tx) return executeDeductCredits(tx, userId, amount, type, metadata);
  return db.transaction((tx) => executeDeductCredits(tx, userId, amount, type, metadata));
}

/**
 * Get paginated credit history for a user.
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

  const [records, [{ value: total }]] = await Promise.all([
    db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, userId))
      .orderBy(desc(creditRecords.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ value: count() }).from(creditRecords).where(eq(creditRecords.userId, userId)),
  ]);

  return { records, total };
}
