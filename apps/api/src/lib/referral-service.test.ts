import { REFERRED_REWARD, REFERRER_REWARD } from "@repo/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../db";
import { creditRecords, generationTasks, referrals, user } from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";
import {
  applyReferral,
  generateReferralCode,
  getReferralStats,
  grantQualifiedReferralRewardsForUser,
  setReferralCode,
} from "./referral-service";

async function ageUser(userId: string) {
  const createdAt = new Date("2026-04-27T00:00:00.000Z");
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

describe("referral-service", () => {
  describe("generateReferralCode", () => {
    it("should generate a unique 8-char code", () => {
      const code = generateReferralCode();
      expect(code).toHaveLength(8);
      expect(code).toMatch(/^[A-Z0-9]+$/);
    });

    it("should generate different codes each time", () => {
      const codes = new Set(Array.from({ length: 10 }, () => generateReferralCode()));
      expect(codes.size).toBe(10);
    });
  });

  describe("setReferralCode", () => {
    it("should set a referral code on a user", async () => {
      const testUser = await createTestUser();

      await setReferralCode(testUser.id);

      const [updated] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(updated.referralCode).toBeTruthy();
      expect(updated.referralCode).toHaveLength(8);
    });
  });

  describe("applyReferral", () => {
    it("should award referred credits immediately and leave referrer reward pending", async () => {
      const referrer = await createTestUser({ credits: 100 });
      await setReferralCode(referrer.id);
      const [referrerData] = await db.select().from(user).where(eq(user.id, referrer.id));

      const referred = await createTestUser({ credits: 0 });

      await applyReferral(referred.id, referrerData.referralCode!);

      const [updatedReferrer] = await db.select().from(user).where(eq(user.id, referrer.id));
      expect(updatedReferrer.credits).toBe(100);

      const [updatedReferred] = await db.select().from(user).where(eq(user.id, referred.id));
      expect(updatedReferred.credits).toBe(REFERRED_REWARD);

      const refs = await db.select().from(referrals);
      expect(refs).toHaveLength(1);
      expect(refs[0].referrerId).toBe(referrer.id);
      expect(refs[0].referredId).toBe(referred.id);
      expect(refs[0].referrerCreditsAwarded).toBe(0);
      expect(refs[0].referredCreditsAwarded).toBe(REFERRED_REWARD);
      expect(refs[0].referrerRewardStatus).toBe("pending");
    });

    it("should throw for invalid referral code", async () => {
      const referred = await createTestUser();

      await expect(applyReferral(referred.id, "INVALID1")).rejects.toThrow("Invalid referral code");
    });

    it("should prevent self-referral", async () => {
      const testUser = await createTestUser();
      await setReferralCode(testUser.id);
      const [data] = await db.select().from(user).where(eq(user.id, testUser.id));

      await expect(applyReferral(testUser.id, data.referralCode!)).rejects.toThrow(
        "Cannot refer yourself",
      );
    });

    it("should reject referral rewards for already-registered users", async () => {
      const referrer = await createTestUser({ credits: 100 });
      const code = await setReferralCode(referrer.id);
      const existingUser = await createTestUser({ credits: 0 });

      await db
        .update(user)
        .set({ createdAt: new Date("2026-04-27T00:00:00.000Z") })
        .where(eq(user.id, existingUser.id));

      await expect(applyReferral(existingUser.id, code)).rejects.toThrow(
        "Referral can only be applied during signup",
      );

      const [updatedExistingUser] = await db
        .select()
        .from(user)
        .where(eq(user.id, existingUser.id));
      const refs = await db.select().from(referrals);
      const referralCreditRecords = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.type, "referral"));

      expect(updatedExistingUser.credits).toBe(0);
      expect(updatedExistingUser.referredBy).toBeNull();
      expect(refs).toHaveLength(0);
      expect(referralCreditRecords).toHaveLength(0);
    });
  });

  describe("getReferralStats", () => {
    it("should return referral count and total credits", async () => {
      const referrer = await createTestUser({ credits: 100 });
      await setReferralCode(referrer.id);
      const [referrerData] = await db.select().from(user).where(eq(user.id, referrer.id));

      const ref1 = await createTestUser({ credits: 0 });
      const ref2 = await createTestUser({ credits: 0 });

      await applyReferral(ref1.id, referrerData.referralCode!);
      await applyReferral(ref2.id, referrerData.referralCode!);

      const statsBeforeQualification = await getReferralStats(referrer.id);

      expect(statsBeforeQualification.totalReferrals).toBe(2);
      expect(statsBeforeQualification.totalCreditsEarned).toBe(0);
      expect(statsBeforeQualification.referralCode).toBe(referrerData.referralCode);

      await ageUser(ref1.id);
      await createConsumedSuccessfulGeneration(ref1.id);
      await grantQualifiedReferralRewardsForUser(ref1.id);

      const statsAfterQualification = await getReferralStats(referrer.id);

      expect(statsAfterQualification.totalReferrals).toBe(2);
      expect(statsAfterQualification.totalCreditsEarned).toBe(REFERRER_REWARD);
      expect(statsAfterQualification.referralCode).toBe(referrerData.referralCode);
    });

    it("should return zero stats for user with no referrals", async () => {
      const testUser = await createTestUser();
      await setReferralCode(testUser.id);

      const stats = await getReferralStats(testUser.id);

      expect(stats.totalReferrals).toBe(0);
      expect(stats.totalCreditsEarned).toBe(0);
    });
  });
});
