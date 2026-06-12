import { describe, expect, it } from "vitest";
import {
  BERRYON_PLAN_ENTITLEMENTS,
  BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT,
  BERRYON_SUBSCRIPTION_PLANS,
  BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES,
  GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR,
  canUseModelWithPlan,
  getEffectivePlanTier,
  getPlanEntitlements,
  getRequiredPlanTierForModel,
  getSubscriptionAnnualBillingSavingsUsd,
  getSubscriptionAnnualPriceUsd,
  getSubscriptionDiscountPercent,
  getSubscriptionEarlyBirdAnnualSavingsUsd,
  getSubscriptionListAnnualPriceUsd,
  getSubscriptionListMonthlyPriceUsd,
  getSubscriptionMonthlyPriceUsd,
  isPlanTierAtLeast,
} from "./plans";

describe("plan config", () => {
  it("keeps the public subscription catalog aligned to the planned USD tiers", () => {
    expect(BERRYON_SUBSCRIPTION_PLANS.map((plan) => plan.id)).toEqual(["starter", "pro", "studio"]);
    expect(BERRYON_SUBSCRIPTION_PLANS.map((plan) => plan.monthlyPriceUsd)).toEqual([19, 69, 159]);
    expect(BERRYON_SUBSCRIPTION_PLANS.map((plan) => plan.annualMonthlyPriceUsd)).toEqual([
      16, 49, 119,
    ]);
    expect(BERRYON_SUBSCRIPTION_PLANS.map((plan) => plan.monthlyCredits)).toEqual([
      2000, 10000, 24000,
    ]);
    expect(BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT).toBe(20);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionListMonthlyPriceUsd(plan, "monthly")),
    ).toEqual([19, 69, 159]);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionListMonthlyPriceUsd(plan, "annual")),
    ).toEqual([16, 49, 119]);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionListAnnualPriceUsd(plan)),
    ).toEqual([192, 588, 1428]);
    expect(BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionAnnualPriceUsd(plan))).toEqual([
      153.6, 470.4, 1142.4,
    ]);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionEarlyBirdAnnualSavingsUsd(plan)),
    ).toEqual([38.4, 117.6, 285.6]);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionMonthlyPriceUsd(plan, "monthly")),
    ).toEqual([15.2, 55.2, 127.2]);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionMonthlyPriceUsd(plan, "annual")),
    ).toEqual([12.8, 39.2, 95.2]);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map(
        (plan) => plan.monthlyPriceUsd * 12 - getSubscriptionListAnnualPriceUsd(plan),
      ),
    ).toEqual([36, 240, 480]);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionAnnualBillingSavingsUsd(plan)),
    ).toEqual([28.8, 192, 384]);
    expect(BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionDiscountPercent(plan))).toEqual([
      16, 29, 25,
    ]);
    expect(BERRYON_SUBSCRIPTION_PLANS.map((plan) => plan.lovartComparisonPlanKey)).toEqual([
      "starter",
      "basic",
      "pro",
    ]);
    expect(GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR).toBe(8);
  });

  it("allows free plan to use all generation models while subscriptions are paused", () => {
    for (const modelId of [
      "gpt-image-2",
      "nano-banana-pro",
      "flux-2-pro",
      "veo-3.1-fast-generate-preview",
      "kling-v3-pro",
      "seedance-2.0",
      "happy-horse",
      "new-provider-model",
    ]) {
      expect(getRequiredPlanTierForModel(modelId)).toBe("free");
    }

    expect(getRequiredPlanTierForModel("nano-banana-2")).toBe("free");
    expect(canUseModelWithPlan("free", "nano-banana-pro")).toBe(true);
    expect(canUseModelWithPlan("starter", "nano-banana-pro")).toBe(true);
    expect(isPlanTierAtLeast("studio", "pro")).toBe(true);
    expect(isPlanTierAtLeast("pro", "starter")).toBe(true);
    expect(isPlanTierAtLeast("starter", "pro")).toBe(false);
    expect(isPlanTierAtLeast("free", "starter")).toBe(false);
  });

  it("keeps plan entitlements aligned to the simple tier limits", () => {
    expect(
      ["free", "starter", "pro", "studio"].map(
        (tier) =>
          BERRYON_PLAN_ENTITLEMENTS[tier as keyof typeof BERRYON_PLAN_ENTITLEMENTS]
            .maxActiveGenerationTasks,
      ),
    ).toEqual([1, 4, 8, 12]);
    expect(
      ["free", "starter", "pro", "studio"].map(
        (tier) =>
          getPlanEntitlements(tier as keyof typeof BERRYON_PLAN_ENTITLEMENTS).monthlyCredits,
      ),
    ).toEqual([0, 2000, 10000, 24000]);
    expect(
      ["free", "starter", "pro", "studio"].map(
        (tier) =>
          getPlanEntitlements(tier as keyof typeof BERRYON_PLAN_ENTITLEMENTS)
            .workspaceStorageLimitBytes,
      ),
    ).toEqual([
      BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.free,
      BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.starter,
      BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.pro,
      BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.studio,
    ]);
    expect(
      ["free", "starter", "pro", "studio"].map(
        (tier) =>
          getPlanEntitlements(tier as keyof typeof BERRYON_PLAN_ENTITLEMENTS)
            .workspaceStorageLimitBytes /
          1024 /
          1024 /
          1024,
      ),
    ).toEqual([2, 20, 100, 300]);
    expect(getEffectivePlanTier({ tier: "pro", status: "active" })).toBe("pro");
    expect(getEffectivePlanTier({ tier: "pro", status: "past_due" })).toBe("free");
    expect(getEffectivePlanTier({ tier: "free", status: "active" })).toBe("free");
  });
});
