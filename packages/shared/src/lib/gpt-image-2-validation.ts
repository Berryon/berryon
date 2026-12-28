import type { AspectRatio, ImageSize } from "../schemas/ai-image";

/**
 * Return an i18n key or null. fal GPT Image 2 requires integer dimensions in multiples of 16,
 * a max edge of 3840px, 655,360–8,294,400 total pixels and aspect ratio ≤3:1.
 */
export const GPT_IMAGE_2_DEFAULT_DIMENSIONS_BY_RATIO: Partial<
  Record<AspectRatio, { width: number; height: number }>
> = {
  "1:1": { width: 1024, height: 1024 },
  "3:2": { width: 1536, height: 1024 },
  "2:3": { width: 1024, height: 1536 },
  "4:3": { width: 1280, height: 960 },
  "3:4": { width: 960, height: 1280 },
  "5:4": { width: 1280, height: 1024 },
  "4:5": { width: 1024, height: 1280 },
  "16:9": { width: 1536, height: 864 },
  "9:16": { width: 864, height: 1536 },
  "21:9": { width: 1344, height: 576 },
};

export function getDefaultGptImage2Dimensions(
  aspectRatio: AspectRatio,
): { width: number; height: number } | undefined {
  return GPT_IMAGE_2_DEFAULT_DIMENSIONS_BY_RATIO[aspectRatio];
}

export function selectableImageAspectRatios(model: {
  supportsCustomDimensions?: boolean;
  supportedAspectRatios: readonly AspectRatio[];
}): AspectRatio[] {
  if (!model.supportsCustomDimensions) return [...model.supportedAspectRatios];
  return ["auto", ...(Object.keys(GPT_IMAGE_2_DEFAULT_DIMENSIONS_BY_RATIO) as AspectRatio[])];
}

const TARGET_PIXELS_BY_SIZE: Record<ImageSize, number> = {
  "0.5K": 512 ** 2,
  "1K": 1024 ** 2,
  "2K": 2048 ** 2,
  "3K": 3072 ** 2,
  "4K": 4096 ** 2,
  "8K": 8192 ** 2,
};

// Stay below both the requested billing bucket and the provider resolution tier.
function getPixelBand(imageSize: ImageSize): { min: number; max: number } {
  if (imageSize === "2K") return { min: 2_100_001, max: 2048 ** 2 };
  if (imageSize === "3K" || imageSize === "4K" || imageSize === "8K") {
    return { min: 5_300_001, max: 8_294_400 };
  }
  return { min: 655_360, max: 1024 ** 2 };
}

/** Find the closest legal GPT Image 2 dimensions for a source image's aspect ratio. */
export function getGptImage2ReferenceDimensions(
  sourceWidth: number,
  sourceHeight: number,
  imageSize: ImageSize = "1K",
): { width: number; height: number } {
  if (
    !Number.isFinite(sourceWidth) ||
    !Number.isFinite(sourceHeight) ||
    sourceWidth <= 0 ||
    sourceHeight <= 0
  ) {
    throw new Error("Reference image dimensions must be positive finite numbers");
  }

  const sourceRatio = Math.min(3, Math.max(1 / 3, sourceWidth / sourceHeight));
  const band = getPixelBand(imageSize);
  const targetPixels = Math.min(band.max, Math.max(band.min, TARGET_PIXELS_BY_SIZE[imageSize]));
  let exact: { width: number; height: number; areaError: number } | undefined;
  let approximate:
    | { width: number; height: number; ratioError: number; areaError: number }
    | undefined;

  // ponytail: bounded 16px grid matches the provider; revisit only if it accepts finer increments.
  for (let width = 16; width <= 3840; width += 16) {
    const idealHeight = width / sourceRatio;
    const roundedHeight = Math.round(idealHeight / 16) * 16;
    for (const height of [roundedHeight - 16, roundedHeight, roundedHeight + 16]) {
      if (validateGptImage2Dimensions(width, height)) continue;
      const pixels = width * height;
      if (pixels < band.min || pixels > band.max) continue;
      const areaError = Math.abs(pixels - targetPixels);
      if (width * sourceHeight === height * sourceWidth) {
        if (!exact || areaError < exact.areaError) exact = { width, height, areaError };
        continue;
      }
      const ratioError = Math.abs(Math.log(width / height) - Math.log(sourceRatio));
      if (
        !approximate ||
        ratioError < approximate.ratioError ||
        (ratioError === approximate.ratioError && areaError < approximate.areaError)
      ) {
        approximate = { width, height, ratioError, areaError };
      }
    }
  }

  const best = exact ?? approximate;
  if (!best) throw new Error("No legal GPT Image 2 dimensions match the reference image");
  return { width: best.width, height: best.height };
}

export function validateGptImage2Dimensions(width: number, height: number): string | null {
  if (!Number.isInteger(width) || !Number.isInteger(height)) {
    return "errors.gptImage2.integer";
  }
  if (width <= 0 || height <= 0) {
    return "errors.gptImage2.positive";
  }
  if (width % 16 !== 0 || height % 16 !== 0) {
    return "errors.gptImage2.multipleOf16";
  }
  if (Math.max(width, height) > 3840) {
    return "errors.gptImage2.maxEdge";
  }
  const pixels = width * height;
  if (pixels < 655_360) {
    return "errors.gptImage2.minPixels";
  }
  if (pixels > 8_294_400) {
    return "errors.gptImage2.maxPixels";
  }
  const ratio = Math.max(width, height) / Math.min(width, height);
  if (ratio > 3) {
    return "errors.gptImage2.maxRatio";
  }
  return null;
}
