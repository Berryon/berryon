import fc from "fast-check";
import { expect, it } from "vitest";
import { buildFalVideoRequest, FAL_VIDEO_I2V_MAP, FAL_VIDEO_R2V_MAP } from "./fal-ai-utils";

const image = fc.uuid().map((id) => `https://example.com/${id}.png`);

it("keeps every supplied frame when the adapter also passes an empty reference array", () => {
  fc.assert(
    fc.property(
      fc.constantFrom(...Object.keys(FAL_VIDEO_I2V_MAP)),
      image,
      image,
      fc.boolean(),
      (model, first, last, pair) => {
        const endImageUrl = pair && model.startsWith("seedance-2.0") ? last : undefined;
        const request = buildFalVideoRequest({
          model,
          prompt: "move",
          referenceImageUrls: [],
          startImageUrl: first,
          endImageUrl,
          videoInputMode: endImageUrl ? "start-end" : "first-frame",
        });
        expect(request.endpoint).toBe(FAL_VIDEO_I2V_MAP[model]);
        expect(request.mode).toBe("image-to-video");
        expect(request.input[model === "kling-v3-pro" ? "start_image_url" : "image_url"]).toBe(
          first,
        );
        expect(request.input.end_image_url).toBe(endImageUrl);
        expect(request.input.image_urls).toBeUndefined();
      },
    ),
  );
});

it("preserves order and count in explicit reference mode", () => {
  fc.assert(
    fc.property(
      fc.constantFrom(...Object.keys(FAL_VIDEO_R2V_MAP)),
      fc.array(image, { minLength: 1, maxLength: 9 }),
      (model, referenceImageUrls) => {
        const request = buildFalVideoRequest({
          model,
          prompt: "move",
          referenceImageUrls,
          videoInputMode: "reference",
        });
        expect(request.endpoint).toBe(FAL_VIDEO_R2V_MAP[model]);
        expect(request.input.image_urls).toEqual(referenceImageUrls);
        expect(request.input.image_url).toBeUndefined();
      },
    ),
  );
});
