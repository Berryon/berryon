import { quoteVideoMicroUsd, SIGNUP_BONUS_MICRO_USD } from "@repo/shared";
import { describe, expect, it } from "vitest";

describe("quoteVideoMicroUsd — Seedance", () => {
  it("seedance-v1.5-pro is charged per second at the list rate", () => {
    expect(
      quoteVideoMicroUsd({
        modelId: "seedance-v1.5-pro",
        duration: 5,
      }).supplierMicroUsd,
    ).toBe(260_000);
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
    ).toBe(1_597_500);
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
    // The signup grant covers what the balance is actually charged, margin included.
    expect(defaultQuote.microUsd).toBeLessThanOrEqual(SIGNUP_BONUS_MICRO_USD);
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
    expect(fast480).toBe(275_000);
    expect(fast720).toBe(600_000);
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
    ).toBe(1_800_000);
  });
});
