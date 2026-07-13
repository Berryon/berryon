import type { GenerationTaskResult } from "@repo/shared";

function isValidDimension(value: number | undefined): value is number {
  return Number.isInteger(value) && (value ?? 0) > 0;
}

export function normalizeGenerationTaskResults(
  results: GenerationTaskResult[] | null | undefined,
): GenerationTaskResult[] | null {
  if (!results) return null;

  return results.map(({ width, height, ...result }) => ({
    ...result,
    ...(isValidDimension(width) ? { width } : {}),
    ...(isValidDimension(height) ? { height } : {}),
  }));
}
