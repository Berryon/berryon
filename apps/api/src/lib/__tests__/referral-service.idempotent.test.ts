import { REFERRED_REWARD, REFERRER_REWARD } from "@repo/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../../db";
import { creditRecords, referrals, user } from "../../db/schema";
import { createTestUser } from "../../test";
import { applyReferral, setReferralCode } from "../referral-service";

describe("applyReferral — idempotency", () => {
  it("silently returns when the referred user is already bound", async () => {
    const referrer = await createTestUser();
    const referred = await createTestUser();
    const code = await setReferralCode(referrer.id);

    // First apply — should succeed
    await applyReferral(referred.id, code);

    const referredBalanceAfterFirst = (
      await db.select({ credits: user.credits }).from(user).where(eq(user.id, referred.id))
    )[0]?.credits;
    const referrerBalanceAfterFirst = (
      await db.select({ credits: user.credits }).from(user).where(eq(user.id, referrer.id))
    )[0]?.credits;

    // Second apply — must NOT throw, must NOT double-award
    await applyReferral(referred.id, code);

    const referredBalanceAfterSecond = (
      await db.select({ credits: user.credits }).from(user).where(eq(user.id, referred.id))
    )[0]?.credits;
    const referrerBalanceAfterSecond = (
      await db.select({ credits: user.credits }).from(user).where(eq(user.id, referrer.id))
    )[0]?.credits;

    expect(referredBalanceAfterSecond).toBe(referredBalanceAfterFirst);
    expect(referrerBalanceAfterSecond).toBe(referrerBalanceAfterFirst);

    const [referral] = await db
      .select()
      .from(referrals)
      .where(eq(referrals.referredId, referred.id));
    expect(referral?.referrerCreditsAwarded).toBe(REFERRER_REWARD);
    expect(referral?.referredCreditsAwarded).toBe(REFERRED_REWARD);
    expect(referral?.referrerRewardStatus).toBe("granted");

    const referralCreditRecords = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.type, "referral"));
    expect(referralCreditRecords).toHaveLength(2);
    expect(referralCreditRecords.map((record) => record.amount).sort((a, b) => a - b)).toEqual([
      REFERRER_REWARD,
      REFERRED_REWARD,
    ]);
  });
});
