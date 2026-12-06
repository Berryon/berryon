import { artworkCopySchema, exactTextSchema, type TextBlock } from "@repo/shared";
import { z } from "zod";

export const exactTextInputSchema = z.union([
  z.strictObject({ blocks: exactTextSchema, keepArtwork: z.boolean().optional() }),
  z.strictObject({ replace: z.strictObject({ from: artworkCopySchema, to: artworkCopySchema }) }),
]);

export function resolveTextBlocks(
  input: z.infer<typeof exactTextInputSchema> | undefined,
  previous?: TextBlock[],
) {
  if (!input) return previous;
  if ("blocks" in input) return input.blocks;
  const { from, to } = input.replace;
  if (previous?.filter((block) => block.text === from).length !== 1) {
    throw new Error("Choose a unique existing text block by its exact copy, or supply all blocks.");
  }
  return previous.map((block) => (block.text === from ? { ...block, text: to } : block));
}

export function reserveTextSpace(blocks: TextBlock[]) {
  const positions = blocks.map(
    (block) =>
      `${block.anchor} (up to ${Math.round(block.maxWidthFraction * 100)}% of artwork width)`,
  );
  return `Leave uninterrupted clear space at ${positions.join(", ")} for lettering added after generation. Render the artwork without titles, prices, captions or placeholder text in these areas.`;
}
