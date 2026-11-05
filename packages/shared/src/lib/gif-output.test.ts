import { describe, expect, it } from "vitest";
import {
  GIF_MAX_FRAME_COUNT,
  GIF_TOTAL_PIXELS_MAX,
  GIF_TOTAL_PIXELS_MIN,
  gifCreditsMultiplier,
  isValidGifFrameDuration,
  validateGifAnimationBudget,
  validateGifFrameDimensions,
} from "./gif-output";

describe("animated GIF contract", () => {
  it("accepts only 10ms-stepped frame durations in the fal range", () => {
    for (const value of [20, 100, 1000, 2000]) expect(isValidGifFrameDuration(value)).toBe(true);
    for (const value of [19, 25, 2001, 100.5]) expect(isValidGifFrameDuration(value)).toBe(false);
  });

  it("enforces per-frame GIF dimensions (multiples of 16, max edge, ratio)", () => {
    expect(validateGifFrameDimensions(640, 640)).toBeNull();
    expect(validateGifFrameDimensions(720, 720)).toBeNull();
    expect(validateGifFrameDimensions(630, 640)).toContain("multiples of 16");
    expect(validateGifFrameDimensions(3856, 640)).toContain("3840px");
    expect(validateGifFrameDimensions(3072, 960)).toContain("3:1");
  });

  it("enforces the total animation pixel budget", () => {
    expect(validateGifAnimationBudget({ frameCount: 16, height: 640, width: 640 })).toBeNull();
    // 16 x 720 x 720 is exactly the provider ceiling.
    expect(validateGifAnimationBudget({ frameCount: 16, height: 720, width: 720 })).toBeNull();
    expect(validateGifAnimationBudget({ frameCount: 16, height: 1024, width: 1024 })).toContain(
      GIF_TOTAL_PIXELS_MAX.toLocaleString("en-US"),
    );
    expect(validateGifAnimationBudget({ frameCount: 2, height: 512, width: 512 })).toContain(
      GIF_TOTAL_PIXELS_MIN.toLocaleString("en-US"),
    );
  });

  it("charges one credit block per nine frames", () => {
    expect(gifCreditsMultiplier(2)).toBe(1);
    expect(gifCreditsMultiplier(9)).toBe(1);
    expect(gifCreditsMultiplier(10)).toBe(2);
    expect(gifCreditsMultiplier(16)).toBe(2);
    expect(gifCreditsMultiplier(GIF_MAX_FRAME_COUNT)).toBe(8);
    expect(gifCreditsMultiplier(undefined)).toBe(1);
    for (const value of [0, 1, 65]) expect(() => gifCreditsMultiplier(value)).toThrow();
  });
});
