import { describe, expect, expectTypeOf, it } from "vitest";
import type { PaidPlanTier } from "../config/plans";
import { createSubscriptionCheckoutSchema, paidPlanTierSchema } from "./order";

describe("subscription checkout schemas", () => {
  it("accepts every paid plan tier including Creator", () => {
    expectTypeOf(paidPlanTierSchema.parse("creator")).toEqualTypeOf<PaidPlanTier>();
    expect(paidPlanTierSchema.options).toEqual(["starter", "creator", "pro", "studio"]);

    for (const tier of paidPlanTierSchema.options) {
      expect(createSubscriptionCheckoutSchema.parse({ tier, interval: "monthly" }).tier).toBe(tier);
    }
  });

  it("rejects the Free tier for subscription checkout", () => {
    expect(
      createSubscriptionCheckoutSchema.safeParse({ tier: "free", interval: "monthly" }).success,
    ).toBe(false);
  });
});
