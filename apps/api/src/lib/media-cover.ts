/**
 * Video cover protocol shared by generation, backfill and the API responses.
 *
 * A cover is a WebP still stored next to the video: `<video-key>_cover.webp`. The suffix is
 * appended to the full object key (including any original extension), so it works for both
 * `.../videos/abc.mp4` and extensionless Workflow results `.../generation-results/task/attempt/0`.
 */

export const VIDEO_COVER_SUFFIX = "_cover.webp";
export const VIDEO_COVER_WIDTH = 960;
export const VIDEO_COVER_QUALITY = 80;

const IMAGE_CDN_HOSTS = new Set(["img.berryon.ai", "img.berryon.art"]);
const MEDIA_CDN_HOSTS = new Set(["media.berryon.ai", "media.berryon.art"]);

export type VideoCoverBucket = "berryon-images" | "berryon-medias";

export interface VideoCoverTarget {
  host: string;
  bucket: VideoCoverBucket;
  /** Original object key, decoded for the S3 API. */
  key: string;
  coverKey: string;
  /** Canonical public URL for the cover. */
  coverUrl: string;
}

/** Skip the opening fade/black frames and sample about ten percent into the clip. */
export function videoCoverTimestamp(durationSeconds?: number | null): number {
  if (durationSeconds === undefined || durationSeconds === null) return 0.5;
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0.5;
  const target = Math.min(
    Math.max(0.5, durationSeconds * 0.1),
    Math.max(0.5, durationSeconds - 0.1),
  );
  return Number(target.toFixed(3));
}

function canonicalDomain(bucket: VideoCoverBucket): string {
  if (bucket === "berryon-medias") {
    return process.env.MEDIA_CDN_DOMAIN || "media.berryon.ai";
  }
  return process.env.R2_CDN_DOMAIN || "img.berryon.ai";
}

function decodeKey(pathname: string): string | null {
  const encoded = pathname.replace(/^\/+/, "");
  if (!encoded) return null;
  try {
    return encoded
      .split("/")
      .map((segment) => decodeURIComponent(segment))
      .join("/");
  } catch {
    return null;
  }
}

function encodeKey(key: string): string {
  return key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

/**
 * Map a stored media URL to its object key, R2 bucket and canonical cover URL.
 * Returns null for foreign hosts so callers never write outside Berryon media buckets.
 */
export function videoCoverTarget(url: string): VideoCoverTarget | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;

  const host = parsed.hostname.toLowerCase();
  const bucket = MEDIA_CDN_HOSTS.has(host)
    ? "berryon-medias"
    : IMAGE_CDN_HOSTS.has(host)
      ? "berryon-images"
      : null;
  if (!bucket) return null;

  const key = decodeKey(parsed.pathname);
  if (!key) return null;

  const coverKey = `${key}${VIDEO_COVER_SUFFIX}`;
  return {
    host,
    bucket,
    key,
    coverKey,
    coverUrl: `https://${canonicalDomain(bucket)}/${encodeKey(coverKey)}`,
  };
}
