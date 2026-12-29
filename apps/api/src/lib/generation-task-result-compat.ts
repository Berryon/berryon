import type { GenerationTaskResult } from "@repo/shared";
import { mediaCdnUrl, resolveStoredMediaUrl } from "./media-url";

function isValidDimension(value: number | undefined): value is number {
  return Number.isInteger(value) && (value ?? 0) > 0;
}

export function normalizeGenerationTaskResults(
  results: GenerationTaskResult[] | null | undefined,
): GenerationTaskResult[] | null {
  if (!results) return null;

  return results.map(({ width, height, key, coverKey, ...result }) => {
    const url = key ? mediaCdnUrl(key) : resolveStoredMediaUrl(result.url);
    const compositionBaseUrl = result.compositionBaseUrl
      ? resolveStoredMediaUrl(result.compositionBaseUrl)
      : undefined;
    let coverUrl = result.coverUrl ? resolveStoredMediaUrl(result.coverUrl) : undefined;
    if (coverKey) coverUrl = mediaCdnUrl(coverKey);
    else if (result.mediaType === "image") coverUrl = url;
    return {
      ...result,
      url,
      ...(compositionBaseUrl ? { compositionBaseUrl } : {}),
      ...(coverUrl ? { coverUrl } : {}),
      ...(key ? { key } : {}),
      ...(coverKey ? { coverKey } : {}),
      ...(isValidDimension(width) ? { width } : {}),
      ...(isValidDimension(height) ? { height } : {}),
    };
  });
}
