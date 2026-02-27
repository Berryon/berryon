import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../db";
import { referrals, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import {
  applyReferral,
  generateReferralCode,
  getReferralStats,
  setReferralCode,
} from "./referral-service";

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
    it("should award credits to both referrer and referred user", async () => {
      const referrer = await createTestUser({ credits: 100 });
      await setReferralCode(referrer.id);
      const [referrerData] = await db.select().from(user).where(eq(user.id, referrer.id));

      const referred = await createTestUser({ credits: 0 });

      await applyReferral(referred.id, referrerData.referralCode!);

      // Verify referrer got credits
      const [updatedReferrer] = await db.select().from(user).where(eq(user.id, referrer.id));
      expect(updatedReferrer.credits).toBeGreaterThan(100);

      // Verify referred got credits
      const [updatedReferred] = await db.select().from(user).where(eq(user.id, referred.id));
      expect(updatedReferred.credits).toBeGreaterThan(0);

      // Verify referral record created
      const refs = await db.select().from(referrals);
      expect(refs).toHaveLength(1);
      expect(refs[0].referrerId).toBe(referrer.id);
      expect(refs[0].referredId).toBe(referred.id);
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

      const stats = await getReferralStats(referrer.id);

      expect(stats.totalReferrals).toBe(2);
      expect(stats.totalCreditsEarned).toBeGreaterThan(0);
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
