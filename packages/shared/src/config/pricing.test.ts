import { describe, expect, it } from "vitest";
import { CREDIT_PACKAGES } from "./pricing";

describe("credit package pricing", () => {
  it("uses the USD pay-as-you-go packages", () => {
    expect(CREDIT_PACKAGES).toMatchObject([
      {
        id: "starter",
        credits: 1000,
        price: 900,
        currency: "usd",
        bonusPercent: 0,
      },
      {
        id: "professional",
        credits: 3200,
        price: 2900,
        currency: "usd",
        bonusPercent: 0,
      },
      {
        id: "enterprise",
        credits: 10400,
        price: 7900,
        currency: "usd",
        bonusPercent: 16,
      },
    ]);
  });

  it("only sells credits in multiples of 100", () => {
    for (const creditPackage of CREDIT_PACKAGES) {
      expect(creditPackage.credits % 100).toBe(0);
    }
  });

  it("keeps every package priced in positive cent amounts", () => {
    for (const pkg of CREDIT_PACKAGES) {
      expect(pkg.price).toBeGreaterThan(0);
      expect(pkg.price % 100).toBe(0);
    }
  });
});
