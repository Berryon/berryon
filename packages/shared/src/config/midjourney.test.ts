import { describe, expect, it } from "vitest";

import {
  aiModelSchema,
  generateImageSchema,
  IMAGE_MODEL_REGISTRY,
  quoteImageCredits,
  resolveImageOutputCount,
} from "../index";

const MIDJOURNEY_MODELS = ["midjourney-v8.2", "midjourney-v8.1", "midjourney-v7"] as const;

describe("Midjourney shared contracts", () => {
  it.each(MIDJOURNEY_MODELS)("registers %s as a fixed four-output APIMart model", (model) => {
    expect(aiModelSchema.parse(model)).toBe(model);
    expect(IMAGE_MODEL_REGISTRY[model]).toMatchObject({
      provider: "apimart",
      fixedOutputCount: 4,
      maxImages: 4,
      supportsN: false,
      supportsRaw: true,
      supportsReferenceStrength: true,
    });
    expect(resolveImageOutputCount(IMAGE_MODEL_REGISTRY[model], 1)).toBe(4);
    expect(resolveImageOutputCount(IMAGE_MODEL_REGISTRY[model], 3)).toBe(4);
    expect(
      quoteImageCredits({ modelId: model, imageSize: "1K", numberOfImages: 1 }).finalCredits,
    ).toBe(2);
    expect(
      quoteImageCredits({ modelId: model, imageSize: "1K", numberOfImages: 4 }).finalCredits,
    ).toBe(8);
  });

  it("only exposes HD for Midjourney 8.2 and 8.1", () => {
    expect(IMAGE_MODEL_REGISTRY["midjourney-v8.2"].supportsHd).toBe(true);
    expect(IMAGE_MODEL_REGISTRY["midjourney-v8.1"].supportsHd).toBe(true);
    expect(IMAGE_MODEL_REGISTRY["midjourney-v7"].supportsHd).toBe(false);
  });

  it("accepts Midjourney-specific generation options", () => {
    const request = generateImageSchema.parse({
      projectId: "7a624935-1b6d-46ad-8ef0-23753318eb58",
      prompt: "editorial portrait",
      model: "midjourney-v8.2",
      numberOfImages: 1,
      midjourneyOptions: {
        hd: true,
        raw: true,
        referenceStrength: 1.5,
      },
    });

    expect(request.midjourneyOptions).toEqual({
      hd: true,
      raw: true,
      referenceStrength: 1.5,
    });
  });
});
