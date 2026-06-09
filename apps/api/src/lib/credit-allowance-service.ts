import {
  type CreditRecordType,
  DAILY_GRANT_CREDITS,
  getEffectiveMembershipTier,
  getMembershipEntitlements,
} from "@repo/shared";
import type { MembershipStatus, MembershipTier } from "@repo/shared";
import { eq, sql } from "drizzle-orm";
import type { db } from "../db";
import { creditRecords, user } from "../db/schema";
import { formatLocalDate } from "./local-date";

export type CreditExecutor = {
  execute: typeof db.execute;
  select: typeof db.select;
  update: typeof db.update;
  insert: typeof db.insert;
  transaction: typeof db.transaction;
};

export type UserCreditRow = {
  credits: number;
  daily_balance: number;
  subscription_balance: number;
  permanent_balance: number;
  timezone: string;
  daily_granted_at: string | null;
  subscription_granted_at: string | null;
  membership_tier: MembershipTier;
  membership_status: MembershipStatus;
  subscription_current_period_start: Date | null;
  subscription_current_period_end: Date | null;
};

export async function getLockedUserCredits(
  executor: CreditExecutor,
  userId: string,
): Promise<UserCreditRow> {
  const result = await executor.execute(sql`
    SELECT credits, daily_balance, subscription_balance, permanent_balance, timezone,
           to_char(daily_granted_at, 'YYYY-MM-DD') AS daily_granted_at,
           to_char(subscription_granted_at, 'YYYY-MM-DD') AS subscription_granted_at,
           membership_tier,
           membership_status,
           subscription_current_period_start,
           subscription_current_period_end
    FROM "user"
    WHERE id = ${userId}
    FOR UPDATE
  `);

  const [row] = result as unknown as Array<UserCreditRow>;
  if (!row) throw new Error("User not found");
  return row;
}

export function writeCreditRecord(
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

export async function ensureDailyGranted(
  executor: CreditExecutor,
  userId: string,
): Promise<UserCreditRow> {
  const u = await getLockedUserCredits(executor, userId);
  const todayLocal = formatLocalDate(new Date(), u.timezone);
  if (u.daily_granted_at === todayLocal) return u;

  const expireAmount = u.daily_balance;
  const grantAmount = DAILY_GRANT_CREDITS;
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
    await writeCreditRecord(executor, {
      userId,
      type: "daily_expire",
      amount: -expireAmount,
      balanceBefore: creditsBefore,
      balanceAfter: creditsAfterExpire,
    });
  }

  if (grantAmount > 0) {
    await writeCreditRecord(executor, {
      userId,
      type: "daily_grant",
      amount: grantAmount,
      balanceBefore: creditsAfterExpire,
      balanceAfter: creditsAfter,
    });
  }

  return {
    ...u,
    credits: creditsAfter,
    daily_balance: grantAmount,
    daily_granted_at: todayLocal,
  };
}

export function getSubscriptionGrantDate(u: UserCreditRow): string {
  if (u.subscription_current_period_start instanceof Date) {
    return formatLocalDate(u.subscription_current_period_start, u.timezone);
  }

  return `${formatLocalDate(new Date(), u.timezone).slice(0, 7)}-01`;
}

export function isDateInCurrentSubscriptionPeriod(date: Date, u: UserCreditRow): boolean {
  if (u.subscription_current_period_start && u.subscription_current_period_end) {
    return date >= u.subscription_current_period_start && date < u.subscription_current_period_end;
  }

  return formatLocalDate(date, u.timezone).slice(0, 7) === getSubscriptionGrantDate(u).slice(0, 7);
}

export async function ensureSubscriptionAllowance(
  executor: CreditExecutor,
  userId: string,
): Promise<UserCreditRow> {
  const u = await getLockedUserCredits(executor, userId);
  const effectiveTier = getEffectiveMembershipTier({
    tier: u.membership_tier,
    status: u.membership_status,
  });

  if (effectiveTier === "free") {
    if (u.subscription_balance <= 0) return u;

    const balanceBefore = u.credits;
    const balanceAfter = balanceBefore - u.subscription_balance;
    await executor
      .update(user)
      .set({ subscriptionBalance: 0, credits: balanceAfter, updatedAt: new Date() })
      .where(eq(user.id, userId));

    await writeCreditRecord(executor, {
      userId,
      type: "subscription_expire",
      amount: -u.subscription_balance,
      balanceBefore,
      balanceAfter,
      metadata: { reason: "membership_inactive" },
    });

    return { ...u, credits: balanceAfter, subscription_balance: 0 };
  }

  const grantDate = getSubscriptionGrantDate(u);
  if (u.subscription_granted_at === grantDate) return u;

  const monthlyCredits = getMembershipEntitlements(effectiveTier).monthlyCredits;
  const expireAmount = u.subscription_balance;
  const balanceBefore = u.credits;
  const balanceAfterExpire = balanceBefore - expireAmount;
  const balanceAfter = balanceAfterExpire + monthlyCredits;

  await executor
    .update(user)
    .set({
      subscriptionBalance: monthlyCredits,
      subscriptionGrantedAt: grantDate,
      credits: balanceAfter,
      updatedAt: new Date(),
    })
    .where(eq(user.id, userId));

  if (expireAmount > 0) {
    await writeCreditRecord(executor, {
      userId,
      type: "subscription_expire",
      amount: -expireAmount,
      balanceBefore,
      balanceAfter: balanceAfterExpire,
      metadata: { grantDate },
    });
  }

  if (monthlyCredits > 0) {
    await writeCreditRecord(executor, {
      userId,
      type: "subscription_grant",
      amount: monthlyCredits,
      balanceBefore: balanceAfterExpire,
      balanceAfter,
      metadata: { tier: effectiveTier, grantDate },
    });
  }

  return {
    ...u,
    credits: balanceAfter,
    subscription_balance: monthlyCredits,
    subscription_granted_at: grantDate,
  };
}
