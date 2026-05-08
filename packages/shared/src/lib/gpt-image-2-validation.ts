/**
 * Validate gpt-image-2 custom W/H dimensions against fal's constraints.
 * Returns an i18n key on failure, null on success.
 *
 * Constraints (from https://fal.ai/models/openai/gpt-image-2/llms.txt):
 *   - integer
 *   - multiple of 16
 *   - max edge 3840px
 *   - total pixels 655,360–8,294,400
 *   - aspect ratio ≤ 3:1
 */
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
