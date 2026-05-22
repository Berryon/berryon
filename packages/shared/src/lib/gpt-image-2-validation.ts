import type { AspectRatio } from "../schemas/ai-image";

/**
 * Validate gpt-image-2 custom W/H dimensions against fal's constraints.
 * Returns an i18n key on failure, null on success.
 *
 * Constraints from fal's GPT Image 2 API docs:
 *   - integer
 *   - multiple of 16
 *   - max edge 3840px
 *   - total pixels 655,360-8,294,400
 *   - aspect ratio <= 3:1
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
