import type { PlanTier, SubscriptionBillingInterval, SubscriptionStatus } from "@repo/shared";
import {
  type CreditRecordType,
  DAILY_GRANT_CREDITS,
  getEffectivePlanTier,
  getPlanEntitlements,
} from "@repo/shared";
import { eq, sql } from "drizzle-orm";
import type { db } from "../db";
import { creditRecords, user } from "../db/schema";
import { env } from "../env";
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
  plan_tier: PlanTier;
  subscription_status: SubscriptionStatus;
  subscription_billing_interval: SubscriptionBillingInterval | null;
  subscription_current_period_start: Date | string | null;
  subscription_current_period_end: Date | string | null;
};

type SubscriptionPeriodRow = Pick<
  UserCreditRow,
  | "timezone"
  | "subscription_billing_interval"
  | "subscription_current_period_start"
  | "subscription_current_period_end"
>;

export async function getLockedUserCredits(
  executor: CreditExecutor,
  userId: string,
): Promise<UserCreditRow> {
  const result = await executor.execute(sql`
    SELECT credits, daily_balance, subscription_balance, permanent_balance, timezone,
           to_char(daily_granted_at, 'YYYY-MM-DD') AS daily_granted_at,
           to_char(subscription_granted_at, 'YYYY-MM-DD') AS subscription_granted_at,
           plan_tier,
           subscription_status,
           subscription_billing_interval,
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

export function needsDailyAllowanceRefresh(
  u: Pick<UserCreditRow, "daily_balance" | "daily_granted_at" | "timezone">,
  now = new Date(),
): boolean {
  if (DAILY_GRANT_CREDITS === 0 && u.daily_balance === 0) return false;
  const todayLocal = formatLocalDate(now, u.timezone);
  return u.daily_granted_at !== todayLocal;
}

export async function ensureDailyGranted(
  executor: CreditExecutor,
  userId: string,
  lockedUser?: UserCreditRow,
): Promise<UserCreditRow> {
  const u = lockedUser ?? (await getLockedUserCredits(executor, userId));
  if (DAILY_GRANT_CREDITS === 0 && u.daily_balance === 0) return u;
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

type LocalDateParts = {
  year: number;
  month: number;
  day: number;
};

function parseLocalDate(value: string): LocalDateParts {
  const [year, month, day] = value.split("-").map((part) => Number.parseInt(part, 10));
  return { year, month, day };
}

function formatDateParts(parts: LocalDateParts): string {
  return [
    parts.year.toString().padStart(4, "0"),
    parts.month.toString().padStart(2, "0"),
    parts.day.toString().padStart(2, "0"),
  ].join("-");
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function addMonthsClamped(start: LocalDateParts, offset: number): LocalDateParts {
  const zeroBasedMonth = start.month - 1 + offset;
  const year = start.year + Math.floor(zeroBasedMonth / 12);
  const month = (((zeroBasedMonth % 12) + 12) % 12) + 1;
  const day = Math.min(start.day, lastDayOfMonth(year, month));
  return { year, month, day };
}

function monthDistance(start: LocalDateParts, end: LocalDateParts): number {
  return (end.year - start.year) * 12 + (end.month - start.month);
}

function dateStringCompare(a: string, b: string): number {
  return a === b ? 0 : a < b ? -1 : 1;
}

function formatSubscriptionPeriodDate(value: Date | string | null, timezone: string) {
  if (value instanceof Date) return formatLocalDate(value, timezone);
  if (typeof value !== "string") return null;

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : formatLocalDate(parsed, timezone);
}

function getPaidPeriodStartDate(u: SubscriptionPeriodRow): string | null {
  return formatSubscriptionPeriodDate(u.subscription_current_period_start, u.timezone);
}

function getPaidPeriodEndDate(u: SubscriptionPeriodRow): string | null {
  return formatSubscriptionPeriodDate(u.subscription_current_period_end, u.timezone);
}

export function getSubscriptionGrantDate(u: SubscriptionPeriodRow): string | null {
  const paidPeriodStart = getPaidPeriodStartDate(u);
  if (!paidPeriodStart) return null;

  const paidPeriodEnd = getPaidPeriodEndDate(u);
  const todayLocal = formatLocalDate(new Date(), u.timezone);
  if (dateStringCompare(todayLocal, paidPeriodStart) < 0) return null;
  if (paidPeriodEnd && dateStringCompare(todayLocal, paidPeriodEnd) >= 0) return null;

  if (u.subscription_billing_interval !== "annual") {
    return paidPeriodStart;
  }

  const startParts = parseLocalDate(paidPeriodStart);
  const todayParts = parseLocalDate(todayLocal);
  let offset = monthDistance(startParts, todayParts);
  let grantDate = formatDateParts(addMonthsClamped(startParts, offset));
  if (dateStringCompare(grantDate, todayLocal) > 0) {
    offset -= 1;
    grantDate = formatDateParts(addMonthsClamped(startParts, offset));
  }

  if (dateStringCompare(grantDate, paidPeriodStart) < 0) return null;
  return grantDate;
}

function getSubscriptionGrantEndDate(u: SubscriptionPeriodRow, grantDate: string): string {
  const grantEndDate = formatDateParts(addMonthsClamped(parseLocalDate(grantDate), 1));
  const paidPeriodEnd = getPaidPeriodEndDate(u);
  if (paidPeriodEnd && dateStringCompare(paidPeriodEnd, grantEndDate) < 0) {
    return paidPeriodEnd;
  }
  return grantEndDate;
}

export function getSubscriptionNextRefreshDate(u: SubscriptionPeriodRow): string | null {
  const grantDate = getSubscriptionGrantDate(u);
  return grantDate ? getSubscriptionGrantEndDate(u, grantDate) : null;
}

export function isDateInCurrentSubscriptionPeriod(date: Date, u: UserCreditRow): boolean {
  const grantDate = getSubscriptionGrantDate(u);
  if (!grantDate) return false;

  const localDate = formatLocalDate(date, u.timezone);
  const grantEndDate = getSubscriptionGrantEndDate(u, grantDate);
  return (
    dateStringCompare(localDate, grantDate) >= 0 && dateStringCompare(localDate, grantEndDate) < 0
  );
}

export function needsSubscriptionAllowanceRefresh(
  u: Pick<
    UserCreditRow,
    | "plan_tier"
    | "subscription_status"
    | "subscription_balance"
    | "subscription_granted_at"
    | "timezone"
    | "subscription_billing_interval"
    | "subscription_current_period_start"
    | "subscription_current_period_end"
  >,
): boolean {
  const effectiveTier = getEffectivePlanTier({
    tier: u.plan_tier,
    status: u.subscription_status,
  });
  if (effectiveTier === "free") {
    return u.subscription_balance > 0;
  }
  const grantDate = getSubscriptionGrantDate(u);
  if (!grantDate) return false;
  return u.subscription_granted_at !== grantDate;
}

export async function ensureSubscriptionAllowance(
  executor: CreditExecutor,
  userId: string,
  lockedUser?: UserCreditRow,
): Promise<UserCreditRow> {
  const u = lockedUser ?? (await getLockedUserCredits(executor, userId));
  const effectiveTier = getEffectivePlanTier({
    tier: u.plan_tier,
    status: u.subscription_status,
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
      metadata: { reason: "subscription_inactive" },
    });

    return { ...u, credits: balanceAfter, subscription_balance: 0 };
  }

  const grantDate = getSubscriptionGrantDate(u);
  if (!grantDate) return u;
  if (u.subscription_granted_at === grantDate) return u;

  const monthlyCredits = getPlanEntitlements(effectiveTier).monthlyCredits;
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

/**
 * Refresh both daily and subscription credit pools while acquiring the
 * `user FOR UPDATE` row lock only once per transaction.
 */
export async function ensureAllCreditAllowances(
  executor: CreditExecutor,
  userId: string,
): Promise<UserCreditRow> {
  const locked = await getLockedUserCredits(executor, userId);
  const afterDaily = await ensureDailyGranted(executor, userId, locked);
  const afterSub = await ensureSubscriptionAllowance(executor, userId, afterDaily);
  const isSelfHost =
    env.SELF_HOST_MODE ||
    process.env.SELF_HOST_MODE === "true" ||
    process.env.SELF_HOST_MODE === "1";
  if (isSelfHost && afterSub.permanent_balance < 10_000) {
    const grantAmount = 10_000;
    const balanceBefore = afterSub.credits;
    const balanceAfter = balanceBefore + grantAmount;
    const newPermanent = afterSub.permanent_balance + grantAmount;
    await executor
      .update(user)
      .set({
        permanentBalance: newPermanent,
        credits: balanceAfter,
        updatedAt: new Date(),
      })
      .where(eq(user.id, userId));
    await writeCreditRecord(executor, {
      userId,
      type: "manual_grant",
      amount: grantAmount,
      balanceBefore,
      balanceAfter,
      metadata: { reason: "self_host_auto_topup" },
    });
    return {
      ...afterSub,
      credits: balanceAfter,
      permanent_balance: newPermanent,
    };
  }
  return afterSub;
}
