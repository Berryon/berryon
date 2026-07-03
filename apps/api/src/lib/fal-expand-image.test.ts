import { describe, expect, it } from "vitest";
import { buildFluxOutpaintInput } from "./fal-expand-image";

const margins = {
  left: 120,
  right: 220,
  top: 40,
  bottom: 80,
};

describe("fal expand model input", () => {
  it("builds flux outpaint input using per-side expansion", () => {
    expect(buildFluxOutpaintInput("https://example.com/source.png", margins)).toEqual({
      image_url: "https://example.com/source.png",
      expand_left: 120,
      expand_right: 220,
      expand_top: 40,
      expand_bottom: 80,
      auto_crop: false,
      enable_safety_checker: true,
      output_format: "png",
    });
  });
});
