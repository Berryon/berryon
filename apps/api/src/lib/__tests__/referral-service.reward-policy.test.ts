import { MAX_WEEKLY_REFERRAL_REWARDS, REFERRED_REWARD, REFERRER_REWARD } from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../../db";
import { creditRecords, generationTasks, referrals, rewardEvents, user } from "../../db/schema";
import { createTestProject, createTestUser } from "../../test";
import {
  applyReferral,
  grantQualifiedReferralRewardsForUser,
  setReferralCode,
} from "../referral-service";

async function ageUser(userId: string, createdAt = new Date("2026-04-27T00:00:00.000Z")) {
  await db.update(user).set({ createdAt }).where(eq(user.id, userId));
  await db
    .update(referrals)
    .set({ createdAt: new Date(createdAt.getTime() + 5 * 60 * 1000) })
    .where(eq(referrals.referredId, userId));
}

async function createConsumedSuccessfulGeneration(userId: string) {
  const project = await createTestProject(userId);
  await db.insert(generationTasks).values({
    projectId: project.id,
    userId,
    type: "image_generate",
    status: "succeeded",
    requestPayload: {
      projectId: project.id,
      prompt: "qualified",
      model: "nano-banana-2",
      aspectRatio: "1:1",
      imageSize: "1K",
      numberOfImages: 1,
    },
    provider: "fal",
    providerModel: "nano-banana-2",
    creditsReserved: 20,
    creditsReservationStatus: "consumed",
    finishedAt: new Date("2026-04-28T00:00:00.000Z"),
  });
}

async function markSignupRewardGranted(userId: string) {
  await db.insert(rewardEvents).values({
    userId,
    type: "signup_bonus",
    status: "granted",
  });
}

async function setupReferral() {
  const referrer = await createTestUser({ credits: 100 });
  const referred = await createTestUser({ credits: 0 });
  const code = await setReferralCode(referrer.id);
  await markSignupRewardGranted(referred.id);

  await applyReferral(referred.id, code);

  return { referrer, referred };
}

async function createAwardedReferralForCurrentWeek(referrerId: string, amount: number) {
  const referred = await createTestUser();
  const awardedAt = new Date();
  await db.insert(referrals).values({
    referrerId,
    referredId: referred.id,
    referrerCreditsAwarded: amount,
    referredCreditsAwarded: REFERRED_REWARD,
    referrerRewardStatus: "granted",
    referrerRewardQualifiedAt: awardedAt,
    referrerRewardAwardedAt: awardedAt,
  });
}

async function getReferral(referredUserId: string) {
  const [referral] = await db
    .select()
    .from(referrals)
    .where(eq(referrals.referredId, referredUserId));
  return referral;
}

