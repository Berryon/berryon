/**
 * Referral Service
 * Manages referral codes, referral tracking, and reward distribution.
 */

import { eq, sql } from "drizzle-orm";
import { db } from "../db";
import { referrals, user } from "../db/schema";
import { addPermanentCredits } from "./credits-service";

/** Credits awarded to the referrer */
const REFERRER_REWARD = 50;
/** Credits awarded to the referred user */
const REFERRED_REWARD = 50;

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

/**
 * Apply a referral: awards credits to both referrer and referred user.
 */
export async function applyReferral(referredUserId: string, referralCode: string): Promise<void> {
  // Idempotency: if this user has already been bound to a referrer, silently return.
  const [existing] = await db
    .select({ referredBy: user.referredBy })
    .from(user)
    .where(eq(user.id, referredUserId));
  if (existing?.referredBy) return;

  // Find referrer by code
  const [referrer] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.referralCode, referralCode));

  if (!referrer) {
    throw new Error("Invalid referral code");
  }

  if (referrer.id === referredUserId) {
    throw new Error("Cannot refer yourself");
  }

  await db.transaction(async (tx) => {
    // Record the referral
    await tx.insert(referrals).values({
      referrerId: referrer.id,
      referredId: referredUserId,
      referrerCreditsAwarded: REFERRER_REWARD,
      referredCreditsAwarded: REFERRED_REWARD,
    });

    // Mark referred user
    await tx
      .update(user)
      .set({ referredBy: referrer.id, updatedAt: new Date() })
      .where(eq(user.id, referredUserId));

    // Award credits to both
    await addPermanentCredits(referrer.id, REFERRER_REWARD, "referral", { referredUserId }, tx);
    await addPermanentCredits(
      referredUserId,
      REFERRED_REWARD,
      "referral",
      { referrerId: referrer.id },
      tx,
    );
  });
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
