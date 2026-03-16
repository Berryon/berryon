// Stable quality prefix — placed first to maximize prompt cache hits.
// Applies to all generation modes (text-to-image, edit with references, grid panels).
const QUALITY_PREFIX = [
  "High quality, detailed illustration with cinematic composition and lighting.",
  "Avoid deformed anatomy, extra limbs, distorted faces, text, watermarks, signatures.",
].join(" ");

/**
 * Enhances a standalone prompt (floating-action-bar, direct generation).
 * Adds quality prefix without character/grid context.
 */
export function enhancePrompt(description: string): string {
  return `${QUALITY_PREFIX}\n${description}`;
}

/**
 * Enhances an inpainting prompt.
 * Lighter touch — the model already has the original image as context.
 */
export function enhanceInpaintPrompt(description: string): string {
  return `${QUALITY_PREFIX}\n${description}`;
}
