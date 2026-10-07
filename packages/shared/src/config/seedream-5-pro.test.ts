import { describe, expect, it } from "vitest";
import { quoteImageCredits } from "../lib/quote-credits";
import { aiModelSchema } from "../schemas/ai-image";
import { getImageModelConfig } from "./models";

describe("Seedream 5 Pro model configuration", () => {
  it("registers the APIMart model with its supported generation surface", () => {
    expect(aiModelSchema.parse("seedream-5-pro")).toBe("seedream-5-pro");
    expect(getImageModelConfig("seedream-5-pro")).toMatchObject({
      id: "seedream-5-pro",
      name: "SeedDream 5 Pro",
      provider: "apimart",
      maxImages: 1,
      supportsN: false,
      maxReferenceImages: 10,
      supportedSizes: ["1K", "2K"],
    });
  });

  it("prices 1K and 2K outputs from the published supplier costs", () => {
    expect(quoteImageCredits({ modelId: "seedream-5-pro", imageSize: "1K" }).finalCredits).toBe(6);
    expect(quoteImageCredits({ modelId: "seedream-5-pro", imageSize: "2K" }).finalCredits).toBe(10);
  });
});
