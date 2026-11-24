import {
  type MediaBucket,
  mediaBucketForHost,
  VIDEO_COVER_QUALITY,
  VIDEO_COVER_WIDTH,
  videoCoverKey,
  videoCoverTimestamp,
} from "@repo/shared/media-location";

/**
 * Video cover protocol shared by generation, backfill and the API responses.
 *
 * A cover is a WebP still stored next to the video: `<video-key>_cover.webp`. The suffix is
 * appended to the full object key (including any original extension), so it works for both
 * `.../videos/abc.mp4` and extensionless Workflow results `.../generation-results/task/attempt/0`.
 */

export { VIDEO_COVER_QUALITY, VIDEO_COVER_WIDTH, videoCoverTimestamp };

export type VideoCoverBucket = MediaBucket;

export interface VideoCoverTarget {
  host: string;
  bucket: VideoCoverBucket;
  /** Original object key, decoded for the S3 API. */
  key: string;
  coverKey: string;
  /** Canonical public URL for the cover. */
  coverUrl: string;
}

function canonicalDomain(host: string): string {
  // Both host families serve the consolidated bucket; keep the cover on the source host family
  // so stored URLs and cache keys do not flip hosts during the migration.
  if (host.startsWith("media.")) {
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
  const bucket = mediaBucketForHost(host);
  if (!bucket) return null;

  const key = decodeKey(parsed.pathname);
  if (!key) return null;

  const coverKey = videoCoverKey(key);
  return {
    host,
    bucket,
    key,
    coverKey,
    coverUrl: `https://${canonicalDomain(host)}/${encodeKey(coverKey)}`,
  };
}
