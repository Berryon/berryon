import { quoteImageMicroUsd } from "@repo/shared";
import { describe, expect, it } from "vitest";

describe("quoteImageMicroUsd — gpt-image-2 auto size", () => {
  it("uses the observed auto bucket instead of charging auto as 4K", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        aspectRatio: "auto",
        quality: "medium",
      }).supplierMicroUsd,
    ).toBe(50_000);
  });

  it("prices auto high quality in the 1024×1536 bucket", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        aspectRatio: "auto",
        quality: "high",
      }).supplierMicroUsd,
    ).toBe(170_000);
  });

  it("still defaults missing concrete dimensions to 1024 square", () => {
    expect(
      quoteImageMicroUsd({
        modelId: "gpt-image-2",
        quality: "high",
      }).supplierMicroUsd,
    ).toBe(220_000);
  });
});
