import {
  MAX_WEEKLY_REFERRAL_REWARDS,
  REFERRED_REWARD,
  REFERRER_REWARD,
  SIGNUP_BONUS_CREDITS,
} from "@repo/shared";

export const rewardPolicyI18nValues = {
  signupBonusCredits: SIGNUP_BONUS_CREDITS,
  referrerRewardCredits: REFERRER_REWARD,
  referredRewardCredits: REFERRED_REWARD,
  weeklyReferralCapCredits: MAX_WEEKLY_REFERRAL_REWARDS,
} as const;
