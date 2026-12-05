import { describe, expect, it } from "vitest";
import { quoteImageCredits } from "../lib/quote-credits";
import { aiModelSchema } from "../schemas/ai-image";
import { getImageModelConfig } from "./models";

describe("Seedream 5.5 model configuration", () => {
  it("registers the APIMart model with its supported generation surface", () => {
    expect(aiModelSchema.parse("seedream-5.5")).toBe("seedream-5.5");
    expect(getImageModelConfig("seedream-5.5")).toMatchObject({
      id: "seedream-5.5",
      name: "SeedDream 5.5",
      provider: "apimart",
      maxImages: 1,
      supportsN: false,
      maxReferenceImages: 10,
      supportedSizes: ["1K", "2K"],
    });
  });

  it("prices 1K and 2K outputs from the probed supplier costs", () => {
    expect(quoteImageCredits({ modelId: "seedream-5.5", imageSize: "1K" }).finalCredits).toBe(2);
    expect(quoteImageCredits({ modelId: "seedream-5.5", imageSize: "2K" }).finalCredits).toBe(4);
  });
});
