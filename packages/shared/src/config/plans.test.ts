import { describe, expect, it } from "vitest";
import {
  BERRYON_EARLY_BIRD_DISCOUNT_PERCENT,
  BERRYON_PLAN_ENTITLEMENTS,
  BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT,
  BERRYON_SUBSCRIPTION_PLANS,
  BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES,
  GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR,
  PLAN_TIERS,
  applyEarlyBirdDiscountCents,
  applyEarlyBirdDiscountUsd,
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
  isPaidPlanTier,
  isPlanTierAtLeast,
} from "./plans";

describe("plan config", () => {
  it("keeps the public subscription catalog aligned to the planned USD tiers", () => {
    expect(PLAN_TIERS).toEqual(["free", "starter", "creator", "pro", "studio"]);
    expect(BERRYON_SUBSCRIPTION_PLANS.map((plan) => plan.id)).toEqual([
      "starter",
      "creator",
      "pro",
      "studio",
    ]);
    expect(BERRYON_SUBSCRIPTION_PLANS.map((plan) => plan.monthlyPriceUsd)).toEqual([
      19, 45, 69, 159,
    ]);
    expect(BERRYON_SUBSCRIPTION_PLANS.map((plan) => plan.annualMonthlyPriceUsd)).toEqual([
      16, 35, 49, 119,
    ]);
    expect(BERRYON_SUBSCRIPTION_PLANS.map((plan) => plan.monthlyCredits)).toEqual([
      2000, 6000, 10000, 24000,
    ]);
    expect(BERRYON_EARLY_BIRD_DISCOUNT_PERCENT).toBe(20);
    expect(BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT).toBe(20);
    expect(applyEarlyBirdDiscountUsd(45)).toBe(36);
    expect(applyEarlyBirdDiscountCents(9900)).toBe(7920);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionListMonthlyPriceUsd(plan, "monthly")),
    ).toEqual([19, 45, 69, 159]);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionListMonthlyPriceUsd(plan, "annual")),
    ).toEqual([16, 35, 49, 119]);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionListAnnualPriceUsd(plan)),
    ).toEqual([192, 420, 588, 1428]);
    expect(BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionAnnualPriceUsd(plan))).toEqual([
      153.6, 336, 470.4, 1142.4,
    ]);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionEarlyBirdAnnualSavingsUsd(plan)),
    ).toEqual([38.4, 84, 117.6, 285.6]);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionMonthlyPriceUsd(plan, "monthly")),
    ).toEqual([15.2, 36, 55.2, 127.2]);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionMonthlyPriceUsd(plan, "annual")),
    ).toEqual([12.8, 28, 39.2, 95.2]);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map(
        (plan) => plan.monthlyPriceUsd * 12 - getSubscriptionListAnnualPriceUsd(plan),
      ),
    ).toEqual([36, 120, 240, 480]);
    expect(
      BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionAnnualBillingSavingsUsd(plan)),
    ).toEqual([28.8, 96, 192, 384]);
    expect(BERRYON_SUBSCRIPTION_PLANS.map((plan) => getSubscriptionDiscountPercent(plan))).toEqual([
      16, 22, 29, 25,
    ]);
    expect(BERRYON_SUBSCRIPTION_PLANS.map((plan) => plan.lovartComparison)).toEqual([
      { credits: 2000, planKey: "starter" },
      null,
      { credits: 3500, planKey: "basic" },
      { credits: 11000, planKey: "pro" },
    ]);
    expect(GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR).toBe(8);
  });

  it("uses a premium-model blacklist instead of locking unknown models by default", () => {
    for (const modelId of [
      "nano-banana-pro",
      "flux-2-pro",
      "kling-v3-pro",
      "seedance-2.0",
      "veo-3.1-generate-preview",
    ]) {
      expect(getRequiredPlanTierForModel(modelId)).toBe("starter");
    }

    for (const modelId of [
      "gpt-image-2",
      "gpt-image-1.5",
      "seedream-4.5",
      "seedream-5-lite",
      "seedance-2.0-fast",
      "seedance-v1.5-pro",
      "veo-3.1-fast-generate-preview",
      "happy-horse",
      "new-provider-model",
    ]) {
      expect(getRequiredPlanTierForModel(modelId)).toBe("free");
    }

    expect(getRequiredPlanTierForModel("nano-banana-2")).toBe("free");
    expect(canUseModelWithPlan("free", "nano-banana-pro")).toBe(false);
    expect(canUseModelWithPlan("free", "gpt-image-2")).toBe(true);
    expect(canUseModelWithPlan("free", "veo-3.1-fast-generate-preview")).toBe(true);
    expect(canUseModelWithPlan("starter", "nano-banana-pro")).toBe(true);
    expect(isPlanTierAtLeast("studio", "pro")).toBe(true);
    expect(isPlanTierAtLeast("pro", "starter")).toBe(true);
    expect(isPlanTierAtLeast("pro", "creator")).toBe(true);
    expect(isPlanTierAtLeast("creator", "starter")).toBe(true);
    expect(isPlanTierAtLeast("creator", "pro")).toBe(false);
    expect(isPlanTierAtLeast("starter", "pro")).toBe(false);
    expect(isPlanTierAtLeast("free", "starter")).toBe(false);
    expect(isPaidPlanTier("creator")).toBe(true);
    expect(isPaidPlanTier("free")).toBe(false);
    expect(isPaidPlanTier("unknown")).toBe(false);
  });

  it("keeps plan entitlements aligned to the simple tier limits", () => {
    expect(
      PLAN_TIERS.map(
        (tier) =>
          BERRYON_PLAN_ENTITLEMENTS[tier as keyof typeof BERRYON_PLAN_ENTITLEMENTS]
            .maxActiveGenerationTasks,
      ),
    ).toEqual([2, 4, 6, 8, 12]);
    expect(
      PLAN_TIERS.map(
        (tier) =>
          getPlanEntitlements(tier as keyof typeof BERRYON_PLAN_ENTITLEMENTS).monthlyCredits,
      ),
    ).toEqual([0, 2000, 6000, 10000, 24000]);
    expect(
      PLAN_TIERS.map(
        (tier) =>
          getPlanEntitlements(tier as keyof typeof BERRYON_PLAN_ENTITLEMENTS)
            .workspaceStorageLimitBytes,
      ),
    ).toEqual([
      BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.free,
      BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.starter,
      BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.creator,
      BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.pro,
      BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.studio,
    ]);
    expect(
      PLAN_TIERS.map(
        (tier) =>
          getPlanEntitlements(tier as keyof typeof BERRYON_PLAN_ENTITLEMENTS)
            .workspaceStorageLimitBytes /
          1024 /
          1024 /
          1024,
      ),
    ).toEqual([2, 20, 50, 100, 300]);
    expect(getEffectivePlanTier({ tier: "creator", status: "active" })).toBe("creator");
    expect(getEffectivePlanTier({ tier: "pro", status: "active" })).toBe("pro");
    expect(getEffectivePlanTier({ tier: "pro", status: "past_due" })).toBe("free");
    expect(getEffectivePlanTier({ tier: "free", status: "active" })).toBe("free");
  });
});
