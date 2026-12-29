import { type AIModel, IMAGE_MODEL_LIST } from "@repo/shared";
import { expect, it } from "vitest";
import { finalizeMarketingImageRequest } from "./kling-long-image-request";

const LIMITS: Partial<Record<AIModel, number>> = {
  "nano-banana-3": 14,
  "muse-image-2": 10,
  "flux-3.1-image": 10,
  "flux-3.1-image-fast": 10,
};

it("accepts each still-image model up to its public reference limit", () => {
  for (const { id: model, longImage } of IMAGE_MODEL_LIST) {
    if (longImage) continue;
    const limit = LIMITS[model] ?? 1;
    const accepts = (count: number) =>
      finalizeMarketingImageRequest({
        model,
        prompt: "studio photo",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
        referenceImages: Array.from({ length: count }, (_, n) => `https://example.com/${n}.png`),
      }).ok;
    expect(accepts(limit), `${model} at ${limit}`).toBe(true);
    expect(accepts(limit + 1), `${model} over ${limit}`).toBe(false);
  }
});
