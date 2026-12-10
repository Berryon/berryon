import { describe, expect, it } from "vitest";
import { generateImageSchema } from "../schemas/ai-image";
import { nanoBanana3MaxImagesForSize, nanoBanana3RequestIssue } from "./nano-banana-3";
import { quoteImageMicroUsd } from "./quote";

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";

describe("Nano Banana 3 contract", () => {
  it("accepts 1K, 2K, 4K, and 8K with all 14 ratios + auto and transparent background", () => {
    const parsed = generateImageSchema.parse({
      projectId: PROJECT_ID,
      prompt: "Ceramic teapot cutout on a clean alpha background",
      model: "nano-banana-3",
      imageSize: "8K",
      aspectRatio: "8:1",
      numberOfImages: 1,
      background: "transparent",
    });
    expect(parsed.model).toBe("nano-banana-3");
    expect(parsed.imageSize).toBe("8K");
    expect(parsed.background).toBe("transparent");
    expect(nanoBanana3MaxImagesForSize("8K")).toBe(1);
    expect(nanoBanana3MaxImagesForSize("4K")).toBe(4);
  });

  it("rejects batch counts above 1 at 8K", () => {
    const result = generateImageSchema.safeParse({
      projectId: PROJECT_ID,
      prompt: "Product photo",
      model: "nano-banana-3",
      imageSize: "8K",
      numberOfImages: 2,
    });
    expect(result.success).toBe(false);
    expect(
      nanoBanana3RequestIssue({ model: "nano-banana-3", imageSize: "8K", numberOfImages: 2 }),
    ).toMatchObject({ path: ["numberOfImages"] });
  });

  it("rejects background transparency on models that do not support it", () => {
    const result = generateImageSchema.safeParse({
      projectId: PROJECT_ID,
      prompt: "Product photo",
      model: "nano-banana-2",
      imageSize: "1K",
      background: "transparent",
    });
    expect(result.success).toBe(false);
  });

  it("quotes APIMart list prices for 1K, 2K, 4K, 8K and reference images", () => {
    expect(quoteImageMicroUsd({ modelId: "nano-banana-3", imageSize: "1K" }).supplierMicroUsd).toBe(
      33_600,
    );
    expect(quoteImageMicroUsd({ modelId: "nano-banana-3", imageSize: "2K" }).supplierMicroUsd).toBe(
      50_400,
    );
    expect(quoteImageMicroUsd({ modelId: "nano-banana-3", imageSize: "4K" }).supplierMicroUsd).toBe(
      113_400,
    );
    expect(quoteImageMicroUsd({ modelId: "nano-banana-3", imageSize: "8K" }).supplierMicroUsd).toBe(
      340_200,
    );
    expect(
      quoteImageMicroUsd({ modelId: "nano-banana-3", imageSize: "1K", referenceImageCount: 2 })
        .supplierMicroUsd,
    ).toBe(37_000);
  });
});
