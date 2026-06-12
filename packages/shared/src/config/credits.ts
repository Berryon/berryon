/**
 * Credits system configuration
 * Single source of truth for credit-related constants and types
 */

/** Credits awarded to new users on signup.
 * 100 credits gives new users enough room to try core generation flows
 * before their first purchase. */
export const SIGNUP_BONUS_CREDITS = 100;

/** Credits granted to each user at the start of their local day. */
export const DAILY_GRANT_CREDITS = 50;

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

/** Human-readable labels for credit record types (English fallback) */
export const CREDIT_RECORD_LABELS: Record<CreditRecordType, string> = {
  signup_bonus: "Registration Bonus",
  purchase: "Credit Purchase",
  generation: "Image Generation",
  generation_refund: "Image Generation (Refund)",
  inpaint: "Inpainting",
  inpaint_refund: "Inpainting (Refund)",
  upscale: "Upscaling",
  upscale_refund: "Upscaling (Refund)",
  background_remove: "Background Removal",
  background_remove_refund: "Background Removal (Refund)",
  decompose: "Layer Decomposition",
  video: "Video Generation",
  video_refund: "Video Generation (Refund)",
  manual_grant: "Credit Grant",
  referral: "Referral Reward",
  daily_grant: "Daily Grant",
  daily_expire: "Daily Credits Expired",
  subscription_grant: "Subscription Credits",
  subscription_expire: "Subscription Credits Expired",
};
