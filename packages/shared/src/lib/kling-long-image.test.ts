import { describe, expect, it } from "vitest";
import { creditsFromUsdCost } from "../config/pricing-profiles";
import {
  buildKlingLongImageProviderBody,
  KLING_LONG_IMAGE_ENGLISH_PROMPT_LIMIT,
  KLING_LONG_IMAGE_OTHER_PROMPT_LIMIT,
  KLING_LONG_IMAGE_REFERENCE_USD,
  KLING_V4_LONG_IMAGE_MODEL_ID,
  klingLongImagePromptExceedsLimit,
  klingLongImageProviderBodyHasForbiddenField,
  klingLongImageReferenceIssue,
  klingLongImageRequestIssue,
  klingLongImageSupplierUsd,
} from "./kling-long-image";
import { quoteImageCredits } from "./quote-credits";

const product = "https://img.berryon.ai/users/user/product.png";
const second = "https://img.berryon.ai/users/user/side.png";

describe("kling long image request mapping", () => {
  it("uses the APIMart call id and omits fields that return 400", () => {
    const body = buildKlingLongImageProviderBody({
      prompt: "Detail page for @Image1",
      imageSize: "2K",
      numberOfImages: 1,
      aspectRatio: "1:1",
      referenceImages: [product, second],
      longImage: { skill: "ecommerce", length: "long" },
    });
    expect(body).toEqual({
      model: "kling-v4-long-image",
      prompt: "Detail page for @Image1",
      skill: "ecommerce",
      resolution: "2K",
      length: "long",
      image_urls: [product, second],
    });
    expect(klingLongImageProviderBodyHasForbiddenField(body)).toBeNull();
    expect(body.model).toBe(KLING_V4_LONG_IMAGE_MODEL_ID);
  });

  it("omits length and image_urls for webpage mode", () => {
    const body = buildKlingLongImageProviderBody({
      prompt: "Landing page from @Image1 and @Image2",
      imageSize: "1K",
      aspectRatio: "1:1",
      referenceImages: [product, second],
      longImage: { skill: "webpage", webpageRoles: ["style", "subject"] },
    });
    expect(body).toEqual({
      model: "kling-v4-long-image",
      prompt: "Landing page from @Image1 and @Image2",
      skill: "webpage",
      resolution: "1K",
      image_with_roles: [
        { url: product, role: "style" },
        { url: second, role: "subject" },
      ],
    });
    expect(body).not.toHaveProperty("length");
    expect(body).not.toHaveProperty("image_urls");
    expect(klingLongImageProviderBodyHasForbiddenField(body)).toBeNull();
  });

  it("allows a webpage with no references", () => {
    const body = buildKlingLongImageProviderBody({
      prompt: "A coffee shop webpage",
      imageSize: "1K",
      longImage: { skill: "webpage" },
    });
    expect(body).not.toHaveProperty("image_with_roles");
    expect(body).not.toHaveProperty("length");
  });

  it("rejects the requests APIMart returns as 400", () => {
    expect(
      klingLongImageRequestIssue({
        model: KLING_V4_LONG_IMAGE_MODEL_ID,
        prompt: "Page",
        imageSize: "1K",
        longImage: { skill: "ecommerce", length: "medium" },
      })?.code,
    ).toBe("KLING_LONG_IMAGE_ECOMMERCE_REFS");
    expect(
      klingLongImageRequestIssue({
        model: KLING_V4_LONG_IMAGE_MODEL_ID,
        prompt: "Page",
        imageSize: "1K",
        referenceImages: [product],
        longImage: { skill: "webpage", length: "short" },
      })?.code,
    ).toBe("KLING_LONG_IMAGE_WEBPAGE_LENGTH");
    expect(
      klingLongImageRequestIssue({
        model: KLING_V4_LONG_IMAGE_MODEL_ID,
        prompt: "Page",
        imageSize: "4K",
        referenceImages: [product],
        longImage: { skill: "ecommerce", length: "short" },
      })?.code,
    ).toBe("KLING_LONG_IMAGE_RESOLUTION");
    expect(
      klingLongImageRequestIssue({
        model: KLING_V4_LONG_IMAGE_MODEL_ID,
        prompt: "Page",
        imageSize: "1K",
        numberOfImages: 2,
        referenceImages: [product],
        longImage: { skill: "ecommerce", length: "short" },
      })?.code,
    ).toBe("KLING_LONG_IMAGE_COUNT");
    expect(
      klingLongImageRequestIssue({
        model: KLING_V4_LONG_IMAGE_MODEL_ID,
        prompt: "Page",
        imageSize: "1K",
        aspectRatio: "16:9",
        referenceImages: [product],
        longImage: { skill: "ecommerce", length: "short" },
      })?.code,
    ).toBe("KLING_LONG_IMAGE_ASPECT");
    expect(
      klingLongImageRequestIssue({
        model: KLING_V4_LONG_IMAGE_MODEL_ID,
        prompt: "Page",
        imageSize: "1K",
        width: 1024,
        height: 1024,
        referenceImages: [product],
        longImage: { skill: "ecommerce", length: "short" },
      })?.code,
    ).toBe("KLING_LONG_IMAGE_DIMENSIONS");
    expect(
      klingLongImageRequestIssue({
        model: KLING_V4_LONG_IMAGE_MODEL_ID,
        prompt: "Page",
        imageSize: "1K",
        referenceImages: [product, second, product],
        longImage: { skill: "webpage", webpageRoles: ["style", "subject"] },
      })?.code,
    ).toBe("KLING_LONG_IMAGE_WEBPAGE_REFS");
    expect(
      klingLongImageRequestIssue({
        model: KLING_V4_LONG_IMAGE_MODEL_ID,
        prompt: "Page",
        imageSize: "1K",
        referenceImages: [product, second],
        longImage: { skill: "webpage", webpageRoles: ["style", "style"] },
      })?.code,
    ).toBe("KLING_LONG_IMAGE_WEBPAGE_ROLES");
  });
});

