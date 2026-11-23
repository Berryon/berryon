/**
 * Single source of truth for Berryon media locations.
 *
 * User media lives on two logical CDNs: uploads/published work on the image host and Workflow
 * results on the media host. `.art` hostnames remain valid aliases for stored legacy URLs. The
 * mapping to R2 buckets is shared by the API, the media container and operator scripts so a
 * bucket consolidation only changes this module.
 */

export const MEDIA_IMAGE_CDN_HOSTS = ["img.berryon.ai", "img.berryon.art"] as const;
export const MEDIA_RESULT_CDN_HOSTS = ["media.berryon.ai", "media.berryon.art"] as const;

export const MEDIA_CDN_HOSTS = [...MEDIA_IMAGE_CDN_HOSTS, ...MEDIA_RESULT_CDN_HOSTS] as const;

export type MediaCdnHost = (typeof MEDIA_CDN_HOSTS)[number];
export type MediaBucket = "berryon-images" | "berryon-medias";

export const VIDEO_COVER_SUFFIX = "_cover.webp";
export const VIDEO_COVER_WIDTH = 960;
export const VIDEO_COVER_QUALITY = 80;

function normalizeHost(hostname: string): string {
  return hostname.toLowerCase().replace(/\.$/, "");
}

export function isMediaCdnHost(hostname: string): boolean {
  return (MEDIA_CDN_HOSTS as readonly string[]).includes(normalizeHost(hostname));
}

/** Which R2 bucket stores the object behind a media host, or null for foreign hosts. */
export function mediaBucketForHost(hostname: string): MediaBucket | null {
  const host = normalizeHost(hostname);
  if ((MEDIA_RESULT_CDN_HOSTS as readonly string[]).includes(host)) return "berryon-medias";
  if ((MEDIA_IMAGE_CDN_HOSTS as readonly string[]).includes(host)) return "berryon-images";
  return null;
}

/** Covers are stored next to the source object: `<original-key>_cover.webp`. */
export function videoCoverKey(key: string): string {
  return `${key}${VIDEO_COVER_SUFFIX}`;
}

/**
 * Skip opening fade/black frames and sample about ten percent into the clip.
 * Falls back to the half-second frame for unknown or short durations.
 */
export function videoCoverTimestamp(durationSeconds?: number | null): number {
  if (durationSeconds === undefined || durationSeconds === null) return 0.5;
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0.5;
  const target = Math.min(
    Math.max(0.5, durationSeconds * 0.1),
    Math.max(0.5, durationSeconds - 0.1),
  );
  return Number(target.toFixed(3));
}
