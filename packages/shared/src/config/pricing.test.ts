import { describe, expect, it } from "vitest";
import { quoteImageCredits, quoteVideoCredits } from "../lib/quote-credits";
import {
  applyEarlyBirdDiscountCents,
  BERRYON_SUBSCRIPTION_PLANS,
  getSubscriptionMonthlyPriceUsd,
} from "./plans";
import {
  BERRYON_CREDIT_PARITY_USD,
  BERRYON_MIN_TOPUP_USD,
  BERRYON_TOPUP_FEE_RATE,
  BERRYON_TOPUP_FIXED_FEE_USD,
  CREDIT_PACKAGES,
  calculateTopUpChargeUsd,
} from "./pricing";
import { SUPPLIER_TRANSPARENCY_CATALOG } from "./supplier-pricing-catalog";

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

describe("OpenRouter-style pay-as-you-go top-up pricing", () => {
  it("exposes parity, fee rate, fixed fee, and minimum top-up constants", () => {
    expect(BERRYON_TOPUP_FEE_RATE).toBe(0.055);
    expect(BERRYON_TOPUP_FIXED_FEE_USD).toBe(0.4);
    expect(BERRYON_MIN_TOPUP_USD).toBe(10);
    expect(BERRYON_CREDIT_PARITY_USD).toBe(0.01);
  });

  it("calculates non-expiring credit grants and Stripe pass-through fees", () => {
    expect(calculateTopUpChargeUsd(10)).toEqual({
      creditBalanceUsd: 10,
      platformFeeUsd: 0.55,
      fixedFeeUsd: 0.4,
      totalChargeUsd: 10.95,
      creditsGranted: 1000,
      expires: false,
    });

    expect(calculateTopUpChargeUsd(25)).toEqual({
      creditBalanceUsd: 25,
      platformFeeUsd: 1.38,
      fixedFeeUsd: 0.4,
      totalChargeUsd: 26.78,
      creditsGranted: 2500,
      expires: false,
    });

    expect(calculateTopUpChargeUsd(100)).toEqual({
      creditBalanceUsd: 100,
      platformFeeUsd: 5.5,
      fixedFeeUsd: 0.4,
      totalChargeUsd: 105.9,
      creditsGranted: 10000,
      expires: false,
    });
  });

  it("rejects non-finite or below-minimum top-up amounts", () => {
    for (const invalidAmount of [9.99, 0, -10, Number.NaN, Number.POSITIVE_INFINITY, -Infinity]) {
      expect(() => calculateTopUpChargeUsd(invalidAmount)).toThrow();
    }
  });
});

