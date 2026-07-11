import type { PaidPlanTier, SubscriptionBillingInterval } from "@repo/shared";

const SUBSCRIPTION_PRICE_ENV: Record<PaidPlanTier, Record<SubscriptionBillingInterval, string>> = {
  starter: {
    monthly: "STRIPE_SUBSCRIPTION_PRICE_STARTER_MONTHLY",
    annual: "STRIPE_SUBSCRIPTION_PRICE_STARTER_ANNUAL",
  },
  creator: {
    monthly: "STRIPE_SUBSCRIPTION_PRICE_CREATOR_MONTHLY",
    annual: "STRIPE_SUBSCRIPTION_PRICE_CREATOR_ANNUAL",
  },
  pro: {
    monthly: "STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY",
    annual: "STRIPE_SUBSCRIPTION_PRICE_PRO_ANNUAL",
  },
  studio: {
    monthly: "STRIPE_SUBSCRIPTION_PRICE_STUDIO_MONTHLY",
    annual: "STRIPE_SUBSCRIPTION_PRICE_STUDIO_ANNUAL",
  },
};

export function getStripeSubscriptionPriceId(
  tier: PaidPlanTier,
  interval: SubscriptionBillingInterval,
): string | undefined {
  return process.env[SUBSCRIPTION_PRICE_ENV[tier][interval]];
}

export function getSubscriptionPlanByStripePriceId(priceId: string | null | undefined):
  | {
      tier: PaidPlanTier;
      interval: SubscriptionBillingInterval;
    }
  | undefined {
  if (!priceId) return undefined;

  for (const tier of Object.keys(SUBSCRIPTION_PRICE_ENV) as PaidPlanTier[]) {
    for (const interval of Object.keys(
      SUBSCRIPTION_PRICE_ENV[tier],
    ) as SubscriptionBillingInterval[]) {
      if (process.env[SUBSCRIPTION_PRICE_ENV[tier][interval]] === priceId) {
        return { tier, interval };
      }
    }
  }

  return undefined;
}
