import type { SerializedComposerDocument } from "./chat-composer-document";

/**
 * Extract the raw user prompt text from composer content. Reference chips are
 * structural inputs passed separately as referenceImages, so they are excluded
 * from the prompt text (their display label has no meaning for image models).
 */
export function extractGenerationPrompt(content: SerializedComposerDocument["content"]): string {
  return content
    .filter((segment) => segment.type === "text")
    .map((segment) => (segment.type === "text" ? segment.content : ""))
    .join("")
    .trim();
}

/** Ordered reference image URLs matching composer reference chip order. */
export function extractGenerationReferenceUrls(
  references: SerializedComposerDocument["references"],
): string[] {
  return references
    .filter((reference) => reference.uploadState === "ready")
    .map((reference) => reference.uploadedUrl || reference.url)
    .filter(Boolean);
}