describe("supplier pricing transparency catalog", () => {
  it("keeps unique ids, zero self-host platform fee, and consistent cloud effective USD", () => {
    expect(SUPPLIER_TRANSPARENCY_CATALOG.length).toBeGreaterThan(0);

    const ids = new Set<string>();
    for (const row of SUPPLIER_TRANSPARENCY_CATALOG) {
      expect(ids.has(row.id)).toBe(false);
      ids.add(row.id);
      expect(row.berryonSelfHostPlatformFeeUsd).toBe(0);
      expect(row.berryonCloudEffectiveUsd).toBe(
        Number((row.supplierListUsd * (1 + BERRYON_TOPUP_FEE_RATE)).toFixed(4)),
      );
      expect(row.berryonBilledUsd).toBe(
        Number(
          (row.berryonCredits * BERRYON_CREDIT_PARITY_USD * (1 + BERRYON_TOPUP_FEE_RATE)).toFixed(
            4,
          ),
        ),
      );
    }
  });

  it("explicitly discloses competitor annual advantages on heavy video models", () => {
    for (const modelName of ["Seedance 2.0", "Seedance 2.5", "MAGI-2"]) {
      const rows = SUPPLIER_TRANSPARENCY_CATALOG.filter((row) => row.modelName === modelName);
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row.competitorAdvantageNote).toBeTruthy();
      }
    }
  });

  it("matches live credit quotes across every cataloged model spec", () => {
    const expectedQuotes: Record<string, number> = {
      "nano-banana-2-1k": quoteImageCredits({ modelId: "nano-banana-2", imageSize: "1K" })
        .finalCredits,
      "nano-banana-2-2k": quoteImageCredits({ modelId: "nano-banana-2", imageSize: "2K" })
        .finalCredits,
      "nano-banana-2-4k": quoteImageCredits({ modelId: "nano-banana-2", imageSize: "4K" })
        .finalCredits,
      "nano-banana-pro-1k": quoteImageCredits({ modelId: "nano-banana-pro", imageSize: "1K" })
        .finalCredits,
      "nano-banana-pro-2k": quoteImageCredits({ modelId: "nano-banana-pro", imageSize: "2K" })
        .finalCredits,
      "nano-banana-pro-4k": quoteImageCredits({ modelId: "nano-banana-pro", imageSize: "4K" })
        .finalCredits,
      "gpt-image-2.6-flare-low-1k": quoteImageCredits({
        modelId: "gpt-image-2.6-flare",
        quality: "low",
        width: 1024,
        height: 1024,
      }).finalCredits,
      "gpt-image-2.6-flare-med-1k": quoteImageCredits({
        modelId: "gpt-image-2.6-flare",
        quality: "medium",
        width: 1024,
        height: 1024,
      }).finalCredits,
      "gpt-image-2.6-flare-high-1k": quoteImageCredits({
        modelId: "gpt-image-2.6-flare",
        quality: "high",
        width: 1024,
        height: 1024,
      }).finalCredits,
      "seedream-5-pro-1k": quoteImageCredits({ modelId: "seedream-5-pro", imageSize: "1K" })
        .finalCredits,
      "seedream-5-pro-2k": quoteImageCredits({ modelId: "seedream-5-pro", imageSize: "2K" })
        .finalCredits,
      "seedream-5.5-1k": quoteImageCredits({ modelId: "seedream-5.5", imageSize: "1K" })
        .finalCredits,
      "seedream-5.5-2k": quoteImageCredits({ modelId: "seedream-5.5", imageSize: "2K" })
        .finalCredits,
      "seedream-5-lite-2k": quoteImageCredits({ modelId: "seedream-5-lite", imageSize: "2K" })
        .finalCredits,
      "midjourney-4-grid": quoteImageCredits({
        modelId: "midjourney-v8.2",
        imageSize: "1K",
        numberOfImages: 4,
      }).finalCredits,
      "seedance-2.0-480p-5s": quoteVideoCredits({
        modelId: "seedance-2.0",
        resolution: "480p",
        duration: 5,
      }).finalCredits,
      "seedance-2.0-720p-5s": quoteVideoCredits({
        modelId: "seedance-2.0",
        resolution: "720p",
        duration: 5,
      }).finalCredits,
      "seedance-2.5-480p-5s": quoteVideoCredits({
        modelId: "seedance-2.5",
        resolution: "480p",
        duration: 5,
      }).finalCredits,
      "seedance-2.5-720p-5s": quoteVideoCredits({
        modelId: "seedance-2.5",
        resolution: "720p",
        duration: 5,
      }).finalCredits,
      "seedance-2.5-1080p-5s": quoteVideoCredits({
        modelId: "seedance-2.5",
        resolution: "1080p",
        duration: 5,
      }).finalCredits,
      "kling-v3-pro-5s": quoteVideoCredits({ modelId: "kling-v3-pro", duration: 5 }).finalCredits,
      "veo-3.1-fast-4s": quoteVideoCredits({
        modelId: "veo-3.1-fast-generate-preview",
        duration: 4,
      }).finalCredits,
      "veo-3.1-4s": quoteVideoCredits({ modelId: "veo-3.1-generate-preview", duration: 4 })
        .finalCredits,
      "magi-2-1080p-5s": quoteVideoCredits({
        modelId: "magi-2",
        resolution: "1080p",
        duration: 5,
      }).finalCredits,
      "minimax-h3-768p-5s": quoteVideoCredits({
        modelId: "minimax-h3",
        resolution: "768p",
        duration: 5,
      }).finalCredits,
    };

    for (const row of SUPPLIER_TRANSPARENCY_CATALOG) {
      expect(row.berryonCredits).toBe(expectedQuotes[row.id]);
    }
  });
});
