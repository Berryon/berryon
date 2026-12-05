import { MAX_WEEKLY_REFERRAL_REWARDS, REFERRER_REWARD } from "@repo/shared";
import type postgres from "postgres";

const REFERRAL_SIGNUP_APPLY_WINDOW_MS = 15 * 60 * 1000;

type TimestampValue = Date | string;

type PendingReferralRow = {
  id: string;
  referrer_id: string;
  created_at: TimestampValue;
};

type ReferredUserRow = {
  created_at: TimestampValue;
};

type ReferralCreditsRow = {
  total: number | string | null;
};

type LockedUserCreditsRow = {
  credits: number | string;
  permanent_balance: number | string;
};

export type ReferralRewardDecision =
  | { kind: "grant"; creditsAwarded: typeof REFERRER_REWARD }
  | {
      kind: "blocked";
      reason: "applied_after_signup_window" | "signup_bonus_blocked" | "weekly_cap_reached";
      creditsAwarded: 0;
    };

export type ReferralRewardDecisionInput = {
  referredUserCreatedAt: Date;
  referralCreatedAt: Date;
  hasBlockedSignupBonus: boolean;
  awardedThisWeek: number;
};

/**
 * Keep this comparison identical to the legacy API helper. In particular, a
 * referral timestamp in the future is not rejected by the legacy rule.
 */
export function isWithinReferralSignupApplyWindow(userCreatedAt: Date, appliedAt: Date): boolean {
  return appliedAt.getTime() - userCreatedAt.getTime() <= REFERRAL_SIGNUP_APPLY_WINDOW_MS;
}

export function getCurrentUtcWeekBounds(now: Date): { start: Date; end: Date } {
  const day = now.getUTCDay();
  const daysSinceMonday = (day + 6) % 7;
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysSinceMonday),
  );
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 7);
  return { start, end };
}

export function decideQualifiedReferralReward(
  input: ReferralRewardDecisionInput,
): ReferralRewardDecision {
  if (!isWithinReferralSignupApplyWindow(input.referredUserCreatedAt, input.referralCreatedAt)) {
    return {
      kind: "blocked",
      reason: "applied_after_signup_window",
      creditsAwarded: 0,
    };
  }

  if (input.hasBlockedSignupBonus) {
    return {
      kind: "blocked",
      reason: "signup_bonus_blocked",
      creditsAwarded: 0,
    };
  }

  const remainingHeadroom = MAX_WEEKLY_REFERRAL_REWARDS - input.awardedThisWeek;
  if (remainingHeadroom < REFERRER_REWARD) {
    return {
      kind: "blocked",
      reason: "weekly_cap_reached",
      creditsAwarded: 0,
    };
  }

  return { kind: "grant", creditsAwarded: REFERRER_REWARD };
}

function asDate(value: TimestampValue): Date {
  return value instanceof Date ? value : new Date(value);
}

async function blockReferral(
  tx: postgres.TransactionSql,
  referralId: string,
  reason: Exclude<ReferralRewardDecision, { kind: "grant" }>["reason"],
  now: Date,
): Promise<void> {
  await tx`
    UPDATE referrals
    SET referrer_reward_status = 'blocked',
        referrer_reward_qualified_at = ${now},
        referrer_reward_blocked_reason = ${reason},
        referrer_credits_awarded = 0
    WHERE id = ${referralId}
      AND referrer_reward_status = 'pending'
  `;
}

async function hasBlockedSignupBonus(
  tx: postgres.TransactionSql,
  referredUserId: string,
): Promise<boolean> {
  const rows = await tx<{ id: string }[]>`
    SELECT id
    FROM reward_events
    WHERE user_id = ${referredUserId}
      AND type = 'signup_bonus'
      AND status = 'blocked'
    LIMIT 1
  `;
  return rows.length > 0;
}

async function lockReferrerRewardCap(
  tx: postgres.TransactionSql,
  referrerId: string,
): Promise<void> {
  const lockKey = `referral_referrer:${referrerId}`;
  await tx`
    SELECT pg_advisory_xact_lock(hashtext(${lockKey})::bigint)
  `;
}

async function getReferralCreditsAwardedThisWeek(
  tx: postgres.TransactionSql,
  referrerId: string,
  now: Date,
): Promise<number> {
  const { start, end } = getCurrentUtcWeekBounds(now);
  const [row] = await tx<ReferralCreditsRow[]>`
    SELECT SUM(referrer_credits_awarded) AS total
    FROM referrals
    WHERE referrer_id = ${referrerId}
      AND referrer_reward_status = 'granted'
      AND referrer_reward_awarded_at >= ${start}
      AND referrer_reward_awarded_at < ${end}
  `;
  return Number(row?.total ?? 0);
}

