import { expect, it } from "vitest";
import { guidingImageReferences } from "./generation-task-media-inputs";

type Task = Parameters<typeof guidingImageReferences>[0];
const image = (requestPayload: unknown) =>
  guidingImageReferences({
    type: "image_generate",
    providerModel: "nano-banana-2",
    requestPayload,
  } as Task);

it("only lists images that guide the result, never edited images, masks or logos", () => {
  const base = { prompt: "p", model: "nano-banana-2" };
  expect(
    image({
      operation: "generate",
      payload: { ...base, referenceImages: ["a", "logo"] },
      metadata: { exactLogo: { logoUrl: "logo" } },
    }),
  ).toEqual(["a"]);
  expect(
    image({
      operation: "inpaint",
      payload: { ...base, imageData: "source", maskData: "mask", referenceImages: ["a", "source"] },
    }),
  ).toEqual(["a"]);
  expect(image({ operation: "upscale", payload: { imageData: "source" } })).toEqual([]);
  expect(image({ operation: "bg_remove", payload: { imageData: "source" } })).toEqual([]);
});
