import { describe, expect, it } from "vitest";
import { getAgentImageSizes, resolveAgentImageRequestDefaults } from "./generation-defaults";

describe("agent image request defaults", () => {
  it("uses the provider output count for fixed-output Midjourney models", () => {
    expect(resolveAgentImageRequestDefaults("midjourney-v8.2", "4:5", 1)).toMatchObject({
      aspectRatio: "4:5",
      numberOfImages: 4,
    });
  });

  it("keeps the requested aspect ratio and the established default dimensions", () => {
    expect(resolveAgentImageRequestDefaults("gpt-image-2.5-flare", "4:5")).toMatchObject({
      aspectRatio: "4:5",
      width: 1024,
      height: 1280,
    });
  });

  it.each([
    ["2K", 2_100_001, 2048 ** 2],
    ["4K", 5_300_001, 8_294_400],
  ] as const)("scales an explicitly requested %s preset", (imageSize, min, max) => {
    const result = resolveAgentImageRequestDefaults("gpt-image-2.5-flare", "16:9", 1, {
      imageSize,
    });
    expect(result.aspectRatio).toBe("16:9");
    expect(result.width! / result.height!).toBe(16 / 9);
    expect(result.width! * result.height!).toBeGreaterThanOrEqual(min);
    expect(result.width! * result.height!).toBeLessThanOrEqual(max);
  });

  it("reports actual custom-dimension tiers rather than legacy selector values", () => {
    expect(getAgentImageSizes("gpt-image-2.5-flare")).toEqual(["1K", "2K", "4K"]);
    expect(getAgentImageSizes("nano-banana-2")).toEqual(["0.5K", "1K", "2K", "4K"]);
  });
});
