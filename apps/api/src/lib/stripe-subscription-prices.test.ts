import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getStripeSubscriptionPriceId,
  getSubscriptionPlanByStripePriceId,
} from "./stripe-subscription-prices";

describe("Stripe subscription price mapping", () => {
  beforeEach(() => {
    vi.stubEnv("STRIPE_SUBSCRIPTION_PRICE_CREATOR_MONTHLY", "price_creator_monthly");
    vi.stubEnv("STRIPE_SUBSCRIPTION_PRICE_CREATOR_ANNUAL", "price_creator_annual");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("maps Creator billing intervals to Stripe Price IDs", () => {
    expect(getStripeSubscriptionPriceId("creator", "monthly")).toBe("price_creator_monthly");
    expect(getStripeSubscriptionPriceId("creator", "annual")).toBe("price_creator_annual");
  });

  it("resolves Creator Stripe Price IDs back to plan metadata", () => {
    expect(getSubscriptionPlanByStripePriceId("price_creator_monthly")).toEqual({
      tier: "creator",
      interval: "monthly",
    });
    expect(getSubscriptionPlanByStripePriceId("price_creator_annual")).toEqual({
      tier: "creator",
      interval: "annual",
    });
  });
});
