import { REFERRED_REWARD } from "@repo/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../db";
import { creditRecords, referrals, rewardEvents, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import {
  applyReferral,
  generateReferralCode,
  getReferralStats,
  setReferralCode,
} from "./referral-service";

async function markSignupRewardGranted(userId: string) {
  await db.insert(rewardEvents).values({
    userId,
    type: "signup_bonus",
    status: "granted",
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
    it("should award referred credits and keep the referrer reward pending", async () => {
      const referrer = await createTestUser({ credits: 100 });
      await setReferralCode(referrer.id);
      const [referrerData] = await db.select().from(user).where(eq(user.id, referrer.id));

      const referred = await createTestUser({ credits: 0 });
      await markSignupRewardGranted(referred.id);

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

    it("should wait until the signup reward is evaluated", async () => {
      const referrer = await createTestUser();
      const referred = await createTestUser({ credits: 0 });
      const code = await setReferralCode(referrer.id);

      await expect(applyReferral(referred.id, code)).rejects.toThrow(
        "Signup reward has not been evaluated",
      );

      const [updatedReferred] = await db.select().from(user).where(eq(user.id, referred.id));
      expect(updatedReferred.referredBy).toBeNull();
      expect(await db.select().from(referrals)).toHaveLength(0);
      expect(
        await db.select().from(creditRecords).where(eq(creditRecords.type, "referral")),
      ).toHaveLength(0);
    });
  });

  describe("getReferralStats", () => {
    it("should count referrals while pending rewards remain unearned", async () => {
      const referrer = await createTestUser({ credits: 100 });
      await setReferralCode(referrer.id);
      const [referrerData] = await db.select().from(user).where(eq(user.id, referrer.id));

      const ref1 = await createTestUser({ credits: 0 });
      const ref2 = await createTestUser({ credits: 0 });
      await markSignupRewardGranted(ref1.id);
      await markSignupRewardGranted(ref2.id);

      await applyReferral(ref1.id, referrerData.referralCode!);
      await applyReferral(ref2.id, referrerData.referralCode!);

      const stats = await getReferralStats(referrer.id);

      expect(stats.totalReferrals).toBe(2);
      expect(stats.totalCreditsEarned).toBe(0);
      expect(stats.referralCode).toBe(referrerData.referralCode);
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
