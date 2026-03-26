/**
 * Returns the prompt as-is for standalone generation (floating-action-bar, direct generation).
 */
export function enhancePrompt(description: string): string {
  return description;
}

/**
 * Returns the prompt as-is for inpainting.
 */
export function enhanceInpaintPrompt(description: string): string {
  return description;
}
