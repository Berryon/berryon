import { quoteVideoCredits, SIGNUP_BONUS_CREDITS } from "@repo/shared";
import { describe, expect, it } from "vitest";

describe("quoteVideoCredits — Seedance", () => {
  it("seedance-v1.5-pro: 5s=36", () => {
    expect(
      quoteVideoCredits({
        modelId: "seedance-v1.5-pro",
        duration: 5,
      }).finalCredits,
    ).toBe(36);
  });

  it("seedance-2.0 prices by duration and resolution", () => {
    expect(
      quoteVideoCredits({
        modelId: "seedance-2.0",
        duration: 5,
        resolution: "480p",
      }).finalCredits,
    ).toBe(90);
    expect(
      quoteVideoCredits({
        modelId: "seedance-2.0",
        duration: 5,
        resolution: "720p",
      }).finalCredits,
    ).toBe(204);
    expect(
      quoteVideoCredits({
        modelId: "seedance-2.0",
        duration: 5,
        resolution: "1080p",
      }).finalCredits,
    ).toBe(456);
  });

  it("seedance-2-5-flash uses the 480p and 720p list prices and stays inside the signup grant at 5s 720p", () => {
    expect(
      quoteVideoCredits({
        modelId: "seedance-2-5-flash",
        duration: 4,
        resolution: "480p",
      }).finalCredits,
    ).toBe(34);
    expect(
      quoteVideoCredits({
        modelId: "seedance-2-5-flash",
        duration: 5,
        resolution: "480p",
      }).finalCredits,
    ).toBe(44);
    expect(
      quoteVideoCredits({
        modelId: "seedance-2-5-flash",
        duration: 4,
        resolution: "720p",
      }).finalCredits,
    ).toBe(76);
    const defaultQuote = quoteVideoCredits({
      modelId: "seedance-2-5-flash",
      duration: 5,
      resolution: "720p",
    }).finalCredits;
    expect(defaultQuote).toBe(96);
    expect(defaultQuote).toBeLessThanOrEqual(SIGNUP_BONUS_CREDITS);
    expect(
      quoteVideoCredits({
        modelId: "seedance-2-5-flash",
        duration: 6,
        resolution: "720p",
      }).finalCredits,
    ).toBeGreaterThan(SIGNUP_BONUS_CREDITS);
  });

  it("seedance-2.0-fast supports lower 480p and 720p pricing", () => {
    expect(
      quoteVideoCredits({
        modelId: "seedance-2.0-fast",
        duration: 5,
        resolution: "480p",
      }).finalCredits,
    ).toBe(72);
    expect(
      quoteVideoCredits({
        modelId: "seedance-2.0-fast",
        duration: 15,
        resolution: "720p",
      }).finalCredits,
    ).toBe(484);
  });
});
