/**
 * Credits system configuration
 * Single source of truth for credit-related constants and types
 */

/** Credits awarded to new users on signup.
 * 50 credits ≈ 5x nano-banana-2 basic images — enough to experience the product,
 * small enough to preserve first-purchase motivation. */
export const SIGNUP_BONUS_CREDITS = 50;

/** Credits granted daily to beta users.
 * 300 credits ≈ 20-60 image generations per day — enough for real creative work. */
export const DAILY_GRANT_CREDITS = 300;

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
  "video",
  "video_refund",
  "manual_grant",
  "referral",
  "daily_grant",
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
  video: "Video Generation",
  video_refund: "Video Generation (Refund)",
  manual_grant: "Credit Grant",
  referral: "Referral Reward",
  daily_grant: "Daily Grant",
};
