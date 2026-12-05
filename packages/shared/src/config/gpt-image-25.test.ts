import { describe, expect, it } from "vitest";
import { quoteImageCredits } from "../lib/quote-credits";
import { generateImageSchema } from "../schemas/ai-image";
import { getImageModelConfig } from "./models";

describe("GPT Image 2.5", () => {
  it.each(["gpt-image-2.5-flare", "gpt-image-2.5-sunburst"] as const)(
    "quotes and validates %s",
    (model) => {
      expect(getImageModelConfig(model)).toMatchObject({
        provider: "apimart",
        supportsCustomDimensions: true,
        supportsQuality: true,
      });
      const request = {
        projectId: "00000000-0000-4000-8000-000000000001",
        model,
        prompt: "Render my sketch",
        quality: "medium",
        width: 1024,
        height: 1024,
      };
      expect(generateImageSchema.parse(request).model).toBe(model);
      expect(
        quoteImageCredits({ modelId: model, quality: "medium", width: 1024, height: 1024 })
          .finalCredits,
      ).toBe(4);
      expect(
        quoteImageCredits({
          modelId: model,
          quality: "medium",
          width: 1024,
          height: 1024,
          numberOfImages: 4,
        }).finalCredits,
      ).toBe(16);
      expect(
        quoteImageCredits({ modelId: model, quality: "low", width: 2048, height: 2048 })
          .finalCredits,
      ).toBe(4);
      expect(
        quoteImageCredits({ modelId: model, quality: "medium", width: 2048, height: 2048 })
          .finalCredits,
      ).toBe(5);
      expect(
        quoteImageCredits({ modelId: model, quality: "high", width: 2048, height: 2048 })
          .finalCredits,
      ).toBe(13);
      expect(
        quoteImageCredits({ modelId: model, quality: "high", width: 3840, height: 2160 })
          .finalCredits,
      ).toBe(20);
      expect(
        quoteImageCredits({ modelId: "gpt-image-2", quality: "medium", width: 1024, height: 1024 })
          .finalCredits,
      ).toBe(8);
    },
  );
});
