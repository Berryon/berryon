import { VIDEO_MODEL_LIST } from "@repo/shared";
import fc from "fast-check";
import { expect, it } from "vitest";
import { buildFalVideoRequest, FAL_VIDEO_I2V_MAP, FAL_VIDEO_R2V_MAP } from "./fal-ai-utils";

const image = fc.uuid().map((id) => `https://example.com/${id}.png`);

it("keeps every supplied frame when the adapter also passes an empty reference array", () => {
  fc.assert(
    fc.property(
      fc.constantFrom(...VIDEO_MODEL_LIST.filter((m) => FAL_VIDEO_I2V_MAP[m.id])),
      image,
      image,
      fc.boolean(),
      ({ id: model, supportsStartEndFrames }, first, last, pair) => {
        const endImageUrl = pair && supportsStartEndFrames ? last : undefined;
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
        expect(
          request.input[
            model.startsWith("kling-") || model.startsWith("happywan")
              ? "start_image_url"
              : "image_url"
          ],
        ).toBe(first);
        expect(request.input.end_image_url).toBe(endImageUrl);
        expect(request.input.image_urls).toBeUndefined();
      },
    ),
  );
});

it("preserves order and count in explicit reference mode", () => {
  fc.assert(
    fc.property(
      fc
        .constantFrom(...VIDEO_MODEL_LIST.filter((m) => FAL_VIDEO_R2V_MAP[m.id]))
        .chain(({ id, maxReferenceImages }) =>
          fc.tuple(
            fc.constant(id),
            fc.array(image, {
              minLength: 1,
              maxLength: id === "grok-imagine-video-1.5" ? 7 : maxReferenceImages,
            }),
          ),
        ),
      ([model, referenceImageUrls]) => {
        const request = buildFalVideoRequest({
          model,
          prompt: "move",
          referenceImageUrls,
          videoInputMode: "reference",
        });
        expect(request.endpoint).toBe(FAL_VIDEO_R2V_MAP[model]);
        if (model === "pixverse-v7") {
          expect(request.input.image_references).toEqual(
            referenceImageUrls.map((image_url, i) => ({ image_url, ref_name: `Image${i + 1}` })),
          );
          return;
        }
        const key =
          model === "happy-horse" || model.startsWith("seedance-")
            ? "image_urls"
            : "reference_image_urls";
        expect(request.input[key]).toEqual(referenceImageUrls);
        expect(request.input.image_url).toBeUndefined();
      },
    ),
  );
});
