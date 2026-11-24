import { describe, expect, it } from "vitest";
import { quoteImageCredits } from "../lib/quote-credits";
import { aiModelSchema } from "../schemas/ai-image";
import { getImageModelConfig } from "./models";

describe("Kling Image 4.0 model configuration", () => {
  it("registers the APIMart model with its generation surface", () => {
    expect(aiModelSchema.parse("kling-v4-image")).toBe("kling-v4-image");
    expect(getImageModelConfig("kling-v4-image")).toMatchObject({
      id: "kling-v4-image",
      name: "Kling Image 4.0",
      provider: "apimart",
      maxImages: 4,
      supportsN: true,
      maxReferenceImages: 10,
      supportedSizes: ["2K", "4K"],
    });
  });

  it("prices 2K and 4K from the probed flat supplier cost", () => {
    expect(quoteImageCredits({ modelId: "kling-v4-image", imageSize: "2K" }).finalCredits).toBe(8);
    expect(quoteImageCredits({ modelId: "kling-v4-image", imageSize: "4K" }).finalCredits).toBe(8);
  });
});
