import { describe, expect, it } from "vitest";
import { quoteImageMicroUsd, quoteVideoMicroUsd } from "../lib/quote";
import { usdToMicroUsd } from "./billing";
import {
  BERRYON_MAX_TOPUP_USD,
  BERRYON_MIN_TOPUP_USD,
  BERRYON_TOPUP_FEE_RATE,
  BERRYON_TOPUP_FIXED_FEE_USD,
  calculateTopUpChargeUsd,
  isValidTopUpAmountUsd,
} from "./pricing";
import { SUPPLIER_TRANSPARENCY_CATALOG } from "./supplier-pricing-catalog";

describe("pay-as-you-go top-up pricing", () => {
  it("exposes fee rate, fixed fee, and top-up bounds", () => {
    expect(BERRYON_TOPUP_FEE_RATE).toBe(0.055);
    expect(BERRYON_TOPUP_FIXED_FEE_USD).toBe(0.4);
    expect(BERRYON_MIN_TOPUP_USD).toBe(10);
    expect(BERRYON_MAX_TOPUP_USD).toBe(5000);
  });

  it("adds exactly the amount to the balance and charges fees on top", () => {
    expect(calculateTopUpChargeUsd(10)).toEqual({
      balanceUsd: 10,
      platformFeeUsd: 0.55,
      fixedFeeUsd: 0.4,
      totalChargeUsd: 10.95,
      balanceMicroUsd: 10_000_000,
      totalChargeCents: 1095,
    });

    expect(calculateTopUpChargeUsd(25)).toEqual({
      balanceUsd: 25,
      platformFeeUsd: 1.38,
      fixedFeeUsd: 0.4,
      totalChargeUsd: 26.78,
      balanceMicroUsd: 25_000_000,
      totalChargeCents: 2678,
    });

    expect(calculateTopUpChargeUsd(100)).toEqual({
      balanceUsd: 100,
      platformFeeUsd: 5.5,
      fixedFeeUsd: 0.4,
      totalChargeUsd: 105.9,
      balanceMicroUsd: 100_000_000,
      totalChargeCents: 10590,
    });

    expect(calculateTopUpChargeUsd(10.1).balanceMicroUsd).toBe(10_100_000);
  });

  it("rejects amounts outside the bounds or with fractions of a cent", () => {
    for (const invalidAmount of [
      9.99,
      0,
      -10,
      10.005,
      5000.01,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      -Infinity,
    ]) {
      expect(isValidTopUpAmountUsd(invalidAmount)).toBe(false);
      expect(() => calculateTopUpChargeUsd(invalidAmount)).toThrow();
    }
    for (const validAmount of [10, 10.1, 19.99, 5000]) {
      expect(isValidTopUpAmountUsd(validAmount)).toBe(true);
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
    }
  });

  it("states the clip length of every video row so pages can quote a per-second price", () => {
    for (const row of SUPPLIER_TRANSPARENCY_CATALOG) {
      if (row.category === "video") {
        expect(row.durationSeconds).toBeGreaterThan(0);
        expect(row.spec).toContain(`${row.durationSeconds}s`);
      } else {
        expect(row.durationSeconds).toBeUndefined();
      }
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

  it("charges exactly the supplier list price for every cataloged model spec", () => {
    const expectedQuotes: Record<string, number> = {
      "nano-banana-2-1k": quoteImageMicroUsd({ modelId: "nano-banana-2", imageSize: "1K" })
        .microUsd,
      "nano-banana-2-2k": quoteImageMicroUsd({ modelId: "nano-banana-2", imageSize: "2K" })
        .microUsd,
      "nano-banana-2-4k": quoteImageMicroUsd({ modelId: "nano-banana-2", imageSize: "4K" })
        .microUsd,
      "nano-banana-pro-1k": quoteImageMicroUsd({ modelId: "nano-banana-pro", imageSize: "1K" })
        .microUsd,
      "nano-banana-pro-2k": quoteImageMicroUsd({ modelId: "nano-banana-pro", imageSize: "2K" })
        .microUsd,
      "nano-banana-pro-4k": quoteImageMicroUsd({ modelId: "nano-banana-pro", imageSize: "4K" })
        .microUsd,
      "gpt-image-2.6-flare-low-1k": quoteImageMicroUsd({
        modelId: "gpt-image-2.6-flare",
        quality: "low",
        width: 1024,
        height: 1024,
      }).microUsd,
      "gpt-image-2.6-flare-med-1k": quoteImageMicroUsd({
        modelId: "gpt-image-2.6-flare",
        quality: "medium",
        width: 1024,
        height: 1024,
      }).microUsd,
      "gpt-image-2.6-flare-high-1k": quoteImageMicroUsd({
        modelId: "gpt-image-2.6-flare",
        quality: "high",
        width: 1024,
        height: 1024,
      }).microUsd,
      "seedream-5-pro-1k": quoteImageMicroUsd({ modelId: "seedream-5-pro", imageSize: "1K" })
        .microUsd,
      "seedream-5-pro-2k": quoteImageMicroUsd({ modelId: "seedream-5-pro", imageSize: "2K" })
        .microUsd,
      "seedream-5.5-1k": quoteImageMicroUsd({ modelId: "seedream-5.5", imageSize: "1K" }).microUsd,
      "seedream-5.5-2k": quoteImageMicroUsd({ modelId: "seedream-5.5", imageSize: "2K" }).microUsd,
      "seedream-5-lite-2k": quoteImageMicroUsd({ modelId: "seedream-5-lite", imageSize: "2K" })
        .microUsd,
      "midjourney-4-grid": quoteImageMicroUsd({
        modelId: "midjourney-v8.2",
        imageSize: "1K",
        numberOfImages: 4,
      }).microUsd,
      "seedance-2.0-480p-5s": quoteVideoMicroUsd({
        modelId: "seedance-2.0",
        resolution: "480p",
        duration: 5,
      }).microUsd,
      "seedance-2.0-720p-5s": quoteVideoMicroUsd({
        modelId: "seedance-2.0",
        resolution: "720p",
        duration: 5,
      }).microUsd,
      "seedance-2.5-480p-5s": quoteVideoMicroUsd({
        modelId: "seedance-2.5",
        resolution: "480p",
        duration: 5,
      }).microUsd,
      "seedance-2.5-720p-5s": quoteVideoMicroUsd({
        modelId: "seedance-2.5",
        resolution: "720p",
        duration: 5,
      }).microUsd,
      "seedance-2.5-1080p-5s": quoteVideoMicroUsd({
        modelId: "seedance-2.5",
        resolution: "1080p",
        duration: 5,
      }).microUsd,
      "kling-v3-pro-5s": quoteVideoMicroUsd({ modelId: "kling-v3-pro", duration: 5 }).microUsd,
      "veo-3.1-fast-4s": quoteVideoMicroUsd({
        modelId: "veo-3.1-fast-generate-preview",
        duration: 4,
      }).microUsd,
      "veo-3.1-4s": quoteVideoMicroUsd({ modelId: "veo-3.1-generate-preview", duration: 4 })
        .microUsd,
      "magi-2-1080p-5s": quoteVideoMicroUsd({
        modelId: "magi-2",
        resolution: "1080p",
        duration: 5,
      }).microUsd,
      "minimax-h3-768p-5s": quoteVideoMicroUsd({
        modelId: "minimax-h3",
        resolution: "768p",
        duration: 5,
      }).microUsd,
    };

    for (const row of SUPPLIER_TRANSPARENCY_CATALOG) {
      expect(expectedQuotes[row.id]).toBe(usdToMicroUsd(row.supplierListUsd));
    }
  });
});
