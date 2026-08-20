import { REFERRED_REWARD } from "@repo/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../../db";
import { creditRecords, referrals, rewardEvents, user } from "../../db/schema";
import { createTestUser } from "../../test";
import { applyReferral, setReferralCode } from "../referral-service";

describe("applyReferral — idempotency", () => {
  it("silently returns when the referred user is already bound", async () => {
    const referrer = await createTestUser();
    const referred = await createTestUser();
    const code = await setReferralCode(referrer.id);
    await db.insert(rewardEvents).values({
      userId: referred.id,
      type: "signup_bonus",
      status: "granted",
    });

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
    expect(referral?.referrerCreditsAwarded).toBe(0);
    expect(referral?.referredCreditsAwarded).toBe(REFERRED_REWARD);
    expect(referral?.referrerRewardStatus).toBe("pending");

    const referralCreditRecords = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.type, "referral"));
    expect(referralCreditRecords).toHaveLength(1);
    expect(referralCreditRecords[0]?.amount).toBe(REFERRED_REWARD);
  });
});
