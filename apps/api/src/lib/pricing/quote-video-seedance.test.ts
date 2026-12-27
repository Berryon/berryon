import {
  applyUsageMarkupMicroUsd,
  quoteVideoMicroUsd,
  SEEDANCE_2_5_MODEL_IDS,
  SEEDANCE_2_5_MODELS,
  SIGNUP_BONUS_MICRO_USD,
} from "@repo/shared";
import { describe, expect, it } from "vitest";

describe("quoteVideoMicroUsd — Seedance", () => {
  it("seedance-v1.5-pro is charged per second at the list rate", () => {
    expect(
      quoteVideoMicroUsd({
        modelId: "seedance-v1.5-pro",
        duration: 5,
      }).supplierMicroUsd,
    ).toBe(275_000);
  });

  it("seedance-2.0 prices by duration and resolution", () => {
    expect(
      quoteVideoMicroUsd({
        modelId: "seedance-2.0",
        duration: 5,
        resolution: "480p",
      }).supplierMicroUsd,
    ).toBe(330_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "seedance-2.0",
        duration: 5,
        resolution: "720p",
      }).supplierMicroUsd,
    ).toBe(710_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "seedance-2.0",
        duration: 5,
        resolution: "1080p",
      }).supplierMicroUsd,
    ).toBe(1_772_000);
  });

  it("seedance-2-5-flash uses the 480p and 720p list prices and stays inside the signup grant at 5s 720p", () => {
    expect(
      quoteVideoMicroUsd({
        modelId: "seedance-2-5-flash",
        duration: 4,
        resolution: "480p",
      }).supplierMicroUsd,
    ).toBe(252_480);
    expect(
      quoteVideoMicroUsd({
        modelId: "seedance-2-5-flash",
        duration: 5,
        resolution: "480p",
      }).supplierMicroUsd,
    ).toBe(315_600);
    expect(
      quoteVideoMicroUsd({
        modelId: "seedance-2-5-flash",
        duration: 4,
        resolution: "720p",
      }).supplierMicroUsd,
    ).toBe(567_680);
    const defaultQuote = quoteVideoMicroUsd({
      modelId: "seedance-2-5-flash",
      duration: 5,
      resolution: "720p",
    });
    expect(defaultQuote.supplierMicroUsd).toBe(709_600);
    // 5s 720p Seedance 2.5 Flash exceeds the $0.30 signup grant so free accounts cannot farm video clips.
    expect(defaultQuote.microUsd).toBe(851_520);
    expect(defaultQuote.microUsd).toBeGreaterThan(SIGNUP_BONUS_MICRO_USD);
    expect(
      quoteVideoMicroUsd({
        modelId: "seedance-2-5-flash",
        duration: 8,
        resolution: "720p",
      }).microUsd,
    ).toBeGreaterThan(SIGNUP_BONUS_MICRO_USD);
  });

  it("seedance-2.0-fast supports lower 480p and 720p pricing and stays cheaper than seedance-2.0", () => {
    const fast480 = quoteVideoMicroUsd({
      modelId: "seedance-2.0-fast",
      duration: 5,
      resolution: "480p",
    }).supplierMicroUsd;
    const fast720 = quoteVideoMicroUsd({
      modelId: "seedance-2.0-fast",
      duration: 5,
      resolution: "720p",
    }).supplierMicroUsd;
    expect(fast480).toBe(281_000);
    expect(fast720).toBe(605_000);
    expect(fast720).toBeLessThan(
      quoteVideoMicroUsd({
        modelId: "seedance-2.0",
        duration: 5,
        resolution: "720p",
      }).supplierMicroUsd,
    );
    expect(
      quoteVideoMicroUsd({
        modelId: "seedance-2.0-fast",
        duration: 15,
        resolution: "720p",
      }).supplierMicroUsd,
    ).toBe(1_815_000);
  });

  it.each(SEEDANCE_2_5_MODEL_IDS)(
    "quotes every duration and resolution for %s with exact list rates",
    (modelId) => {
      const spec = SEEDANCE_2_5_MODELS[modelId];
      const rates: Record<string, number> =
        modelId === "seedance-2.5"
          ? { "480p": 120_100, "720p": 270_000, "1080p": 668_250 }
          : { "480p": 63_120, "720p": 141_920 };
      for (const resolution of spec.capabilities.supportedResolutions) {
        for (const duration of spec.capabilities.supportedDurations) {
          const supplier = rates[resolution] * duration;
          const quote = quoteVideoMicroUsd({ modelId, resolution, duration });
          expect(quote.profileId).toBe(spec.pricing.profileId);
          expect(quote.supplierMicroUsd).toBe(supplier);
          expect(quote.microUsd).toBe(applyUsageMarkupMicroUsd(supplier));
        }
      }
      for (const duration of [4, 5, 30]) {
        expect(quoteVideoMicroUsd({ modelId, duration })).toEqual(
          quoteVideoMicroUsd({ modelId, duration, resolution: "720p" }),
        );
      }
    },
  );

  it("keeps Seedance 2.5 resolution aliases on the published list rates", () => {
    expect(
      quoteVideoMicroUsd({ modelId: "seedance-2.5", resolution: "768p", duration: 5 })
        .supplierMicroUsd,
    ).toBe(1_350_000);
    expect(
      quoteVideoMicroUsd({ modelId: "seedance-2.5", resolution: "2k", duration: 5 })
        .supplierMicroUsd,
    ).toBe(3_341_250);
  });
});
