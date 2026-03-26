/**
 * Credits system configuration
 * Single source of truth for credit-related constants and types
 */

/** Credits awarded to new users on signup.
 * 50 credits ≈ 5x nano-banana-2 basic images — enough to experience the product,
 * small enough to preserve first-purchase motivation. */
export const SIGNUP_BONUS_CREDITS = 50;

/** All possible credit record types */
export const CREDIT_RECORD_TYPES = [
  "signup_bonus",
  "purchase",
  "generation",
  "inpaint",
  "upscale",
  "video",
  "admin_grant",
  "referral",
] as const;

export type CreditRecordType = (typeof CREDIT_RECORD_TYPES)[number];

/** Human-readable labels for credit record types */
export const CREDIT_RECORD_LABELS: Record<CreditRecordType, string> = {
  signup_bonus: "Registration Bonus",
  purchase: "Credit Purchase",
  generation: "Image Generation",
  inpaint: "Inpainting",
  upscale: "Upscaling",
  video: "Video Generation",
  admin_grant: "Admin Grant",
  referral: "Referral Reward",
};
