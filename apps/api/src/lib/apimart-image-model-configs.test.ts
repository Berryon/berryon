import { describe, expect, it } from "vitest";
import {
  APIMART_IMAGE_MODEL_CONFIGS,
  canonicalApimartImageSlug,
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
