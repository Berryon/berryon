import { quoteImageCredits } from "@repo/shared";
import { describe, expect, it } from "vitest";

describe("quoteImageCredits — gpt-image-2 auto size", () => {
  it("uses the largest bucket for auto size to avoid under-reserving credits", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        aspectRatio: "auto",
        quality: "high",
      }).finalCredits,
    ).toBe(42);
  });

  it("still defaults missing concrete dimensions to 1024 square", () => {
    expect(
      quoteImageCredits({
        modelId: "gpt-image-2",
        quality: "high",
      }).finalCredits,
    ).toBe(22);
  });
});