async function addPermanentCredits(
  tx: postgres.TransactionSql,
  userId: string,
  amount: number,
  metadata: { referredUserId: string; referralId: string },
): Promise<void> {
  const [userRow] = await tx<LockedUserCreditsRow[]>`
    SELECT credits, permanent_balance
    FROM "user"
    WHERE id = ${userId}
    FOR UPDATE
  `;

  if (!userRow) throw new Error("User not found");

  const balanceBefore = Number(userRow.credits);
  const balanceAfter = balanceBefore + amount;
  const permanentBalanceAfter = Number(userRow.permanent_balance) + amount;

  await tx`
    UPDATE "user"
    SET permanent_balance = ${permanentBalanceAfter},
        credits = ${balanceAfter},
        updated_at = ${new Date()}
    WHERE id = ${userId}
  `;

  await tx`
    INSERT INTO credit_records (
      user_id,
      type,
      amount,
      balance_before,
      balance_after,
      metadata
    )
    VALUES (
      ${userId},
      'referral',
      ${amount},
      ${balanceBefore},
      ${balanceAfter},
      ${JSON.stringify(metadata)}::jsonb
    )
  `;
}

async function grantReferrerRewardForReferral(
  tx: postgres.TransactionSql,
  referral: PendingReferralRow,
  referredUserId: string,
  referredUserCreatedAt: Date,
  now: Date,
): Promise<void> {
  const signupBonusBlocked = await hasBlockedSignupBonus(tx, referredUserId);
  if (signupBonusBlocked) {
    const decision = decideQualifiedReferralReward({
      referredUserCreatedAt,
      referralCreatedAt: asDate(referral.created_at),
      hasBlockedSignupBonus: true,
      awardedThisWeek: 0,
    });
    if (decision.kind !== "blocked") throw new Error("Invalid referral reward decision");
    await blockReferral(tx, referral.id, decision.reason, now);
    return;
  }

  await lockReferrerRewardCap(tx, referral.referrer_id);

  const awardedThisWeek = await getReferralCreditsAwardedThisWeek(tx, referral.referrer_id, now);
  const decision = decideQualifiedReferralReward({
    referredUserCreatedAt,
    referralCreatedAt: asDate(referral.created_at),
    hasBlockedSignupBonus: false,
    awardedThisWeek,
  });

  if (decision.kind === "blocked") {
    await blockReferral(tx, referral.id, decision.reason, now);
    return;
  }

  await addPermanentCredits(tx, referral.referrer_id, decision.creditsAwarded, {
    referredUserId,
    referralId: referral.id,
  });

  await tx`
    UPDATE referrals
    SET referrer_reward_status = 'granted',
        referrer_reward_qualified_at = ${now},
        referrer_reward_awarded_at = ${now},
        referrer_credits_awarded = ${decision.creditsAwarded},
        referrer_reward_blocked_reason = NULL
    WHERE id = ${referral.id}
      AND referrer_reward_status = 'pending'
  `;
}

/**
 * Qualify legacy pending referrals inside the caller's transaction.
 *
 * This function deliberately does not begin or commit a transaction. The row
 * locks, advisory lock, credit mutation, credit record, and referral status
 * update must share the caller's transaction boundary.
 */
export async function grantQualifiedReferralRewardsTx(
  tx: postgres.TransactionSql,
  referredUserId: string,
): Promise<void> {
  await tx`
    SELECT id
    FROM referrals
    WHERE referred_id = ${referredUserId}
      AND referrer_reward_status = 'pending'
    FOR UPDATE
  `;

  const pendingReferrals = await tx<PendingReferralRow[]>`
    SELECT id, referrer_id, created_at
    FROM referrals
    WHERE referred_id = ${referredUserId}
      AND referrer_reward_status = 'pending'
  `;

  if (pendingReferrals.length === 0) return;

  const now = new Date();
  const [referredUser] = await tx<ReferredUserRow[]>`
    SELECT created_at
    FROM "user"
    WHERE id = ${referredUserId}
    LIMIT 1
  `;

  if (!referredUser) return;

  const referredUserCreatedAt = asDate(referredUser.created_at);
  for (const referral of pendingReferrals) {
    const referralCreatedAt = asDate(referral.created_at);
    if (!isWithinReferralSignupApplyWindow(referredUserCreatedAt, referralCreatedAt)) {
      await blockReferral(tx, referral.id, "applied_after_signup_window", now);
      continue;
    }

    await grantReferrerRewardForReferral(tx, referral, referredUserId, referredUserCreatedAt, now);
  }
}
