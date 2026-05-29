import { describe, expect, it } from "vitest";
import { CREDIT_PACKAGES } from "./pricing";
import { COST_USD_TO_CREDITS_RATE } from "./pricing-profiles";

// Cost side anchor: one supplier USD converts into the shared usage credits rate.
const COST_USD_PER_CREDIT = 1 / COST_USD_TO_CREDITS_RATE;
// USD→GBP buffer rate (gives some headroom against FX swings)
const USD_TO_GBP = 0.79;
const COST_GBP_PER_CREDIT = COST_USD_PER_CREDIT * USD_TO_GBP;
// Floor margin: Power pack must keep ≥ 30% gross margin
const MIN_GROSS_MARGIN = 0.3;

describe("credit package pricing", () => {
  it("uses the launch GBP pay-as-you-go packages", () => {
    expect(CREDIT_PACKAGES).toMatchObject([
      {
        id: "starter",
        credits: 300,
        price: 499,
        currency: "gbp",
        bonusPercent: 0,
      },
      {
        id: "professional",
        credits: 1500,
        price: 1999,
        currency: "gbp",
        bonusPercent: 20,
      },
      {
        id: "enterprise",
        credits: 5000,
        price: 5699,
        currency: "gbp",
        bonusPercent: 32,
      },
    ]);
  });

  it("only sells credits in multiples of 100", () => {
    for (const creditPackage of CREDIT_PACKAGES) {
      expect(creditPackage.credits % 100).toBe(0);
    }
  });

  it("keeps every package above the 30% gross margin floor", () => {
    for (const pkg of CREDIT_PACKAGES) {
      const priceGbp = pkg.price / 100;
      const perCredit = priceGbp / pkg.credits;
      const margin = (perCredit - COST_GBP_PER_CREDIT) / perCredit;
      expect(margin).toBeGreaterThanOrEqual(MIN_GROSS_MARGIN);
    }
  });
});
