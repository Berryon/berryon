import {
  BERRYON_SUBSCRIPTION_PLANS,
  type BerryonSubscriptionPlan,
  type PaidPlanTier,
} from "@repo/shared";

export type ProCapacityPlanId = Exclude<PaidPlanTier, "starter">;

function requirePlan(tier: PaidPlanTier) {
  const plan = BERRYON_SUBSCRIPTION_PLANS.find((candidate) => candidate.id === tier);
  if (!plan) throw new Error(`Missing subscription plan: ${tier}`);
  return plan;
}

export const STARTER_SUBSCRIPTION_PLAN = requirePlan("starter");

export const PRO_CAPACITY_PLANS = [
  requirePlan("creator"),
  requirePlan("pro"),
  requirePlan("studio"),
] as const satisfies readonly BerryonSubscriptionPlan[];

export const DEFAULT_PRO_CAPACITY_PLAN_ID: ProCapacityPlanId = "pro";

export function isProCapacityPlanId(tier: PaidPlanTier): tier is ProCapacityPlanId {
  return tier !== "starter";
}

export function getPlanCapacityLabel(plan: BerryonSubscriptionPlan) {
  return `${plan.monthlyCredits / 1000}K`;
}
