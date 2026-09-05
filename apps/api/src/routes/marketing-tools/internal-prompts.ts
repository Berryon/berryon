const AUTOMATIC_WATERMARK_PROMPT_SLUG = "automatic-watermark-cleanup";
const MINIMALIST_CUT_PAPER_PROMPT_SLUG = "photo-to-minimalist-cut-paper-collage";
const CLUMSY_SCRIBBLE_PROMPT_SLUG = "clumsy-scribble-ms-paint-redraw";
const VINTAGE_POSTER_PROMPT_SLUG = "photo-to-vintage-poster";

const automaticWatermarkCleanupPrompt =
  "Use the uploaded image as the only source. First identify removable watermark overlays that the user owns or has permission to edit, including repeated diagonal internal anti-leak text, operator email or timestamp overlays, AI-generated corner labels, platform-generated AI badges, preview-only proof marks, client-proof stamps, draft labels, or other temporary review overlays. Remove only those removable overlays. Reconstruct the covered pixels naturally so the result matches the original scene, background, UI, chart, texture, lighting, product geometry, shadows, faces, and surrounding color. Preserve the original crop, composition, aspect ratio, subject identity, product packaging, legitimate brand marks, copyright notices, creator signatures, stock-photo marks, owned product labels, and all intentional text. If an area is ambiguous, preserve it rather than deleting it. Do not invent new content, new labels, or redesigned details.";

const minimalistCutPaperPrompt =
  "Use the uploaded photo as the only source content. Identify only 2 to 4 semantic anchors that make it immediately recognizable, remove all secondary scenery, and rebuild those anchors as a sparse minimalist deconstructed cut-paper collage on warm off-white fibrous paper. Reduce the complete scene to roughly 5 to 9 main flat paper or dry-brush color blocks, plus only the few fine lines needed for recognition. Use matte paper color, dry-brush ink, subtle screen-print grain, imperfect edges, and a restrained palette sampled from the source. Keep the complete composition within the lower half of the canvas and no wider than 55 percent of the page, leaving at least 70 percent calm negative space. Preserve recognition through silhouette, relative scale, placement, and one distinctive structural or color detail. Do not retain photographic fragments, recreate the full background, add tape, stickers, scrapbook clutter, dense layering, realistic depth, 3D shadows, gradients, glossy vector surfaces, borders, frames, readable text, logos, watermarks, or a before-and-after layout.";

const clumsyScribblePrompt =
  "Redraw the uploaded image in the most clumsy, scribbly, and deliberately amateur way possible. Use a white background and make it look drawn in an old computer painting program with a mouse. Keep the subject vaguely recognizable while using shaky pixel-like lines, awkward proportions, crude flat fills, and an intentionally low-effort finish. Do not polish the result into clean line art or professional illustration.";

const vintagePosterPrompt =
  "Transform the uploaded photo into a mid-century vintage print poster. Preserve the main subject, recognizable arrangement, and important identity details. Rebuild the image with a limited ink palette, bold graphic shapes, coarse halftone dots, slightly uneven ink coverage, subtle registration shift, and warm uncoated paper. Avoid glossy 3D rendering, fake brand marks, excessive distressing, generic AI illustration, and invented text.";

const internalToolPrompts = {
  "ai-watermark-remover": {
    aspectRatio: "4:3",
    model: "gpt-image-2",
    prompt: automaticWatermarkCleanupPrompt,
    promptSlug: AUTOMATIC_WATERMARK_PROMPT_SLUG,
  },
  "cut-paper-collage-maker": {
    aspectRatio: "4:5",
    model: "gpt-image-2",
    prompt: minimalistCutPaperPrompt,
    promptSlug: MINIMALIST_CUT_PAPER_PROMPT_SLUG,
  },
  "clumsy-scribble-generator": {
    aspectRatio: "1:1",
    model: "gpt-image-2",
    prompt: clumsyScribblePrompt,
    promptSlug: CLUMSY_SCRIBBLE_PROMPT_SLUG,
  },
  "ai-vintage-poster-maker": {
    aspectRatio: "4:5",
    model: "gpt-image-2",
    prompt: vintagePosterPrompt,
    promptSlug: VINTAGE_POSTER_PROMPT_SLUG,
  },
} as const;

export function buildInternalMarketingToolPrompt({
  promptSlug,
  toolSlug,
}: {
  promptSlug?: string;
  toolSlug: string;
}) {
  const internalPrompt = internalToolPrompts[toolSlug as keyof typeof internalToolPrompts];
  if (!internalPrompt) return undefined;
  if (promptSlug && promptSlug !== internalPrompt.promptSlug) return null;
  return internalPrompt;
}
