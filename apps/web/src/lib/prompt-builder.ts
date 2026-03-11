import type { CardCharacter } from "@/lib/shapes/storyboard-card/storyboard-card-types";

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

export function buildStoryboardPrompt(params: BuildPromptParams): BuildPromptResult {
  const { description, characters, gridCols, gridRows } = params;
  const parts: string[] = [];
  const referenceImages: string[] = [];

  // Character block
  if (characters.length > 0) {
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
      `Generate a ${gridCols}×${gridRows} grid panel layout image with ${totalPanels} panels.`,
    );
  }

  // Scene description
  parts.push(description);

  return {
    prompt: parts.join("\n"),
    referenceImages,
  };
}
