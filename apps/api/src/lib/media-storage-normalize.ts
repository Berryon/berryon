import { isMediaKey, mediaKeyFromUrl } from "@repo/shared";
import { mediaCdnUrl, resolveStoredMediaUrl } from "./media-url";
import { isSelfHostMode } from "./self-host-mode";

/**
 * Canvas and Flow documents are JSON snapshots written by the browser. They contain media in a
 * handful of known string fields (`props.src`, `media.url`, `results[].url`, ...). Store the
 * durable object key there and resolve it back to an absolute URL on read, so a domain or bucket
 * move never requires rewriting project documents.
 */
const MEDIA_STRING_KEYS = new Set([
  "src",
  "url",
  "urls",
  "coverUrl",
  "previewUrl",
  "thumbnailUrl",
  "r2Url",
  "thumbnailR2Url",
  "imageUrl",
  "videoUrl",
  "mediaUrl",
  "posterUrl",
  "referenceImages",
  "startImage",
  "endImage",
  "referenceVideos",
  "referenceAudios",
  "voiceoverUrl",
  "musicUrl",
  "imageData",
  "maskData",
  "imageUrls",
  "videoUrls",
]);

function transform(value: unknown, key: string | null, mapper: (value: string) => string): unknown {
  if (typeof value === "string") {
    return key !== null && MEDIA_STRING_KEYS.has(key) ? mapper(value) : value;
  }
  if (Array.isArray(value)) return value.map((item) => transform(item, key, mapper));
  if (value && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [childKey, childValue] of Object.entries(value)) {
      output[childKey] = transform(childValue, childKey, mapper);
    }
    return output;
  }
  return value;
}

/** Convert absolute Berryon media URLs in known media fields to durable object keys. */
export function storeMediaKeys<T>(document: T): T {
  return transform(document, null, (value) => {
    const key = mediaKeyFromUrl(value);
    // Only store what resolve can turn back into a URL, so an unexpected path stays readable.
    return key && isMediaKey(key) ? key : value;
  }) as T;
}

/** Convert durable media keys in known media fields back to absolute URLs for clients. */
export function resolveMediaKeys<T>(document: T): T {
  const desktop = process.env.DESKTOP_MODE === "true" && isSelfHostMode();
  return transform(document, null, (value) =>
    isMediaKey(value) ? mediaCdnUrl(value) : desktop ? resolveStoredMediaUrl(value) : value,
  ) as T;
}
