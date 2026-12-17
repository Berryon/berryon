import { describe, expect, it } from "vitest";
import {
  APIMART_IMAGE_MODEL_CONFIGS,
  canonicalApimartImageSlug,
  getApimartImageRequestError,
  mappedApimartImageSlugs,
} from "./apimart-image-model-configs";

describe("APIMart image model catalog", () => {
  it("maps every Berryon image model to a unique upstream slug", () => {
    const slugs = Object.values(APIMART_IMAGE_MODEL_CONFIGS).map((config) =>
      canonicalApimartImageSlug(config.model),
    );
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(mappedApimartImageSlugs()).toEqual([...new Set(slugs)].sort());
    expect(mappedApimartImageSlugs()).toContain("gpt-image-2.6-flare");
    expect(mappedApimartImageSlugs()).toContain("seedream-5-0-lite");
    expect(mappedApimartImageSlugs()).toContain("seedream-4-5");
  });

  it.each([
    ["seedream-5-lite", 4, 11],
    ["seedream-5-lite", 1, 14],
    ["flux-2-pro", 1, 8],
  ] as const)("checks %s reference limits for %d outputs", (model, numberOfImages, limit) => {
    const params = {
      model,
      numberOfImages,
      referenceImages: Array.from(
        { length: limit },
        (_, index) => `https://img.example/${index}.jpg`,
      ),
    };
    expect(getApimartImageRequestError(params)).toBeUndefined();
    expect(
      getApimartImageRequestError({
        ...params,
        referenceImages: [...params.referenceImages, "https://img.example/extra.jpg"],
      }),
    ).toMatch(/reference/);
  });

  it("routes GPT Image 2.6 with quality, custom dimensions and GIF support", () => {
    for (const modelId of ["gpt-image-2.6-flare", "gpt-image-2.6-sunburst"]) {
      expect(APIMART_IMAGE_MODEL_CONFIGS[modelId]).toMatchObject({
        model: modelId,
        supportsGif: true,
        supportsQuality: true,
        lowerCaseResolution: true,
        useCustomDimensions: true,
        sendAutoSize: true,
      });
    }
  });

  it("normalizes the doubao alias prefix used by Seedream", () => {
    expect(canonicalApimartImageSlug("doubao-seedream-5-0-lite")).toBe("seedream-5-0-lite");
    expect(canonicalApimartImageSlug("gpt-image-2.6-flare")).toBe("gpt-image-2.6-flare");
  });
});
