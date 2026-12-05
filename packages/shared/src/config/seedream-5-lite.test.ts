import { describe, expect, it } from "vitest";
import { quoteImageCredits } from "../lib/quote-credits";

describe("Seedream 5 Lite pricing", () => {
  it("prices each output from the live APIMart flat cost", () => {
    expect(quoteImageCredits({ modelId: "seedream-5-lite", imageSize: "2K" }).finalCredits).toBe(4);
    expect(
      quoteImageCredits({
        modelId: "seedream-5-lite",
        imageSize: "3K",
        numberOfImages: 4,
      }).finalCredits,
    ).toBe(16);
  });
});