describe("referral-service reward policy", () => {
  it("grants only the referred-user reward when signup referral is applied", async () => {
    const { referrer, referred } = await setupReferral();

    const [updatedReferrer] = await db.select().from(user).where(eq(user.id, referrer.id));
    const [updatedReferred] = await db.select().from(user).where(eq(user.id, referred.id));

    expect(updatedReferrer.credits).toBe(referrer.credits);
    expect(updatedReferred.credits).toBe(REFERRED_REWARD);
  });

  it("keeps the referrer reward pending before qualification", async () => {
    const { referred } = await setupReferral();

    const referral = await getReferral(referred.id);

    expect(referral?.referrerCreditsAwarded).toBe(0);
    expect(referral?.referredCreditsAwarded).toBe(REFERRED_REWARD);
    expect(referral?.referrerRewardStatus).toBe("pending");
    expect(referral?.referrerRewardQualifiedAt).toBeNull();
    expect(referral?.referrerRewardAwardedAt).toBeNull();
  });

  it("does not grant a pending reward before account age and generation qualification", async () => {
    const referrer = await createTestUser({ credits: 100 });
    const referred = await createTestUser({ credits: 0 });
    await db.update(user).set({ referredBy: referrer.id }).where(eq(user.id, referred.id));
    await db.insert(referrals).values({
      referrerId: referrer.id,
      referredId: referred.id,
      referrerCreditsAwarded: 0,
      referredCreditsAwarded: REFERRED_REWARD,
      referrerRewardStatus: "pending",
    });

    await grantQualifiedReferralRewardsForUser(referred.id);

    const referral = await getReferral(referred.id);
    const [updatedReferrer] = await db.select().from(user).where(eq(user.id, referrer.id));
    const records = await db
      .select()
      .from(creditRecords)
      .where(and(eq(creditRecords.userId, referrer.id), eq(creditRecords.type, "referral")));

    expect(referral?.referrerRewardStatus).toBe("pending");
    expect(referral?.referrerCreditsAwarded).toBe(0);
    expect(updatedReferrer.credits).toBe(referrer.credits);
    expect(records).toHaveLength(0);
  });

  it("grants a pending referrer reward after 24 hours and a consumed generation", async () => {
    const { referrer, referred } = await setupReferral();
    await ageUser(referred.id);
    await createConsumedSuccessfulGeneration(referred.id);

    await grantQualifiedReferralRewardsForUser(referred.id);

    const referral = await getReferral(referred.id);
    const [updatedReferrer] = await db.select().from(user).where(eq(user.id, referrer.id));
    const records = await db
      .select()
      .from(creditRecords)
      .where(and(eq(creditRecords.userId, referrer.id), eq(creditRecords.type, "referral")));

    await grantQualifiedReferralRewardsForUser(referred.id);

    const recordsAfterRetry = await db
      .select()
      .from(creditRecords)
      .where(and(eq(creditRecords.userId, referrer.id), eq(creditRecords.type, "referral")));
    expect(referral?.referrerRewardStatus).toBe("granted");
    expect(referral?.referrerCreditsAwarded).toBe(REFERRER_REWARD);
    expect(referral?.referrerRewardQualifiedAt).toBeTruthy();
    expect(referral?.referrerRewardAwardedAt).toBeTruthy();
    expect(updatedReferrer.credits).toBe(referrer.credits + REFERRER_REWARD);
    expect(records).toHaveLength(1);
    expect(recordsAfterRetry).toHaveLength(1);
  });

  it("blocks the referrer reward when the current UTC week cap is exhausted", async () => {
    const referrer = await createTestUser({ credits: 100 });
    const referred = await createTestUser({ credits: 0 });
    const code = await setReferralCode(referrer.id);
    await createAwardedReferralForCurrentWeek(referrer.id, MAX_WEEKLY_REFERRAL_REWARDS);
    await markSignupRewardGranted(referred.id);

    await applyReferral(referred.id, code);
    await ageUser(referred.id);
    await createConsumedSuccessfulGeneration(referred.id);
    await grantQualifiedReferralRewardsForUser(referred.id);

    const referral = await getReferral(referred.id);
    const [updatedReferrer] = await db.select().from(user).where(eq(user.id, referrer.id));

    expect(referral?.referrerRewardStatus).toBe("blocked");
    expect(referral?.referrerCreditsAwarded).toBe(0);
    expect(referral?.referrerRewardBlockedReason).toBe("weekly_cap_reached");
    expect(updatedReferrer.credits).toBe(referrer.credits);
  });

  it("blocks the referrer reward when less than the full reward remains this week", async () => {
    const referrer = await createTestUser({ credits: 100 });
    const referred = await createTestUser({ credits: 0 });
    const code = await setReferralCode(referrer.id);
    await createAwardedReferralForCurrentWeek(referrer.id, MAX_WEEKLY_REFERRAL_REWARDS - 5);
    await markSignupRewardGranted(referred.id);

    await applyReferral(referred.id, code);
    await ageUser(referred.id);
    await createConsumedSuccessfulGeneration(referred.id);
    await grantQualifiedReferralRewardsForUser(referred.id);

    const referral = await getReferral(referred.id);
    const [updatedReferrer] = await db.select().from(user).where(eq(user.id, referrer.id));
    const [updatedReferred] = await db.select().from(user).where(eq(user.id, referred.id));

    expect(referral?.referrerRewardStatus).toBe("blocked");
    expect(referral?.referrerCreditsAwarded).toBe(0);
    expect(referral?.referrerRewardBlockedReason).toBe("weekly_cap_reached");
    expect(updatedReferrer.credits).toBe(referrer.credits);
    expect(updatedReferred.credits).toBe(REFERRED_REWARD);
  });

  it("does not re-award backfilled legacy grants and counts them toward weekly cap", async () => {
    const referrer = await createTestUser({ credits: 100 });
    const legacyReferred = await createTestUser({ credits: 0 });
    const pendingReferred = await createTestUser({ credits: 0 });
    const awardedAt = new Date();
    const code = await setReferralCode(referrer.id);
    await markSignupRewardGranted(pendingReferred.id);

    await db.insert(referrals).values({
      referrerId: referrer.id,
      referredId: legacyReferred.id,
      referrerCreditsAwarded: MAX_WEEKLY_REFERRAL_REWARDS - REFERRER_REWARD,
      referredCreditsAwarded: REFERRED_REWARD,
      referrerRewardStatus: "granted",
      referrerRewardQualifiedAt: awardedAt,
      referrerRewardAwardedAt: awardedAt,
      createdAt: awardedAt,
    });
    await applyReferral(pendingReferred.id, code);
    await ageUser(legacyReferred.id);
    await ageUser(pendingReferred.id);
    await createConsumedSuccessfulGeneration(legacyReferred.id);
    await createConsumedSuccessfulGeneration(pendingReferred.id);

    await grantQualifiedReferralRewardsForUser(legacyReferred.id);
    await grantQualifiedReferralRewardsForUser(pendingReferred.id);

    const [updatedReferrer] = await db.select().from(user).where(eq(user.id, referrer.id));
    const [weeklyTotal] = await db
      .select({
        total: sql<number>`coalesce(sum(${referrals.referrerCreditsAwarded}), 0)::int`,
      })
      .from(referrals)
      .where(eq(referrals.referrerId, referrer.id));
    const records = await db
      .select()
      .from(creditRecords)
      .where(and(eq(creditRecords.userId, referrer.id), eq(creditRecords.type, "referral")));

    expect(updatedReferrer.credits).toBe(referrer.credits + REFERRER_REWARD);
    expect(weeklyTotal?.total).toBe(MAX_WEEKLY_REFERRAL_REWARDS);
    expect(records).toHaveLength(1);
    expect(records[0]?.amount).toBe(REFERRER_REWARD);
  });

  it("serializes concurrent signup rewards so weekly cap headroom is not exceeded", async () => {
    const referrer = await createTestUser({ credits: 100 });
    const code = await setReferralCode(referrer.id);
    const firstReferred = await createTestUser({ credits: 0 });
    const secondReferred = await createTestUser({ credits: 0 });
    await markSignupRewardGranted(firstReferred.id);
    await markSignupRewardGranted(secondReferred.id);

    await createAwardedReferralForCurrentWeek(
      referrer.id,
      MAX_WEEKLY_REFERRAL_REWARDS - REFERRER_REWARD,
    );

    await Promise.all([
      applyReferral(firstReferred.id, code),
      applyReferral(secondReferred.id, code),
    ]);
    await ageUser(firstReferred.id);
    await ageUser(secondReferred.id);
    await createConsumedSuccessfulGeneration(firstReferred.id);
    await createConsumedSuccessfulGeneration(secondReferred.id);
    await Promise.all([
      grantQualifiedReferralRewardsForUser(firstReferred.id),
      grantQualifiedReferralRewardsForUser(secondReferred.id),
    ]);

    const [weeklyTotal] = await db
      .select({
        total: sql<number>`coalesce(sum(${referrals.referrerCreditsAwarded}), 0)::int`,
      })
      .from(referrals)
      .where(eq(referrals.referrerId, referrer.id));
    const grantedReferralRows = await db
      .select()
      .from(referrals)
      .where(
        and(
          eq(referrals.referrerId, referrer.id),
          eq(referrals.referrerCreditsAwarded, REFERRER_REWARD),
        ),
      );
    const blockedReferralRows = await db
      .select()
      .from(referrals)
      .where(
        and(eq(referrals.referrerId, referrer.id), eq(referrals.referrerRewardStatus, "blocked")),
      );

    expect(weeklyTotal?.total).toBe(MAX_WEEKLY_REFERRAL_REWARDS);
    expect(grantedReferralRows).toHaveLength(1);
    expect(blockedReferralRows).toHaveLength(1);
  });

  it("blocks the referrer reward when the referred user's signup bonus was blocked", async () => {
    const referrer = await createTestUser({ credits: 100 });
    const referred = await createTestUser({ credits: 0 });
    const code = await setReferralCode(referrer.id);
    await db.insert(rewardEvents).values({
      userId: referred.id,
      type: "signup_bonus",
      status: "blocked",
      reason: "ip_weekly_limit",
    });

    await applyReferral(referred.id, code);

    const referral = await getReferral(referred.id);
    const [updatedReferrer] = await db.select().from(user).where(eq(user.id, referrer.id));

    expect(referral?.referrerRewardStatus).toBe("blocked");
    expect(referral?.referrerCreditsAwarded).toBe(0);
    expect(referral?.referrerRewardBlockedReason).toBe("signup_bonus_blocked");
    expect(updatedReferrer.credits).toBe(referrer.credits);
    const [updatedReferred] = await db.select().from(user).where(eq(user.id, referred.id));
    expect(updatedReferred.credits).toBe(0);
  });

  it("blocks pending legacy referrals that were applied after signup", async () => {
    const referrer = await createTestUser({ credits: 100 });
    const existingUser = await createTestUser({ credits: 0 });
    const oldCreatedAt = new Date("2026-04-27T00:00:00.000Z");

    await db
      .update(user)
      .set({ createdAt: oldCreatedAt, referredBy: referrer.id })
      .where(eq(user.id, existingUser.id));
    await db.insert(referrals).values({
      referrerId: referrer.id,
      referredId: existingUser.id,
      referrerCreditsAwarded: 0,
      referredCreditsAwarded: REFERRED_REWARD,
      referrerRewardStatus: "pending",
    });
    await createConsumedSuccessfulGeneration(existingUser.id);

    await grantQualifiedReferralRewardsForUser(existingUser.id);

    const referral = await getReferral(existingUser.id);
    const [updatedReferrer] = await db.select().from(user).where(eq(user.id, referrer.id));
    const referralCreditRecords = await db
      .select()
      .from(creditRecords)
      .where(and(eq(creditRecords.userId, referrer.id), eq(creditRecords.type, "referral")));

    expect(referral?.referrerRewardStatus).toBe("blocked");
    expect(referral?.referrerCreditsAwarded).toBe(0);
    expect(referral?.referrerRewardBlockedReason).toBe("applied_after_signup_window");
    expect(updatedReferrer.credits).toBe(referrer.credits);
    expect(referralCreditRecords).toHaveLength(0);
  });
});
