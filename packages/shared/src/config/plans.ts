export const PLAN_TIERS = ["free", "starter", "creator", "pro", "studio"] as const;
export const [, ...PAID_PLAN_TIERS] = PLAN_TIERS;

export type PlanTier = (typeof PLAN_TIERS)[number];
export type PaidPlanTier = (typeof PAID_PLAN_TIERS)[number];

export const DEFAULT_PLAN_TIER: PlanTier = "free";

export const SUBSCRIPTION_STATUSES = [
  "inactive",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
] as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const DEFAULT_SUBSCRIPTION_STATUS: SubscriptionStatus = "inactive";

export const SUBSCRIPTION_BILLING_INTERVALS = ["monthly", "annual"] as const;

export type SubscriptionBillingInterval = (typeof SUBSCRIPTION_BILLING_INTERVALS)[number];

export const BERRYON_EARLY_BIRD_DISCOUNT_PERCENT = 20;

export const BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT = BERRYON_EARLY_BIRD_DISCOUNT_PERCENT;

const PLAN_TIER_RANK: Record<PlanTier, number> = {
  free: 0,
  starter: 1,
  creator: 2,
  pro: 3,
  studio: 4,
};

const GIBIBYTE_BYTES = 1024 * 1024 * 1024;

export const BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES = {
  free: 2 * GIBIBYTE_BYTES,
  starter: 20 * GIBIBYTE_BYTES,
  creator: 50 * GIBIBYTE_BYTES,
  pro: 100 * GIBIBYTE_BYTES,
  studio: 300 * GIBIBYTE_BYTES,
} as const satisfies Record<PlanTier, number>;

export const GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR = 8;

export type BerryonSubscriptionPlan = Readonly<{
  id: PaidPlanTier;
  tier: PaidPlanTier;
  monthlyPriceUsd: number;
  annualMonthlyPriceUsd: number;
  monthlyCredits: number;
  lovartComparison: Readonly<{
    credits: number;
    planKey: "starter" | "basic" | "pro" | "ultimate";
  }> | null;
  featured: boolean;
}>;

export const BERRYON_SUBSCRIPTION_PLANS: readonly BerryonSubscriptionPlan[] = [
  {
    id: "starter",
    tier: "starter",
    monthlyPriceUsd: 19,
    annualMonthlyPriceUsd: 16,
    monthlyCredits: 2000,
    lovartComparison: { credits: 2000, planKey: "starter" },
    featured: false,
  },
  {
    id: "creator",
    tier: "creator",
    monthlyPriceUsd: 45,
    annualMonthlyPriceUsd: 35,
    monthlyCredits: 6000,
    lovartComparison: null,
    featured: false,
  },
  {
    id: "pro",
    tier: "pro",
    monthlyPriceUsd: 69,
    annualMonthlyPriceUsd: 49,
    monthlyCredits: 10000,
    lovartComparison: { credits: 3500, planKey: "basic" },
    featured: true,
  },
  {
    id: "studio",
    tier: "studio",
    monthlyPriceUsd: 159,
    annualMonthlyPriceUsd: 119,
    monthlyCredits: 24000,
    lovartComparison: { credits: 11000, planKey: "pro" },
    featured: false,
  },
] as const;

export const BERRYON_PLAN_ENTITLEMENTS = {
  free: {
    tier: "free",
    monthlyCredits: 0,
    maxActiveGenerationTasks: 2,
    workspaceStorageLimitBytes: BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.free,
    queuePriority: 0,
  },
  starter: {
    tier: "starter",
    monthlyCredits: 2000,
    maxActiveGenerationTasks: 4,
    workspaceStorageLimitBytes: BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.starter,
    queuePriority: 0,
  },
  creator: {
    tier: "creator",
    monthlyCredits: 6000,
    maxActiveGenerationTasks: 6,
    workspaceStorageLimitBytes: BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.creator,
    queuePriority: 0,
  },
  pro: {
    tier: "pro",
    monthlyCredits: 10000,
    maxActiveGenerationTasks: 8,
    workspaceStorageLimitBytes: BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.pro,
    queuePriority: 0,
  },
  studio: {
    tier: "studio",
    monthlyCredits: 24000,
    maxActiveGenerationTasks: 12,
    workspaceStorageLimitBytes: BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.studio,
    queuePriority: 0,
  },
} as const satisfies Record<
  PlanTier,
  {
    tier: PlanTier;
    monthlyCredits: number;
    maxActiveGenerationTasks: number;
    workspaceStorageLimitBytes: number;
    queuePriority: number;
  }
