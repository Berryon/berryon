import fc from "fast-check";
import { expect, it } from "vitest";
import { quoteImageMicroUsd, quoteVideoMicroUsd } from "./quote";

it("distinguishes fal text and edit endpoints at every supported output count", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 4 }),
      fc.integer({ min: 0, max: 5 }),
      fc.constantFrom("1K" as const, "2K" as const),
      (numberOfImages, referenceImageCount, imageSize) => {
        const args = { numberOfImages, referenceImageCount, imageSize };
        expect(
          quoteImageMicroUsd({ ...args, modelId: "ideogram-4.5", quality: "high" }).microUsd,
        ).toBe(numberOfImages * (referenceImageCount ? 264000 : 120000));
        expect(
          quoteImageMicroUsd({ ...args, imageSize: "2K", modelId: "seedream-4.5" }).microUsd,
        ).toBe(numberOfImages * 48000);
      },
    ),
    { seed: 12017 },
  );
  expect(quoteImageMicroUsd({ modelId: "flux-2-pro" }).microUsd).toBe(45_000);
});
it("uses APIMart per-second prices without pixel interpolation or early rounding", () => {
  fc.assert(
    fc.property(fc.integer({ min: 4, max: 12 }), (duration) => {
      for (const [modelId, resolution, unit] of [
        ["seedance-2.0", "480p", 66000],
        ["seedance-2.0", "720p", 142000],
        ["seedance-2.0", "1080p", 354400],
        ["seedance-v1.5-pro", undefined, 55000],
        ["kling-v4.5-preview", "480p", 58824],
        ["kling-v4.5-preview", "1080p", 220588],
      ] as const) {
        expect(quoteVideoMicroUsd({ modelId, resolution, duration }).microUsd).toBe(
          Math.round(unit * duration * 1.2),
        );
      }
    }),
    { seed: 12018 },
  );
});