describe("kling long image prompt and reference limits", () => {
  it("applies the English, non-English, and mixed prompt budgets", () => {
    expect(
      klingLongImagePromptExceedsLimit("a".repeat(KLING_LONG_IMAGE_ENGLISH_PROMPT_LIMIT)),
    ).toBe(false);
    expect(
      klingLongImagePromptExceedsLimit("a".repeat(KLING_LONG_IMAGE_ENGLISH_PROMPT_LIMIT + 1)),
    ).toBe(true);
    expect(klingLongImagePromptExceedsLimit("图".repeat(KLING_LONG_IMAGE_OTHER_PROMPT_LIMIT))).toBe(
      false,
    );
    expect(
      klingLongImagePromptExceedsLimit("图".repeat(KLING_LONG_IMAGE_OTHER_PROMPT_LIMIT + 1)),
    ).toBe(true);
    const mixed = `${"a".repeat(83_000)}${"图".repeat(35_500)}`;
    expect(klingLongImagePromptExceedsLimit(mixed)).toBe(false);
    expect(klingLongImagePromptExceedsLimit(`${mixed}图`)).toBe(true);
  });

  it("rejects reference format, size, edge, and ratio problems", () => {
    expect(
      klingLongImageReferenceIssue({
        mimeType: "image/webp",
        width: 800,
        height: 800,
        fileSize: 1000,
      })?.code,
    ).toBe("KLING_LONG_IMAGE_REF_TYPE");
    expect(
      klingLongImageReferenceIssue({
        mimeType: "image/png",
        width: 800,
        height: 800,
        fileSize: 30 * 1024 * 1024 + 1,
      })?.code,
    ).toBe("KLING_LONG_IMAGE_REF_SIZE");
    expect(
      klingLongImageReferenceIssue({ mimeType: "image/jpeg", width: 299, height: 800 })?.code,
    ).toBe("KLING_LONG_IMAGE_REF_DIMENSIONS");
    expect(
      klingLongImageReferenceIssue({ mimeType: "image/png", width: 1000, height: 3000 })?.code,
    ).toBe("KLING_LONG_IMAGE_REF_RATIO");
    expect(
      klingLongImageReferenceIssue({ mimeType: "image/png", width: 1000, height: 2500 }),
    ).toBeNull();
    expect(
      klingLongImageReferenceIssue({ mimeType: "image/jpeg", width: 2500, height: 1000 }),
    ).toBeNull();
  });
});

describe("kling long image credits", () => {
  it("maps each output tier plus reference count through the shared credit rate", () => {
    const cases = [
      { skill: "ecommerce" as const, length: "short" as const, imageSize: "1K" as const, refs: 0 },
      { skill: "ecommerce" as const, length: "short" as const, imageSize: "2K" as const, refs: 3 },
      { skill: "ecommerce" as const, length: "medium" as const, imageSize: "1K" as const, refs: 1 },
      { skill: "ecommerce" as const, length: "medium" as const, imageSize: "2K" as const, refs: 2 },
      { skill: "ecommerce" as const, length: "long" as const, imageSize: "1K" as const, refs: 3 },
      { skill: "ecommerce" as const, length: "long" as const, imageSize: "2K" as const, refs: 1 },
      { skill: "webpage" as const, length: undefined, imageSize: "1K" as const, refs: 0 },
      { skill: "webpage" as const, length: undefined, imageSize: "2K" as const, refs: 2 },
    ];
    for (const item of cases) {
      const usd = klingLongImageSupplierUsd({
        skill: item.skill,
        length: item.length,
        imageSize: item.imageSize,
        referenceImageCount: item.refs,
      });
      expect(usd).toBeGreaterThan(0);
      expect(
        quoteImageCredits({
          modelId: "kling-v4-long-image",
          imageSize: item.imageSize,
          numberOfImages: 1,
          referenceImageCount: item.refs,
          longImage: {
            skill: item.skill,
            ...(item.length ? { length: item.length } : {}),
          },
        }).finalCredits,
      ).toBe(creditsFromUsdCost(usd));
    }
    expect(KLING_LONG_IMAGE_REFERENCE_USD).toBe(0.0029);
  });
});
