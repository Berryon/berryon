import type { CardCharacter } from "@/lib/shapes/storyboard-card/storyboard-card-types";

// Stable quality prefix — placed first to maximize prompt cache hits.
// Applies to all generation modes (text-to-image, edit with references, grid panels).
const QUALITY_PREFIX = [
  "High quality, detailed illustration with cinematic composition and lighting.",
  "Avoid deformed anatomy, extra limbs, distorted faces, text, watermarks, signatures.",
].join(" ");

// Additional instructions when character reference images are provided
const CHARACTER_CONSISTENCY_INSTRUCTION =
  "Strictly maintain each character's facial features, hairstyle, clothing, and body proportions from the reference images.";

// Additional instructions for grid/panel layouts
const GRID_LAYOUT_INSTRUCTION =
  "Each panel clearly separated with consistent art style across all panels.";

interface BuildPromptParams {
  description: string;
  characters: CardCharacter[];
  gridCols: number;
  gridRows: number;
}

interface BuildPromptResult {
  prompt: string;
  referenceImages: string[];
}

/**
 * Assembles a full generation prompt from user description + injected context.
 * The user only sees and edits the scene description; everything else is transparent.
 *
 * Prompt structure (order matters for prompt cache):
 * 1. Quality prefix (stable, cacheable)
 * 2. Character block (if characters associated)
 * 3. Grid block (if multi-panel)
 * 4. Scene description (user input)
 */
export function buildStoryboardPrompt(params: BuildPromptParams): BuildPromptResult {
  const { description, characters, gridCols, gridRows } = params;
  const parts: string[] = [QUALITY_PREFIX];
  const referenceImages: string[] = [];

  // Character block
  if (characters.length > 0) {
    parts.push(CHARACTER_CONSISTENCY_INSTRUCTION);
    parts.push("Reference characters in the provided images.");
    characters.forEach((char, i) => {
      const desc = char.description?.trim();
      parts.push(`Character ${i + 1}: ${char.name}${desc ? ` - ${desc}` : ""}`);
      referenceImages.push(...char.referenceUrls.filter(Boolean));
    });
  }

  // Grid block
  if (gridCols > 1 || gridRows > 1) {
    const totalPanels = gridCols * gridRows;
    parts.push(
      `Generate a ${gridCols}×${gridRows} grid panel layout image with ${totalPanels} panels. ${GRID_LAYOUT_INSTRUCTION}`,
    );
  }

  // Scene description
  parts.push(description);

  return {
    prompt: parts.join("\n"),
    referenceImages,
  };
}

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
