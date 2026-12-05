import { describe, expect, it } from "vitest";
import { assertKlingLongImageRequest, isKlingLongImageModel } from "./kling-long-image-references";

const product = "https://img.berryon.ai/users/user/product.png";

describe("Kling long image request gate", () => {
  it("recognizes only the long-image call id", () => {
    expect(isKlingLongImageModel("kling-v4-long-image")).toBe(true);
    expect(isKlingLongImageModel("kling-v3-pro")).toBe(false);
  });

  it("accepts an ecommerce request and rejects webpage length", () => {
    expect(() =>
      assertKlingLongImageRequest({
        model: "kling-v4-long-image",
        prompt: "Detail page for @Image1",
        imageSize: "1K",
        numberOfImages: 1,
        aspectRatio: "1:1",
        referenceImages: [product],
        longImage: { skill: "ecommerce", length: "short" },
      }),
    ).not.toThrow();

    expect(() =>
      assertKlingLongImageRequest({
        model: "kling-v4-long-image",
        prompt: "A webpage",
        imageSize: "2K",
        referenceImages: [product],
        longImage: { skill: "webpage", length: "medium" },
      }),
    ).toThrow(/length/);
  });
});
