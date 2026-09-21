import { describe, expect, it } from "vitest";
import {
  getDefaultGptImage2Dimensions,
  getGptImage2ReferenceDimensions,
  validateGptImage2Dimensions,
} from "./gpt-image-2-validation";

describe("getDefaultGptImage2Dimensions", () => {
  it("returns the default marketing/API dimensions for GPT Image 2 ratios", () => {
    expect(getDefaultGptImage2Dimensions("4:5")).toEqual({ width: 1024, height: 1280 });
    expect(getDefaultGptImage2Dimensions("9:16")).toEqual({ width: 864, height: 1536 });
    expect(getDefaultGptImage2Dimensions("auto")).toBeUndefined();
  });
});

describe("getGptImage2ReferenceDimensions", () => {
  it.each([
    [1920, 1080, "1K", true],
    [1080, 1920, "1K", false],
    [1200, 900, "1K", true],
    [1179, 833, "1K", true],
    [1179, 833, "2K", true],
  ] as const)(
    "preserves the source orientation for %sx%s at %s",
    (sourceWidth, sourceHeight, size, landscape) => {
      const dimensions = getGptImage2ReferenceDimensions(sourceWidth, sourceHeight, size);
      expect(validateGptImage2Dimensions(dimensions.width, dimensions.height)).toBeNull();
      expect(dimensions.width > dimensions.height).toBe(landscape);
      expect(dimensions.width / dimensions.height).toBeCloseTo(sourceWidth / sourceHeight, 2);
    },
  );

  it("uses the requested resolution tier", () => {
    const oneK = getGptImage2ReferenceDimensions(16, 9, "1K");
    const twoK = getGptImage2ReferenceDimensions(16, 9, "2K");
    expect(twoK.width * twoK.height).toBeGreaterThan(oneK.width * oneK.height);
    expect(oneK.width * oneK.height).toBeLessThanOrEqual(1024 ** 2);
    expect(twoK.width * twoK.height).toBeGreaterThan(2_100_000);
    expect(twoK.width * twoK.height).toBeLessThanOrEqual(2048 ** 2);
  });

  it("prefers an exact ratio within the requested tier", () => {
    const dimensions = getGptImage2ReferenceDimensions(37, 23, "2K");
    expect(dimensions.width * 23).toBe(dimensions.height * 37);
    expect(dimensions.width * dimensions.height).toBeGreaterThan(2_100_000);
    expect(dimensions.width * dimensions.height).toBeLessThanOrEqual(2048 ** 2);
  });

  it.each([
    ["0.5K", 655_360, 1024 ** 2],
    ["1K", 655_360, 1024 ** 2],
    ["2K", 2_100_001, 2048 ** 2],
    ["3K", 5_300_001, 8_294_400],
    ["4K", 5_300_001, 8_294_400],
  ] as const)("keeps %s dimensions in its provider tier", (size, min, max) => {
    const dimensions = getGptImage2ReferenceDimensions(4, 3, size);
    expect(dimensions.width * dimensions.height).toBeGreaterThanOrEqual(min);
    expect(dimensions.width * dimensions.height).toBeLessThanOrEqual(max);
  });

  it("clips extreme ratios at the provider's 3:1 limit", () => {
    const dimensions = getGptImage2ReferenceDimensions(8, 1, "1K");
    expect(validateGptImage2Dimensions(dimensions.width, dimensions.height)).toBeNull();
    expect(dimensions.width / dimensions.height).toBe(3);
  });

  it("rejects invalid source dimensions", () => {
    expect(() => getGptImage2ReferenceDimensions(0, 100, "1K")).toThrow(
      "Reference image dimensions must be positive finite numbers",
    );
  });
});

describe("validateGptImage2Dimensions", () => {
  it("accepts 1024x1024", () => {
    expect(validateGptImage2Dimensions(1024, 1024)).toBeNull();
  });

  it("accepts all 7 UI presets", () => {
    const presets: Array<[number, number]> = [
      [1024, 1024], // 1:1
      [1536, 1024], // 3:2
      [1024, 1536], // 2:3
      [1280, 960], // 4:3
      [960, 1280], // 3:4
      [1536, 864], // 16:9
      [864, 1536], // 9:16
    ];
    for (const [w, h] of presets) {
      expect(validateGptImage2Dimensions(w, h)).toBeNull();
    }
  });

  it("rejects non-integer dimensions", () => {
    expect(validateGptImage2Dimensions(1024.5, 1024)).toBe("errors.gptImage2.integer");
  });

  it("rejects zero or negative dimensions", () => {
    expect(validateGptImage2Dimensions(0, 1024)).toBe("errors.gptImage2.positive");
    expect(validateGptImage2Dimensions(1024, -1024)).toBe("errors.gptImage2.positive");
    expect(validateGptImage2Dimensions(-1024, -1024)).toBe("errors.gptImage2.positive");
  });

  it("rejects non-multiples of 16", () => {
    expect(validateGptImage2Dimensions(1000, 1024)).toBe("errors.gptImage2.multipleOf16");
    expect(validateGptImage2Dimensions(1024, 1000)).toBe("errors.gptImage2.multipleOf16");
  });

  it("rejects edge > 3840", () => {
    expect(validateGptImage2Dimensions(3856, 1024)).toBe("errors.gptImage2.maxEdge");
  });

  it("rejects too-small total pixel counts", () => {
    expect(validateGptImage2Dimensions(992, 128)).toBe("errors.gptImage2.minPixels");
  });

  it("rejects too-large total pixel counts", () => {
    expect(validateGptImage2Dimensions(3840, 2304)).toBe("errors.gptImage2.maxPixels");
  });

  it("rejects aspect ratios above 3:1", () => {
    expect(validateGptImage2Dimensions(3072, 960)).toBe("errors.gptImage2.maxRatio");
  });

  it("rule order: integer check runs first", () => {
    expect(validateGptImage2Dimensions(1024.5, 999)).toBe("errors.gptImage2.integer");
  });
});
