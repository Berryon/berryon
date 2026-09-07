/**
 * Referral Service
 * Manages referral codes, referral tracking, and reward distribution.
 */

import { MAX_WEEKLY_REFERRAL_REWARDS, REFERRED_REWARD, REFERRER_REWARD } from "@repo/shared";
import { and, eq, gte, lt, sql, sum } from "drizzle-orm";
import { db } from "../db";
import { creditRecords, generationTasks, referrals, rewardEvents, user } from "../db/schema";
import { addPermanentCredits, type CreditExecutor } from "./credits-service";

const REFERRAL_SIGNUP_APPLY_WINDOW_MS = 15 * 60 * 1000;
const REFERRAL_QUALIFICATION_AGE_MS = 24 * 60 * 60 * 1000;

function isWithinReferralSignupApplyWindow(userCreatedAt: Date, appliedAt: Date): boolean {
  return appliedAt.getTime() - userCreatedAt.getTime() <= REFERRAL_SIGNUP_APPLY_WINDOW_MS;
}

/**
 * Generate a random 8-character referral code.
 */
export function generateReferralCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I, O, 0, 1 to avoid confusion
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

/**
 * Set a unique referral code for a user (generates one if needed).
 */
export async function setReferralCode(userId: string): Promise<string> {
  // Try up to 3 times in case of collision
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = generateReferralCode();
    try {
      await db
        .update(user)
        .set({ referralCode: code, updatedAt: new Date() })
        .where(eq(user.id, userId));
      return code;
    } catch {
      // Unique constraint violation — retry
      if (attempt === 2) throw new Error("Failed to generate unique referral code");
    }
  }
  throw new Error("Failed to generate unique referral code");
}

export async function referralCodeExists(referralCode: string): Promise<boolean> {
  const [referrer] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.referralCode, referralCode.trim().toUpperCase()))
    .limit(1);

  return !!referrer;
}

/**
 * Apply a referral: awards credits to the referred user immediately.
 */
export async function applyReferral(referredUserId: string, referralCode: string): Promise<void> {
  await db.transaction(async (tx) => {
    const now = new Date();
    const normalizedReferralCode = referralCode.trim().toUpperCase();

    const [referredUser] = await tx
      .select({ id: user.id, referredBy: user.referredBy, createdAt: user.createdAt })
      .from(user)
      .where(eq(user.id, referredUserId))
      .for("update");

    if (!referredUser) {
      throw new Error("User not found");
    }

    // Idempotency: if this user has already been bound to a referrer, silently return.
    if (referredUser.referredBy) return;

    // Referral rewards are signup-only. The post-login apply endpoint exists to bridge
    // external auth redirects, so keep a short grace window after account creation.
    if (!isWithinReferralSignupApplyWindow(referredUser.createdAt, now)) {
      throw new Error("Referral can only be applied during signup");
    }

    const [referrer] = await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.referralCode, normalizedReferralCode));

    if (!referrer) {
      throw new Error("Invalid referral code");
    }

    if (referrer.id === referredUserId) {
      throw new Error("Cannot refer yourself");
    }

    const signupRewardStatus = await getSignupRewardStatus(tx, referredUserId);
    if (signupRewardStatus === "unresolved") {
      throw new Error("Signup reward has not been evaluated");
    }
    const signupBonusBlocked = signupRewardStatus === "blocked";

    // Record the referral
    const [referral] = await tx
      .insert(referrals)
      .values({
        referrerId: referrer.id,
        referredId: referredUserId,
        referrerCreditsAwarded: 0,
        referredCreditsAwarded: signupBonusBlocked ? 0 : REFERRED_REWARD,
        referrerRewardStatus: signupBonusBlocked ? "blocked" : "pending",
        referrerRewardQualifiedAt: signupBonusBlocked ? now : null,
        referrerRewardBlockedReason: signupBonusBlocked ? "signup_bonus_blocked" : null,
      })
      .returning();

    if (!referral) {
      throw new Error("Failed to create referral");
    }

    // Mark referred user
    await tx
      .update(user)
      .set({ referredBy: referrer.id, updatedAt: now })
      .where(eq(user.id, referredUserId));

    if (!signupBonusBlocked) {
      await addPermanentCredits(
        referredUserId,
        REFERRED_REWARD,
        "referral",
        { referrerId: referrer.id },
        tx,
      );
    }
  });
}

