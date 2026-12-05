import type { GenerationTaskSubmittedAction } from "@repo/shared";

export function getGenerationTaskPlaceholderIndexes(
  action: GenerationTaskSubmittedAction,
): number[] {
  const outputCount = action.mediaType === "image" ? (action.outputCount ?? 1) : 1;
  return Array.from({ length: outputCount }, (_, index) => index);
}
