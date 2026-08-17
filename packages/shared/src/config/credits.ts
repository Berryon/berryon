/**
 * Credits system configuration
 * Single source of truth for credit-related constants and types
 */

/** Credits awarded to new users on signup.
 * 200 credits gives new users enough room to try core generation flows
 * before their first purchase. */
export const SIGNUP_BONUS_CREDITS = 200;

/** Credits granted to each user at the start of their local day. */
export const DAILY_GRANT_CREDITS = 60;

/** All possible credit record types */
export const CREDIT_RECORD_TYPES = [
  "signup_bonus",
  "purchase",
  "generation",
  "generation_refund",
  "inpaint",
  "inpaint_refund",
  "upscale",
  "upscale_refund",
  "background_remove",
  "background_remove_refund",
  "decompose",
  "decompose_free",
  "decompose_refund",
  "video",
  "video_refund",
  "manual_grant",
  "referral",
  "daily_grant",
  "daily_expire",
  "subscription_grant",
  "subscription_expire",
] as const;

export type CreditRecordType = (typeof CREDIT_RECORD_TYPES)[number];