function getCurrentUtcWeekBounds(now: Date): { start: Date; end: Date } {
  const day = now.getUTCDay();
  const daysSinceMonday = (day + 6) % 7;
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysSinceMonday),
  );
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 7);
  return { start, end };
}

async function getSignupRewardStatus(
  executor: CreditExecutor,
  referredUserId: string,
): Promise<"granted" | "blocked" | "unresolved"> {
  const [creditRecord] = await executor
    .select({ id: creditRecords.id })
    .from(creditRecords)
    .where(and(eq(creditRecords.userId, referredUserId), eq(creditRecords.type, "signup_bonus")))
    .limit(1);
  if (creditRecord) return "granted";

  const events = await executor
    .select({ status: rewardEvents.status })
    .from(rewardEvents)
    .where(and(eq(rewardEvents.userId, referredUserId), eq(rewardEvents.type, "signup_bonus")));

  if (events.some((event) => event.status === "granted")) return "granted";
  if (events.some((event) => event.status === "blocked")) return "blocked";
  return "unresolved";
}

async function getReferralCreditsAwardedThisWeek(
  executor: CreditExecutor,
  referrerId: string,
  now: Date,
): Promise<number> {
  const { start, end } = getCurrentUtcWeekBounds(now);
  const [row] = await executor
    .select({ total: sum(referrals.referrerCreditsAwarded) })
    .from(referrals)
    .where(
      and(
        eq(referrals.referrerId, referrerId),
        eq(referrals.referrerRewardStatus, "granted"),
        gte(referrals.referrerRewardAwardedAt, start),
        lt(referrals.referrerRewardAwardedAt, end),
      ),
    );

  return Number(row?.total ?? 0);
}

async function lockReferrerRewardCap(executor: CreditExecutor, referrerId: string): Promise<void> {
  const lockKey = `referral_referrer:${referrerId}`;
  await executor.execute(sql`
    SELECT pg_advisory_xact_lock(hashtext(${lockKey})::bigint)
  `);
}

async function grantReferrerRewardForReferral(
  executor: CreditExecutor,
  referral: typeof referrals.$inferSelect,
  referredUserId: string,
  now: Date,
): Promise<void> {
  const signupRewardStatus = await getSignupRewardStatus(executor, referredUserId);
  if (signupRewardStatus !== "granted") {
    await executor
      .update(referrals)
      .set({
        referrerRewardStatus: "blocked",
        referrerRewardQualifiedAt: now,
        referrerRewardBlockedReason:
          signupRewardStatus === "blocked" ? "signup_bonus_blocked" : "signup_bonus_not_granted",
        referrerCreditsAwarded: 0,
      })
      .where(and(eq(referrals.id, referral.id), eq(referrals.referrerRewardStatus, "pending")));
    return;
  }

  await lockReferrerRewardCap(executor, referral.referrerId);

  const awardedThisWeek = await getReferralCreditsAwardedThisWeek(
    executor,
    referral.referrerId,
    now,
  );
  const remainingHeadroom = MAX_WEEKLY_REFERRAL_REWARDS - awardedThisWeek;

  if (remainingHeadroom < REFERRER_REWARD) {
    await executor
      .update(referrals)
      .set({
        referrerRewardStatus: "blocked",
        referrerRewardQualifiedAt: now,
        referrerRewardBlockedReason: "weekly_cap_reached",
        referrerCreditsAwarded: 0,
      })
      .where(and(eq(referrals.id, referral.id), eq(referrals.referrerRewardStatus, "pending")));
    return;
  }

  await addPermanentCredits(
    referral.referrerId,
    REFERRER_REWARD,
    "referral",
    { referredUserId, referralId: referral.id },
    executor,
  );

  await executor
    .update(referrals)
    .set({
      referrerRewardStatus: "granted",
      referrerRewardQualifiedAt: now,
      referrerRewardAwardedAt: now,
      referrerCreditsAwarded: REFERRER_REWARD,
      referrerRewardBlockedReason: null,
    })
    .where(and(eq(referrals.id, referral.id), eq(referrals.referrerRewardStatus, "pending")));
}

