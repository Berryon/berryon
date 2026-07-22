import assert from "node:assert/strict";
import test from "node:test";
import { rewardPolicyI18nValues } from "./reward-policy-i18n";

test("referral UI shows 40 credits for both parties and keeps the weekly cap at 200", () => {
  assert.equal(rewardPolicyI18nValues.referrerRewardCredits, 40);
  assert.equal(rewardPolicyI18nValues.referredRewardCredits, 40);
  assert.equal(rewardPolicyI18nValues.weeklyReferralCapCredits, 200);
});
