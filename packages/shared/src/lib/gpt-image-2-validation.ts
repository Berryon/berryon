/**
 * Validate gpt-image-2 custom W/H dimensions before sending to fal.
 * Returns an i18n key on failure, null on success.
 *
 * Constraints enforced locally for GPT Image 2 custom sizes.
 *
 * fal's docs mention total-pixel and aspect-ratio limits, but the model
 * console currently accepts narrower/smaller sizes such as 992x128. Keep
 * local validation limited to basic shape constraints that should not require
 * provider inference.
 *
 *   - integer
 *   - multiple of 16
 *   - max edge 3840px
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
  return null;
}
