import { describe, expect, it } from "vitest";
import { quoteFixedOperationMicroUsd, quoteImageMicroUsd, quoteVideoMicroUsd } from "../lib/quote";
import { usdToMicroUsd } from "./billing";
import {
  applyUsageMarkupMicroUsd,
  applyUsageMarkupUsd,
  BERRYON_MAX_TOPUP_USD,
  BERRYON_MIN_TOPUP_USD,
  BERRYON_USAGE_MARKUP_RATE,
  calculateTopUpChargeUsd,
  isValidTopUpAmountUsd,
  supplierMicroUsdFromCharge,
} from "./pricing";
import { SUPPLIER_TRANSPARENCY_CATALOG } from "./supplier-pricing-catalog";

describe("pay-as-you-go top-up pricing", () => {
  it("exposes the usage margin and top-up bounds", () => {
    expect(BERRYON_USAGE_MARKUP_RATE).toBe(0.2);
    expect(BERRYON_MIN_TOPUP_USD).toBe(5);
    expect(BERRYON_MAX_TOPUP_USD).toBe(5000);
  });

  it("charges exactly the top-up amount and adds exactly that amount to the balance", () => {
    expect(calculateTopUpChargeUsd(5)).toEqual({
      balanceUsd: 5,
      totalChargeUsd: 5,
      balanceMicroUsd: 5_000_000,
      totalChargeCents: 500,
    });
    expect(calculateTopUpChargeUsd(10)).toEqual({
      balanceUsd: 10,
      totalChargeUsd: 10,
      balanceMicroUsd: 10_000_000,
      totalChargeCents: 1000,
    });
    expect(calculateTopUpChargeUsd(100).totalChargeCents).toBe(10_000);
    expect(calculateTopUpChargeUsd(10.1).balanceMicroUsd).toBe(10_100_000);
  });

  it("adds the usage margin to a supplier cost and rounds to whole micro-USD", () => {
    expect(applyUsageMarkupMicroUsd(15_000)).toBe(18_000);
    expect(applyUsageMarkupMicroUsd(1)).toBe(1);
    expect(applyUsageMarkupMicroUsd(0)).toBe(0);
    expect(applyUsageMarkupMicroUsd(-5)).toBe(0);
  });

  it("recovers the exact supplier cost from any marked-up charge", () => {
    for (let supplier = 0; supplier <= 50_000; supplier += 7) {
      expect(supplierMicroUsdFromCharge(applyUsageMarkupMicroUsd(supplier))).toBe(supplier);
    }
  });

  it("rejects amounts outside the bounds or with fractions of a cent", () => {
    for (const invalidAmount of [
      4.99,
      0,
      -10,
      5.005,
      5000.01,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      -Infinity,
    ]) {
      expect(isValidTopUpAmountUsd(invalidAmount)).toBe(false);
      expect(() => calculateTopUpChargeUsd(invalidAmount)).toThrow();
    }
    for (const validAmount of [5, 5.5, 10, 10.1, 19.99, 5000]) {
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
        Number(applyUsageMarkupUsd(row.supplierListUsd).toFixed(4)),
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
      "muse-image-2-1k": quoteImageMicroUsd({ modelId: "muse-image-2", imageSize: "1K" }).microUsd,
      "muse-image-2-2k": quoteImageMicroUsd({ modelId: "muse-image-2", imageSize: "2K" }).microUsd,
      "flux-3.1-image-1k": quoteImageMicroUsd({ modelId: "flux-3.1-image", imageSize: "1K" })
        .microUsd,
      "flux-3.1-image-2k": quoteImageMicroUsd({ modelId: "flux-3.1-image", imageSize: "2K" })
        .microUsd,
      "flux-3.1-image-4k": quoteImageMicroUsd({ modelId: "flux-3.1-image", imageSize: "4K" })
        .microUsd,
      "flux-3.1-image-fast-1k": quoteImageMicroUsd({
        modelId: "flux-3.1-image-fast",
        imageSize: "1K",
      }).microUsd,
      "flux-3.1-image-fast-2k": quoteImageMicroUsd({
        modelId: "flux-3.1-image-fast",
        imageSize: "2K",
      }).microUsd,
      "flux-3.1-image-fast-4k": quoteImageMicroUsd({
        modelId: "flux-3.1-image-fast",
        imageSize: "4K",
      }).microUsd,
      "image-angle": quoteFixedOperationMicroUsd("image-angle").microUsd,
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
      "seedance-2.6-720p-5s": quoteVideoMicroUsd({
        modelId: "seedance-2.6",
        resolution: "720p",
        duration: 5,
      }).microUsd,
      "seedance-2.6-1080p-5s": quoteVideoMicroUsd({
        modelId: "seedance-2.6",
        resolution: "1080p",
        duration: 5,
      }).microUsd,
      "seedance-2.6-4k-5s": quoteVideoMicroUsd({
        modelId: "seedance-2.6",
        resolution: "4k",
        duration: 5,
      }).microUsd,
      "pixverse-v7-480p-5s": quoteVideoMicroUsd({
        modelId: "pixverse-v7",
        resolution: "480p",
        duration: 5,
      }).microUsd,
      "pixverse-v7-720p-5s": quoteVideoMicroUsd({
        modelId: "pixverse-v7",
        resolution: "720p",
        duration: 5,
      }).microUsd,
      "pixverse-v7-1080p-5s": quoteVideoMicroUsd({
        modelId: "pixverse-v7",
        resolution: "1080p",
        duration: 5,
      }).microUsd,
      "pixverse-v7-2k-5s": quoteVideoMicroUsd({
        modelId: "pixverse-v7",
        resolution: "2k",
        duration: 5,
      }).microUsd,
      "seedance-2.6-flash-480p-5s": quoteVideoMicroUsd({
        modelId: "seedance-2.6-flash",
        resolution: "480p",
        duration: 5,
      }).microUsd,
      "seedance-2.6-flash-720p-5s": quoteVideoMicroUsd({
        modelId: "seedance-2.6-flash",
        resolution: "720p",
        duration: 5,
      }).microUsd,
      "seedance-2.6-flash-1080p-5s": quoteVideoMicroUsd({
        modelId: "seedance-2.6-flash",
        resolution: "1080p",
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
      "muse-video-2-720p-5s": quoteVideoMicroUsd({
        modelId: "muse-video-2",
        resolution: "720p",
        duration: 5,
      }).microUsd,
      "minimax-h3-768p-5s": quoteVideoMicroUsd({
        modelId: "minimax-h3",
        resolution: "768p",
        duration: 5,
      }).microUsd,
      "nano-banana-3-1k": quoteImageMicroUsd({ modelId: "nano-banana-3", imageSize: "1K" })
        .microUsd,
      "nano-banana-3-2k": quoteImageMicroUsd({ modelId: "nano-banana-3", imageSize: "2K" })
        .microUsd,
      "nano-banana-3-4k": quoteImageMicroUsd({ modelId: "nano-banana-3", imageSize: "4K" })
        .microUsd,
      "nano-banana-3-8k": quoteImageMicroUsd({ modelId: "nano-banana-3", imageSize: "8K" })
        .microUsd,
      "happywan-720p-5s": quoteVideoMicroUsd({
        modelId: "happywan",
        resolution: "720p",
        duration: 5,
      }).microUsd,
      "happywan-1080p-5s": quoteVideoMicroUsd({
        modelId: "happywan",
        resolution: "1080p",
        duration: 5,
      }).microUsd,
      "happywan-prime-720p-5s": quoteVideoMicroUsd({
        modelId: "happywan-prime",
        resolution: "720p",
        duration: 5,
      }).microUsd,
      "happywan-prime-1080p-5s": quoteVideoMicroUsd({
        modelId: "happywan-prime",
        resolution: "1080p",
        duration: 5,
      }).microUsd,
    };

    for (const row of SUPPLIER_TRANSPARENCY_CATALOG) {
      expect(expectedQuotes[row.id]).toBe(
        applyUsageMarkupMicroUsd(usdToMicroUsd(row.supplierListUsd)),
      );
    }
  });
});
