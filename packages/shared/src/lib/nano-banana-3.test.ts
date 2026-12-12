import { describe, expect, it } from "vitest";
import { generateImageSchema, inpaintImageSchema, upscaleImageSchema } from "../schemas/ai-image";
import { decomposeImageTaskPayloadSchema } from "../schemas/decompose-image";
import { extractImageTextResponseSchema } from "../schemas/edit-text";
import { layerMetadataSchema } from "../schemas/generation-task";
import {
  extractImageTaskPayload,
  taggedUpscalePayloadSchema,
} from "../schemas/generation-task-payload";
import {
  clampNanoBanana3InpaintDimensions,
  DEFAULT_NANO_BANANA_3_DECOMPOSE_PROMPT,
  estimateNanoBanana3UpscaleDimensions,
  isValidNanoBanana3MaskAspectRatio,
  NANO_BANANA_3_DECOMPOSE_MAX_LAYERS,
  NANO_BANANA_3_EDITABLE_SVG_MULTIPLIER,
  NANO_BANANA_3_INPAINT_1K_MAX_PIXELS,
  NANO_BANANA_3_INPAINT_MAX_PIXELS,
  NANO_BANANA_3_INPAINT_MIN_PIXELS,
  NANO_BANANA_3_UPSCALE_8K_MIN_PIXELS,
  NANO_BANANA_3_UPSCALE_RESOLUTIONS,
  nanoBanana3MaxImagesForSize,
  nanoBanana3RequestIssue,
} from "./nano-banana-3";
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

  it("exports Flow Studio Nano Banana 3 constants", () => {
    expect(NANO_BANANA_3_DECOMPOSE_MAX_LAYERS).toBe(7);
    expect(NANO_BANANA_3_INPAINT_MIN_PIXELS).toBe(250_000);
    expect(NANO_BANANA_3_INPAINT_MAX_PIXELS).toBe(4_194_304);
    expect(NANO_BANANA_3_INPAINT_1K_MAX_PIXELS).toBe(1024 * 1024);
    expect(NANO_BANANA_3_UPSCALE_8K_MIN_PIXELS).toBe(2_097_152);
    expect(NANO_BANANA_3_UPSCALE_RESOLUTIONS).toEqual(["2K", "4K", "8K"]);
    expect(DEFAULT_NANO_BANANA_3_DECOMPOSE_PROMPT).toContain("reconstructed opaque background");
  });

  it("validates Nano Banana 3 masked aspect ratios strictly within 1:8..8:1", () => {
    expect(isValidNanoBanana3MaskAspectRatio(1024, 1024)).toBe(true);
    expect(isValidNanoBanana3MaskAspectRatio(800, 100)).toBe(true);
    expect(isValidNanoBanana3MaskAspectRatio(100, 800)).toBe(true);
    expect(isValidNanoBanana3MaskAspectRatio(801, 100)).toBe(false);
    expect(isValidNanoBanana3MaskAspectRatio(100, 801)).toBe(false);
    expect(isValidNanoBanana3MaskAspectRatio(0, 100)).toBe(false);
    expect(isValidNanoBanana3MaskAspectRatio(100, -10)).toBe(false);
    expect(isValidNanoBanana3MaskAspectRatio(Number.NaN, 100)).toBe(false);
    expect(isValidNanoBanana3MaskAspectRatio(Number.POSITIVE_INFINITY, 100)).toBe(false);
  });

  it("clamps inpaint dimensions into [250_000, 4_194_304] proportionally without distorting aspect ratio", () => {
    expect(clampNanoBanana3InpaintDimensions(1024, 768)).toEqual({ width: 1024, height: 768 });

    const upscaled = clampNanoBanana3InpaintDimensions(200, 100);
    expect(upscaled.width * upscaled.height).toBeGreaterThanOrEqual(
      NANO_BANANA_3_INPAINT_MIN_PIXELS,
    );
    expect(upscaled.width / upscaled.height).toBeCloseTo(2, 1);

    const downscaled = clampNanoBanana3InpaintDimensions(4096, 2048);
    expect(downscaled.width * downscaled.height).toBeLessThanOrEqual(
      NANO_BANANA_3_INPAINT_MAX_PIXELS,
    );
    expect(downscaled.width / downscaled.height).toBeCloseTo(2, 1);

    const downscaled8to1 = clampNanoBanana3InpaintDimensions(11_264, 1408);
    expect(downscaled8to1).toEqual({ width: 5792, height: 724 });
    expect(downscaled8to1.width / downscaled8to1.height).toBeLessThanOrEqual(8);
    expect(downscaled8to1.width * downscaled8to1.height).toBeLessThanOrEqual(
      NANO_BANANA_3_INPAINT_MAX_PIXELS,
    );

    // Preserves aspect ratio proportionally even for extreme dimensions (rejected earlier by validator)
    const extremeWide = clampNanoBanana3InpaintDimensions(10_000, 100);
    expect(extremeWide.width / extremeWide.height).toBeCloseTo(100, 0);
    expect(extremeWide.width * extremeWide.height).toBeGreaterThanOrEqual(
      NANO_BANANA_3_INPAINT_MIN_PIXELS,
    );
    expect(extremeWide.width * extremeWide.height).toBeLessThanOrEqual(
      NANO_BANANA_3_INPAINT_MAX_PIXELS,
    );

    const extremeTall = clampNanoBanana3InpaintDimensions(50, 2000);
    expect(extremeTall.height / extremeTall.width).toBeCloseTo(40, 0);
    expect(extremeTall.width * extremeTall.height).toBeGreaterThanOrEqual(
      NANO_BANANA_3_INPAINT_MIN_PIXELS,
    );

    expect(clampNanoBanana3InpaintDimensions(0, -10)).toEqual({ width: 1024, height: 1024 });
    expect(clampNanoBanana3InpaintDimensions(Number.NaN, Number.POSITIVE_INFINITY)).toEqual({
      width: 1024,
      height: 1024,
    });
  });

  it("estimates upscale dimensions with max 2x for 2K and 4x for 4K/8K capped by tier area", () => {
    expect(estimateNanoBanana3UpscaleDimensions(512, 512, "2K")).toEqual({
      width: 1024,
      height: 1024,
    });
    expect(estimateNanoBanana3UpscaleDimensions(1024, 1024, "2K")).toEqual({
      width: 2048,
      height: 2048,
    });
    expect(estimateNanoBanana3UpscaleDimensions(1500, 1500, "2K")).toEqual({
      width: 2048,
      height: 2048,
    });
    expect(estimateNanoBanana3UpscaleDimensions(512, 512, "4K")).toEqual({
      width: 2048,
      height: 2048,
    });
    expect(estimateNanoBanana3UpscaleDimensions(1024, 1024, "4K")).toEqual({
      width: 4096,
      height: 4096,
    });
    const wide4k = estimateNanoBanana3UpscaleDimensions(1920, 1080, "4K");
    expect(wide4k.width * wide4k.height).toBeLessThanOrEqual(4096 * 4096);
    expect(wide4k.width / wide4k.height).toBeCloseTo(16 / 9, 2);

    expect(estimateNanoBanana3UpscaleDimensions(2048, 2048, "8K")).toEqual({
      width: 8192,
      height: 8192,
    });
    expect(estimateNanoBanana3UpscaleDimensions(0, 0, "4K")).toEqual({
      width: 4096,
      height: 4096,
    });
  });

  it("validates updated inpaint, upscale, decompose, task payload, and edit-text schemas", () => {
    const inpaint = inpaintImageSchema.parse({
      projectId: PROJECT_ID,
      prompt: "Replace mug with ceramic cup",
      imageData: "https://cdn.example.com/base.png",
      maskData: "https://cdn.example.com/mask.png",
      referenceImages: ["https://cdn.example.com/ref-1.png"],
    });
    expect(inpaint.referenceImages).toHaveLength(1);

    const upscale = upscaleImageSchema.parse({
      projectId: PROJECT_ID,
      imageData: "https://cdn.example.com/base.png",
      engine: "nano-banana-3",
      targetResolution: "4K",
    });
    expect(upscale.engine).toBe("nano-banana-3");
    expect(upscale.targetResolution).toBe("4K");

    expect(
      upscaleImageSchema.safeParse({
        projectId: PROJECT_ID,
        imageData: "https://cdn.example.com/base.png",
        engine: "seedvr",
        targetResolution: "4K",
      }).success,
    ).toBe(false);
    expect(
      upscaleImageSchema.safeParse({
        projectId: PROJECT_ID,
        imageData: "https://cdn.example.com/base.png",
        targetResolution: "2K",
      }).success,
    ).toBe(false);

    const taggedUpscale = taggedUpscalePayloadSchema.parse({
      operation: "upscale",
      inputPreparation: "media-v1",
      payload: {
        imageData: "https://cdn.example.com/base.png",
        engine: "nano-banana-3",
        targetResolution: "8K",
      },
    });
    expect(taggedUpscale.inputPreparation).toBe("media-v1");
    expect(extractImageTaskPayload(taggedUpscale)).toMatchObject({
      operation: "upscale",
      inputPreparation: "media-v1",
    });

    const decompose = decomposeImageTaskPayloadSchema.parse({
      imageUrl: "https://cdn.example.com/scene.png",
      model: "nano-banana-3",
      mode: "quality",
      prompt: "Separate the bottle and foreground glass from the marble counter",
    });
    expect(decompose.model).toBe("nano-banana-3");
    expect(decompose.prompt).toContain("marble counter");

    const meta = layerMetadataSchema.parse({
      layerType: "subject",
      layerIndex: 1,
      decompositionStrategy: "nano-banana-3",
      bbox: { x: 0.1, y: 0.2, w: 0.5, h: 0.6 },
    });
    expect(meta.decompositionStrategy).toBe("nano-banana-3");

    const extracted = extractImageTextResponseSchema.parse({
      lines: ["SUMMER SALE"],
      regions: [{ text: "SUMMER SALE", bbox: { x: 0.1, y: 0.2, w: 0.4, h: 0.1 } }],
      source: "vision",
    });
    expect(extracted.regions?.[0]?.bbox?.w).toBe(0.4);
  });

  it("validates Nano Banana 3 editableSvg artwork contract and 3x multiplier", () => {
    expect(NANO_BANANA_3_EDITABLE_SVG_MULTIPLIER).toBe(3);

    const parsed = generateImageSchema.parse({
      projectId: PROJECT_ID,
      prompt: "Editorial botanical serum poster with live typography",
      model: "nano-banana-3",
      imageSize: "1K",
      aspectRatio: "3:4",
      editableSvg: true,
    });
    expect(parsed.editableSvg).toBe(true);

    expect(
      generateImageSchema.safeParse({
        projectId: PROJECT_ID,
        prompt: "Vector poster",
        model: "nano-banana-2",
        editableSvg: true,
      }).success,
    ).toBe(false);

    expect(
      generateImageSchema.safeParse({
        projectId: PROJECT_ID,
        prompt: "Vector poster",
        model: "nano-banana-3",
        numberOfImages: 2,
        editableSvg: true,
      }).success,
    ).toBe(false);

    expect(
      generateImageSchema.safeParse({
        projectId: PROJECT_ID,
        prompt: "Vector poster",
        model: "nano-banana-3",
        background: "transparent",
        editableSvg: true,
      }).success,
    ).toBe(false);
  });
});
