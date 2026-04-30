import { quoteVideoCredits } from "@repo/shared";
import { describe, expect, it } from "vitest";

describe("quoteVideoCredits — Seedance", () => {
  it("seedance-v1.5-pro: 5s=26", () => {
    expect(
      quoteVideoCredits({
        modelId: "seedance-v1.5-pro",
        duration: 5,
      }).finalCredits,
    ).toBe(26);
  });

  it("seedance-2.0 prices by duration and resolution", () => {
    expect(
      quoteVideoCredits({
        modelId: "seedance-2.0",
        duration: 5,
        resolution: "480p",
      }).finalCredits,
    ).toBe(68);
    expect(
      quoteVideoCredits({
        modelId: "seedance-2.0",
        duration: 5,
        resolution: "720p",
      }).finalCredits,
    ).toBe(152);
    expect(
      quoteVideoCredits({
        modelId: "seedance-2.0",
        duration: 5,
        resolution: "1080p",
      }).finalCredits,
    ).toBe(342);
  });

  it("seedance-2.0-fast supports lower 480p and 720p pricing", () => {
    expect(
      quoteVideoCredits({
        modelId: "seedance-2.0-fast",
        duration: 5,
        resolution: "480p",
      }).finalCredits,
    ).toBe(54);
    expect(
      quoteVideoCredits({
        modelId: "seedance-2.0-fast",
        duration: 15,
        resolution: "720p",
      }).finalCredits,
    ).toBe(364);
  });
});
