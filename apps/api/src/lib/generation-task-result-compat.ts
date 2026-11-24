import type { GenerationTaskResult } from "@repo/shared";
import { mediaCdnUrl } from "./media-url";

function isValidDimension(value: number | undefined): value is number {
  return Number.isInteger(value) && (value ?? 0) > 0;
}

export function normalizeGenerationTaskResults(
  results: GenerationTaskResult[] | null | undefined,
): GenerationTaskResult[] | null {
  if (!results) return null;

  return results.map(({ width, height, key, coverKey, ...result }) => {
    // Keys are the durable storage form; resolve them at the API boundary so clients keep
    // receiving absolute URLs even after a bucket or domain move.
    const url = key ? mediaCdnUrl(key) : result.url;
    let coverUrl = result.coverUrl;
    if (coverKey) coverUrl = mediaCdnUrl(coverKey);
    else if (result.mediaType === "image") coverUrl = url;
    return {
      ...result,
      url,
      ...(coverUrl ? { coverUrl } : {}),
      ...(key ? { key } : {}),
      ...(coverKey ? { coverKey } : {}),
      ...(isValidDimension(width) ? { width } : {}),
      ...(isValidDimension(height) ? { height } : {}),
    };
  });
}
