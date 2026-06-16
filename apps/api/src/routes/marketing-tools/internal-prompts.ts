const AUTOMATIC_WATERMARK_PROMPT_SLUG = "automatic-watermark-cleanup";

const automaticWatermarkCleanupPrompt =
  "Use the uploaded image as the only source. First identify removable watermark overlays that the user owns or has permission to edit, including repeated diagonal internal anti-leak text, operator email or timestamp overlays, AI-generated corner labels, platform-generated AI badges, preview-only proof marks, client-proof stamps, draft labels, or other temporary review overlays. Remove only those removable overlays. Reconstruct the covered pixels naturally so the result matches the original scene, background, UI, chart, texture, lighting, product geometry, shadows, faces, and surrounding color. Preserve the original crop, composition, aspect ratio, subject identity, product packaging, legitimate brand marks, copyright notices, creator signatures, stock-photo marks, owned product labels, and all intentional text. If an area is ambiguous, preserve it rather than deleting it. Do not invent new content, new labels, or redesigned details.";

export function buildInternalMarketingToolPrompt({
  promptSlug,
  toolSlug,
}: {
  promptSlug?: string;
  toolSlug: string;
}) {
  if (toolSlug !== "ai-watermark-remover") return undefined;
  const resolvedSlug = promptSlug || AUTOMATIC_WATERMARK_PROMPT_SLUG;
  if (resolvedSlug !== AUTOMATIC_WATERMARK_PROMPT_SLUG) return null;

  return {
    aspectRatio: "4:3" as const,
    model: "gpt-image-2" as const,
    prompt: automaticWatermarkCleanupPrompt,
    promptSlug: resolvedSlug,
  };
}
