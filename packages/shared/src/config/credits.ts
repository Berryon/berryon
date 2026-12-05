/**
 * Credits system configuration
 * Single source of truth for credit-related constants and types
 */

/** Credits awarded to new users on signup. */
export const SIGNUP_BONUS_CREDITS = 100;

/** Daily grants are disabled; historical balances still expire and refund normally. */
export const DAILY_GRANT_CREDITS = 0;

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
