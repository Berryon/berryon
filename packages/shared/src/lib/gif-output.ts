/**
 * Animated GIF output contract for GPT Image 2.6 on APIMart.
 *
 * APIMart accepts `output_format: "gif"`, `frame_count` 2-16, and
 * `frame_duration_ms` (10ms steps, minimum 20). GIF is text-to-image only, one
 * animation per request, and the provider tiles the frames into a sprite sheet:
 * each side stays within 3840px, so a single frame edge must not exceed 960px
 * (4 frames per row or column). The whole animation must also fit the provider's
 * total pixel budget (frames × width × height = 655,360-8,294,400 px).
 */
export const GIF_OUTPUT_FORMAT = "gif" as const;

export const GIF_MIN_FRAME_COUNT = 2;
export const GIF_MAX_FRAME_COUNT = 16;
export const GIF_MIN_FRAME_DURATION_MS = 20;
export const GIF_MAX_FRAME_DURATION_MS = 2000;
export const GIF_FRAME_DURATION_STEP_MS = 10;
export const GIF_DEFAULT_FRAME_COUNT = 16;
export const GIF_DEFAULT_FRAME_DURATION_MS = 100;
/** APIMart's default frame count; also the per-block size of the GIF credit rule. */
export const GIF_CREDITS_FRAME_BLOCK = 9;
export const GIF_MAX_FRAME_SIDE = 960;
export const GIF_TOTAL_PIXELS_MIN = 655_360;
export const GIF_TOTAL_PIXELS_MAX = 8_294_400;

export function isValidGifFrameDuration(frameDurationMs: number): boolean {
  return (
    Number.isInteger(frameDurationMs) &&
    frameDurationMs >= GIF_MIN_FRAME_DURATION_MS &&
    frameDurationMs <= GIF_MAX_FRAME_DURATION_MS &&
    frameDurationMs % GIF_FRAME_DURATION_STEP_MS === 0
  );
}

/**
 * Validate concrete per-frame dimensions for a GIF request. Unlike a still image,
 * each frame may be below the single-image minimum as long as the total
 * animation budget passes (the provider evaluates frames × width × height).
 */
export function validateGifFrameDimensions(width: number, height: number): string | null {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    return "GIF frame dimensions must be positive integers";
  }
  if (width % 16 !== 0 || height % 16 !== 0) {
    return "GIF frame dimensions must be multiples of 16";
  }
  if (width > GIF_MAX_FRAME_SIDE || height > GIF_MAX_FRAME_SIDE) {
    return "GIF frame dimensions must not exceed 960px on either edge";
  }
  const ratio = Math.max(width / height, height / width);
  if (ratio > 3) {
    return "GIF frame aspect ratio must be at most 3:1";
  }
  return null;
}

/** Validate `frames × width × height` against the fal animation pixel budget. */
export function validateGifAnimationBudget(input: {
  width: number;
  height: number;
  frameCount: number;
}): string | null {
  const totalPixels = input.width * input.height * input.frameCount;
  if (totalPixels < GIF_TOTAL_PIXELS_MIN) {
    return `Animated GIF needs at least ${GIF_TOTAL_PIXELS_MIN.toLocaleString("en-US")} total pixels (frames × width × height). Increase the size or frame count.`;
  }
  if (totalPixels > GIF_TOTAL_PIXELS_MAX) {
    return `Animated GIF must stay within ${GIF_TOTAL_PIXELS_MAX.toLocaleString("en-US")} total pixels (frames × width × height). Reduce the size or frame count.`;
  }
  return null;
}

/**
 * GIF credits: one block of per-image credits per 9 frames (fal's default frame
 * count). 16 frames => 2 blocks. Kept as a pure rule so pricing stays reviewable.
 */
export function gifCreditsMultiplier(frameCount: number | undefined): number {
  const frames = frameCount ?? GIF_CREDITS_FRAME_BLOCK;
  if (!Number.isInteger(frames) || frames < GIF_MIN_FRAME_COUNT) {
    throw new Error(
      `frameCount must be an integer between ${GIF_MIN_FRAME_COUNT} and ${GIF_MAX_FRAME_COUNT}`,
    );
  }
  if (frames > GIF_MAX_FRAME_COUNT) {
    throw new Error(
      `frameCount must be an integer between ${GIF_MIN_FRAME_COUNT} and ${GIF_MAX_FRAME_COUNT}`,
    );
  }
  return Math.ceil(frames / GIF_CREDITS_FRAME_BLOCK);
}