>;

export type BerryonPlanEntitlements = (typeof BERRYON_PLAN_ENTITLEMENTS)[PlanTier];

export function applyEarlyBirdDiscountCents(priceCents: number) {
  return Math.round((priceCents * (100 - BERRYON_EARLY_BIRD_DISCOUNT_PERCENT)) / 100);
}

export function applyEarlyBirdDiscountUsd(priceUsd: number) {
  return applyEarlyBirdDiscountCents(Math.round(priceUsd * 100)) / 100;
}

export function getSubscriptionListMonthlyPriceUsd(
  plan: BerryonSubscriptionPlan,
  billingInterval: SubscriptionBillingInterval,
) {
  return billingInterval === "annual" ? plan.annualMonthlyPriceUsd : plan.monthlyPriceUsd;
}

export function getSubscriptionMonthlyPriceUsd(
  plan: BerryonSubscriptionPlan,
  billingInterval: SubscriptionBillingInterval,
) {
  return applyEarlyBirdDiscountUsd(getSubscriptionListMonthlyPriceUsd(plan, billingInterval));
}

export function getSubscriptionListAnnualPriceUsd(plan: BerryonSubscriptionPlan) {
  return plan.annualMonthlyPriceUsd * 12;
}

export function getSubscriptionAnnualPriceUsd(plan: BerryonSubscriptionPlan) {
  return Math.round(getSubscriptionMonthlyPriceUsd(plan, "annual") * 12 * 100) / 100;
}

export function getSubscriptionEarlyBirdAnnualSavingsUsd(plan: BerryonSubscriptionPlan) {
  return (
    Math.round(
      (getSubscriptionListAnnualPriceUsd(plan) - getSubscriptionAnnualPriceUsd(plan)) * 100,
    ) / 100
  );
}

export function getSubscriptionAnnualBillingSavingsUsd(plan: BerryonSubscriptionPlan) {
  return (
    Math.round(
      (getSubscriptionMonthlyPriceUsd(plan, "monthly") * 12 - getSubscriptionAnnualPriceUsd(plan)) *
        100,
    ) / 100
  );
}

export function getSubscriptionDiscountPercent(plan: BerryonSubscriptionPlan) {
  return Math.round(
    (1 -
      getSubscriptionMonthlyPriceUsd(plan, "annual") /
        getSubscriptionMonthlyPriceUsd(plan, "monthly")) *
      100,
  );
}

export const PAID_REQUIRED_MODEL_IDS = [
  "nano-banana-pro",
  "flux-2-pro",
  "veo-3.1-generate-preview",
  "kling-v3-pro",
  "seedance-2.0",
] as const;

const PAID_REQUIRED_MODEL_ID_SET = new Set<string>(PAID_REQUIRED_MODEL_IDS);

export function isPlanTierAtLeast(tier: PlanTier, requiredTier: PlanTier) {
  return PLAN_TIER_RANK[tier] >= PLAN_TIER_RANK[requiredTier];
}

export function isPlanTier(value: string): value is PlanTier {
  return (PLAN_TIERS as readonly string[]).includes(value);
}

export function isPaidPlanTier(value: string): value is PaidPlanTier {
  return (PAID_PLAN_TIERS as readonly string[]).includes(value);
}

export function isSubscriptionStatus(value: string): value is SubscriptionStatus {
  return (SUBSCRIPTION_STATUSES as readonly string[]).includes(value);
}

export function isActiveSubscriptionStatus(status: SubscriptionStatus) {
  return status === "active" || status === "trialing";
}

export function getEffectivePlanTier(input: {
  tier: PlanTier;
  status: SubscriptionStatus;
}): PlanTier {
  if (input.tier === "free") return "free";
  return isActiveSubscriptionStatus(input.status) ? input.tier : "free";
}

export function getPlanEntitlements(tier: PlanTier): BerryonPlanEntitlements {
  return BERRYON_PLAN_ENTITLEMENTS[tier];
}

export function getRequiredPlanTierForModel(modelId: string): PlanTier {
  return PAID_REQUIRED_MODEL_ID_SET.has(modelId) ? "starter" : "free";
}

export function canUseModelWithPlan(tier: PlanTier, modelId: string) {
  return isPlanTierAtLeast(tier, getRequiredPlanTierForModel(modelId));
}
