import { describe, expect, it } from "vitest";
import { finalizeMarketingImageRequest } from "./kling-long-image-request";

const prompt = "Design one product detail page for the kettle in the reference.";

describe("marketing long-image requests", () => {
  it("keeps a normal marketing image request unchanged", () => {
    const request = {
      aspectRatio: "4:5" as const,
      imageSize: "1K" as const,
      model: "gpt-image-2" as const,
      numberOfImages: 1,
      prompt,
      quality: "medium" as const,
    };
    expect(finalizeMarketingImageRequest(request)).toEqual({ ok: true, request });
  });

  it("rejects extra references and long-image options on other models", () => {
    expect(
      finalizeMarketingImageRequest({
        aspectRatio: "1:1",
        imageSize: "1K",
        model: "gpt-image-2",
        numberOfImages: 1,
        prompt,
        referenceImages: ["https://img.berryon.ai/a.png", "https://img.berryon.ai/b.png"],
      }),
    ).toEqual({ ok: false, message: "This marketing tool accepts one reference image" });
    expect(
      finalizeMarketingImageRequest({
        aspectRatio: "1:1",
        imageSize: "1K",
        longImage: { skill: "webpage" },
        model: "gpt-image-2",
        numberOfImages: 1,
        prompt,
      }).ok,
    ).toBe(false);
  });

  it("sends ecommerce length and references, and omits still-image fields", () => {
    expect(
      finalizeMarketingImageRequest({
        aspectRatio: "4:5",
        imageSize: "2K",
        longImage: { length: "short", skill: "ecommerce" },
        model: "kling-v4-long-image",
        numberOfImages: 4,
        prompt,
        quality: "high",
        referenceImages: ["https://img.berryon.ai/kettle.png"],
        width: 1024,
        height: 1024,
      }),
    ).toEqual({
      ok: true,
      request: {
        aspectRatio: "1:1",
        imageSize: "2K",
        longImage: { length: "short", skill: "ecommerce" },
        model: "kling-v4-long-image",
        numberOfImages: 1,
        prompt,
        referenceImages: ["https://img.berryon.ai/kettle.png"],
      },
    });
  });

  it("omits length for webpage mode and keeps style then subject order", () => {
    expect(
      finalizeMarketingImageRequest({
        aspectRatio: "1:1",
        imageSize: "1K",
        longImage: { skill: "webpage", webpageRoles: ["style", "subject"] },
        model: "kling-v4-long-image",
        numberOfImages: 1,
        prompt: "Design a webpage image for a ceramic studio.",
        referenceImages: ["https://img.berryon.ai/style.png", "https://img.berryon.ai/bowl.png"],
      }),
    ).toMatchObject({
      ok: true,
      request: {
        aspectRatio: "1:1",
        longImage: { skill: "webpage", webpageRoles: ["style", "subject"] },
        numberOfImages: 1,
      },
    });
    expect(
      finalizeMarketingImageRequest({
        aspectRatio: "1:1",
        imageSize: "1K",
        longImage: { length: "long", skill: "webpage" },
        model: "kling-v4-long-image",
        numberOfImages: 1,
        prompt: "Design a webpage image.",
      }),
    ).toMatchObject({ ok: false, message: expect.stringMatching(/length/) });
    expect(
      finalizeMarketingImageRequest({
        aspectRatio: "1:1",
        imageSize: "1K",
        longImage: { length: "medium", skill: "ecommerce" },
        model: "kling-v4-long-image",
        numberOfImages: 1,
        prompt,
      }),
    ).toMatchObject({ ok: false, message: expect.stringMatching(/1 to 3/) });
  });
});
