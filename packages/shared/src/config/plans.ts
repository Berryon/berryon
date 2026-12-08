/**
 * Account limits and legacy subscription vocabulary.
 *
 * Every account has the same limits. New subscriptions can't be started; the
 * plan and status types remain so Stripe webhooks for existing subscriptions
 * keep updating status until they end.
 */

export const PLAN_TIERS = ["free", "starter", "creator", "pro", "studio"] as const;
export const [, ...PAID_PLAN_TIERS] = PLAN_TIERS;

export type PlanTier = (typeof PLAN_TIERS)[number];
export type PaidPlanTier = (typeof PAID_PLAN_TIERS)[number];

export const SUBSCRIPTION_STATUSES = [
  "inactive",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
] as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const SUBSCRIPTION_BILLING_INTERVALS = ["monthly", "annual"] as const;

export type SubscriptionBillingInterval = (typeof SUBSCRIPTION_BILLING_INTERVALS)[number];

const GIBIBYTE_BYTES = 1024 * 1024 * 1024;

/** Limits shared by every account. */
export const BERRYON_ACCOUNT_LIMITS = {
  maxActiveGenerationTasks: 8,
  workspaceStorageLimitBytes: 20 * GIBIBYTE_BYTES,
} as const;

export type BerryonAccountLimits = typeof BERRYON_ACCOUNT_LIMITS;

export function isPaidPlanTier(value: string): value is PaidPlanTier {
  return (PAID_PLAN_TIERS as readonly string[]).includes(value);
}
