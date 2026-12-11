import { z } from "zod";
import { layerBoundingBoxSchema } from "./decompose-image";
import { mediaReferenceSchema } from "./media-reference";

export const extractImageTextSchema = z.strictObject({
  imageUrl: mediaReferenceSchema,
  locale: z.string().trim().max(32).optional(),
});

export const extractedTextRegionSchema = z.strictObject({
  text: z.string().trim().min(1).max(200),
  bbox: layerBoundingBoxSchema.optional(),
});

export type ExtractedTextRegion = z.infer<typeof extractedTextRegionSchema>;

export const extractImageTextResponseSchema = z.strictObject({
  lines: z.array(z.string().trim().min(1).max(200)).max(24),
  regions: z.array(extractedTextRegionSchema).max(24).optional(),
  source: z.enum(["vision", "ocr", "fallback"]),
});

export type ExtractImageTextRequest = z.infer<typeof extractImageTextSchema>;
export type ExtractImageTextResponse = z.infer<typeof extractImageTextResponseSchema>;

export interface TextLineEdit {
  original: string;
  replacement: string;
}

export function buildEditTextInstructionPrompt(edits: readonly TextLineEdit[]): string {
  const clauses: string[] = [];
  for (const edit of edits) {
    const original = edit.original.trim();
    const replacement = edit.replacement.trim();
    if (original === replacement) continue;
    if (!original) clauses.push(`add the visible text ${JSON.stringify(replacement)}`);
    else if (!replacement)
      clauses.push(
        `remove the visible text ${JSON.stringify(original)} cleanly while reconstructing the underlying surface`,
      );
    else
      clauses.push(
        `replace the visible text ${JSON.stringify(original)} with ${JSON.stringify(replacement)}`,
      );
  }
  if (!clauses.length) return "";
  return `Keep the exact original composition, product/subject identity, background, lighting, colors, perspective, and typography style unchanged. Only update the visible text in the image: ${clauses.join("; ")}. Render the updated text crisply with matching font style, scale, and alignment, with no added quotation marks or artifacts.`;
}
