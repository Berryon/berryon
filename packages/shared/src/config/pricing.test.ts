import { describe, expect, it } from "vitest";
import {
  BERRYON_SUBSCRIPTION_PLANS,
  applyEarlyBirdDiscountCents,
  getSubscriptionMonthlyPriceUsd,
} from "./plans";
import { CREDIT_PACKAGES } from "./pricing";

describe("credit package pricing", () => {
  it("uses the USD pay-as-you-go packages", () => {
    expect(CREDIT_PACKAGES).toMatchObject([
      {
        id: "starter",
        credits: 1000,
        listPrice: 1200,
        price: 960,
        currency: "usd",
        bonusPercent: 0,
      },
      {
        id: "professional",
        credits: 3200,
        listPrice: 3600,
        price: 2880,
        currency: "usd",
        bonusPercent: 6,
      },
      {
        id: "enterprise",
        credits: 10000,
        listPrice: 9900,
        price: 7920,
        currency: "usd",
        bonusPercent: 18,
      },
    ]);
  });

  it("derives every beta price from the shared early-bird discount", () => {
    for (const pkg of CREDIT_PACKAGES) {
      expect(pkg.price).toBe(applyEarlyBirdDiscountCents(pkg.listPrice));
    }
  });

  it("keeps a monthly Pro subscription cheaper than the same credits in the Power Pack", () => {
    const proPlan = BERRYON_SUBSCRIPTION_PLANS.find((plan) => plan.id === "pro");
    const powerPack = CREDIT_PACKAGES.find((pkg) => pkg.id === "enterprise");

    expect(proPlan).toBeDefined();
    expect(powerPack).toBeDefined();
    expect(proPlan?.monthlyCredits).toBe(powerPack?.credits);
    expect(getSubscriptionMonthlyPriceUsd(proPlan!, "monthly") * 100).toBeLessThan(
      powerPack!.price,
    );
  });

  it("only sells credits in multiples of 100", () => {
    for (const creditPackage of CREDIT_PACKAGES) {
      expect(creditPackage.credits % 100).toBe(0);
    }
  });

  it("keeps every package priced in positive cent amounts", () => {
    for (const pkg of CREDIT_PACKAGES) {
      expect(pkg).toHaveProperty("listPrice");
      const listPrice = "listPrice" in pkg ? pkg.listPrice : 0;
      expect(listPrice).toBeGreaterThan(0);
      expect(pkg.price).toBeGreaterThan(0);
      expect(Number.isInteger(listPrice)).toBe(true);
      expect(Number.isInteger(pkg.price)).toBe(true);
    }
  });
});
