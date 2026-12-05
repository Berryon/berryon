import { z } from "zod";

export const SIGNUP_FIRST_TOUCH_HEADER = "X-Berryon-First-Touch";
export const SIGNUP_ATTRIBUTION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

// ponytail: measure current growth entry points; extend this list when another route has an observation plan.
export const signupLandingPaths = [
  "/",
  "/app",
  "/pricing",
  "/tools",
  "/guides/skincare-packaging-design",
  "/normal-map-generator",
  "/batch-image-cropper",
  "/ascii-art-generator",
  "/image-resizer",
] as const;

export const signupSources = [
  "direct",
  "google",
  "bing",
  "duckduckgo",
  "chatgpt",
  "perplexity",
  "claude",
  "gemini",
  "copilot",
  "x",
  "xiaohongshu",
  "unknown",
] as const;

export const signupMediums = [
  "direct",
  "organic",
  "organic_social",
  "referral",
  "unknown",
] as const;

// Browser-reported acquisition metadata is a claim, not proof of recommendation or revenue causality.
export const signupFirstTouchSchema = z
  .object({
    landingPath: z.enum(signupLandingPaths).nullable(),
    source: z.enum(signupSources),
    medium: z.enum(signupMediums),
    utmSource: z.enum(signupSources).nullable(),
    utmMedium: z.enum(signupMediums).nullable(),
    utmCampaign: z.literal("melt_workflow_20261005").nullable(),
    utmContent: z.enum(["thread", "carousel", "starter_20261007"]).nullable(),
  })
  .strict();

export const captureSignupAttributionSchema = z
  .object({ firstTouch: signupFirstTouchSchema })
  .strict();

export const signupAttributionCookieSchema = z
  .object({ firstTouch: signupFirstTouchSchema, capturedAt: z.iso.datetime() })
  .strict();

export const signupAttributionSchema = z
  .object({
    version: z.literal(1),
    firstTouch: signupFirstTouchSchema.nullable(),
    capturedAt: z.iso.datetime().nullable(),
    method: z.enum(["google_oauth", "google_one_tap", "discord_oauth", "email_otp", "unknown"]),
  })
  .strict();

export type SignupFirstTouch = z.infer<typeof signupFirstTouchSchema>;
export type SignupAttribution = z.infer<typeof signupAttributionSchema>;
export type SignupAttributionCookie = z.infer<typeof signupAttributionCookieSchema>;
