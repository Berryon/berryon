import { describe, expect, it } from "vitest";
import { validateGptImage2Dimensions } from "./gpt-image-2-validation";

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

  it("accepts small total pixel counts when basic constraints are satisfied", () => {
    expect(validateGptImage2Dimensions(992, 128)).toBeNull();
  });

  it("accepts large total pixel counts when basic constraints are satisfied", () => {
    expect(validateGptImage2Dimensions(3840, 2304)).toBeNull();
  });

  it("accepts aspect ratios above 3:1 when basic constraints are satisfied", () => {
    expect(validateGptImage2Dimensions(3072, 960)).toBeNull();
  });

  it("rule order: integer check runs first", () => {
    expect(validateGptImage2Dimensions(1024.5, 999)).toBe("errors.gptImage2.integer");
  });
});