async function executeGrantQualifiedReferralRewardsForUser(
  executor: CreditExecutor,
  referredUserId: string,
): Promise<void> {
  await executor.execute(sql`
    SELECT id
    FROM referrals
    WHERE referred_id = ${referredUserId}
      AND referrer_reward_status = 'pending'
    FOR UPDATE
  `);

  const pendingReferrals = await executor
    .select()
    .from(referrals)
    .where(
      and(eq(referrals.referredId, referredUserId), eq(referrals.referrerRewardStatus, "pending")),
    );

  if (pendingReferrals.length === 0) return;

  const now = new Date();

  const [referredUser] = await executor
    .select({ createdAt: user.createdAt })
    .from(user)
    .where(eq(user.id, referredUserId))
    .limit(1);

  if (!referredUser) return;
  if (now.getTime() - referredUser.createdAt.getTime() < REFERRAL_QUALIFICATION_AGE_MS) {
    return;
  }

  const [successfulGeneration] = await executor
    .select({ id: generationTasks.id })
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.userId, referredUserId),
        eq(generationTasks.status, "succeeded"),
        eq(generationTasks.creditsReservationStatus, "consumed"),
      ),
    )
    .limit(1);
  if (!successfulGeneration) return;

  const eligibleReferrals: typeof pendingReferrals = [];
  for (const referral of pendingReferrals) {
    if (isWithinReferralSignupApplyWindow(referredUser.createdAt, referral.createdAt)) {
      eligibleReferrals.push(referral);
      continue;
    }

    await executor
      .update(referrals)
      .set({
        referrerRewardStatus: "blocked",
        referrerRewardQualifiedAt: now,
        referrerRewardBlockedReason: "applied_after_signup_window",
        referrerCreditsAwarded: 0,
      })
      .where(and(eq(referrals.id, referral.id), eq(referrals.referrerRewardStatus, "pending")));
  }

  for (const referral of eligibleReferrals) {
    await grantReferrerRewardForReferral(executor, referral, referredUserId, now);
  }
}

/*
 * Legacy exports below keep the existing lazy qualification call sites working for
 * referrals created before immediate signup rewards were enabled.
 */
export async function grantQualifiedReferralRewardsForUser(
  referredUserId: string,
  tx?: CreditExecutor,
): Promise<void> {
  if (tx) return executeGrantQualifiedReferralRewardsForUser(tx, referredUserId);
  return db.transaction((transaction) =>
    executeGrantQualifiedReferralRewardsForUser(transaction, referredUserId),
  );
}

/**
 * Get referral statistics for a user.
 */
export async function getReferralStats(userId: string): Promise<{
  referralCode: string | null;
  totalReferrals: number;
  totalCreditsEarned: number;
}> {
  const [userData] = await db
    .select({ referralCode: user.referralCode })
    .from(user)
    .where(eq(user.id, userId));

  if (!userData) throw new Error("User not found");

  const [stats] = await db
    .select({
      count: sql<number>`count(*)::int`,
      totalCredits: sql<number>`coalesce(sum(${referrals.referrerCreditsAwarded}), 0)::int`,
    })
    .from(referrals)
    .where(eq(referrals.referrerId, userId));

  return {
    referralCode: userData.referralCode,
    totalReferrals: stats?.count ?? 0,
    totalCreditsEarned: stats?.totalCredits ?? 0,
  };
}
