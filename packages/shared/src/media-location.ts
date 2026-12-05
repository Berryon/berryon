/**
 * Single source of truth for Berryon media locations.
 *
 * User media lives on two logical CDNs: uploads/published work on the image host and Workflow
 * results on the media host. `.art` hostnames remain valid aliases for stored legacy URLs.
 *
 * Both host families now resolve to the consolidated `berryon-images` bucket; `media.berryon.ai`
 * and `media.berryon.art` are custom-domain aliases on that bucket. `berryon-medias` is retained
 * only for the migration/rollback window.
 */

/**
 * Canonical public media host. Every new URL is built here; the other hosts stay readable aliases
 * so stored legacy URLs keep working without a rewrite.
 */
export const MEDIA_CANONICAL_CDN_HOST = "cdn.berryon.ai" as const;

export const MEDIA_IMAGE_CDN_HOSTS = [
  MEDIA_CANONICAL_CDN_HOST,
  "img.berryon.ai",
  "img.berryon.art",
] as const;
export const MEDIA_RESULT_CDN_HOSTS = ["media.berryon.ai", "media.berryon.art"] as const;

export const MEDIA_CDN_HOSTS = [...MEDIA_IMAGE_CDN_HOSTS, ...MEDIA_RESULT_CDN_HOSTS] as const;

export type MediaCdnHost = (typeof MEDIA_CDN_HOSTS)[number];

/** Consolidated bucket for every media host; `berryon-medias` is rollback-only. */
export const MEDIA_CONSOLIDATED_BUCKET = "berryon-images" as const;

export type MediaBucket = typeof MEDIA_CONSOLIDATED_BUCKET | "berryon-medias";

export const VIDEO_COVER_SUFFIX = "_cover.webp";
export const VIDEO_COVER_WIDTH = 960;
export const VIDEO_COVER_QUALITY = 80;

function normalizeHost(hostname: string): string {
  return hostname.toLowerCase().replace(/\.$/, "");
}

function readOptionalEnv(name: string): string | undefined {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  const value = proc?.env?.[name]?.trim();
  return value ? value : undefined;
}

function getConfiguredMediaOrigins(): Array<{ hostname: string; basePath: string }> {
  const origins: Array<{ hostname: string; basePath: string }> = [];
  for (const envName of ["S3_PUBLIC_URL", "PUBLIC_MEDIA_ORIGIN"] as const) {
    const raw = readOptionalEnv(envName);
    if (!raw) continue;
    try {
      const parsed = new URL(raw);
      origins.push({
        hostname: normalizeHost(parsed.hostname),
        basePath: parsed.pathname.replace(/^\/+|\/+$/g, ""),
      });
    } catch {
      // Ignore invalid optional media origin URLs.
    }
  }
  const cdnDomain = readOptionalEnv("R2_CDN_DOMAIN");
  if (cdnDomain) {
    origins.push({ hostname: normalizeHost(cdnDomain), basePath: "" });
  }
  return origins;
}

export function isMediaCdnHost(hostname: string): boolean {
  const normalized = normalizeHost(hostname);
  if ((MEDIA_CDN_HOSTS as readonly string[]).includes(normalized)) return true;
  return getConfiguredMediaOrigins().some((origin) => origin.hostname === normalized);
}

/** Uploads and published work live on the image host family. */
export function isImageCdnHost(hostname: string): boolean {
  return (MEDIA_IMAGE_CDN_HOSTS as readonly string[]).includes(normalizeHost(hostname));
}

/** Which R2 bucket stores the object behind a media host, or null for foreign hosts. */
export function mediaBucketForHost(hostname: string): MediaBucket | null {
  return isMediaCdnHost(hostname) ? MEDIA_CONSOLIDATED_BUCKET : null;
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

const MEDIA_KEY_PREFIXES = [
  "projects/",
  "assets/",
  "users/",
  "explore/",
  "generation-results/",
  "generation-prepared/",
  "generation-inputs/",
  "marketing/",
  "showcase/",
  "brand-fonts/",
] as const;

/**
 * Extract the durable object key from a Berryon media URL. Query strings and fragments are not
 * object keys, so those URLs stay absolute (the caller keeps them unchanged).
 */
export function mediaKeyFromUrl(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const normalizedHost = normalizeHost(url.hostname);
  if (!isMediaCdnHost(normalizedHost)) return null;
  if (url.search || url.hash) return null;
  const encoded = url.pathname.replace(/^\/+/, "");
  if (!encoded) return null;
  try {
    let decoded = encoded
      .split("/")
      .map((segment) => decodeURIComponent(segment))
      .join("/");
    if (!(MEDIA_CDN_HOSTS as readonly string[]).includes(normalizedHost)) {
      const matchingOrigins = getConfiguredMediaOrigins().filter(
        (origin) => origin.hostname === normalizedHost,
      );
      const matchedOrigin = matchingOrigins.find((origin) => {
        if (!origin.basePath) return true;
        return (
          encoded.startsWith(`${origin.basePath}/`) && decoded.startsWith(`${origin.basePath}/`)
        );
      });
      if (!matchedOrigin) return null;
      if (matchedOrigin.basePath) {
        decoded = decoded.slice(matchedOrigin.basePath.length + 1);
      }
      if (readOptionalEnv("S3_FORCE_PATH_STYLE") === "true") {
        const bucket =
          readOptionalEnv("S3_BUCKET_NAME") ||
          readOptionalEnv("R2_BUCKET") ||
          MEDIA_CONSOLIDATED_BUCKET;
        if (decoded === bucket) return null;
        if (decoded.startsWith(`${bucket}/`)) {
          decoded = decoded.slice(bucket.length + 1);
        }
      }
    }
    return decoded || null;
  } catch {
    return null;
  }
}

/** Whether a bare string looks like a stored Berryon media key (no scheme, known prefix). */
export function isMediaKey(value: string): boolean {
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return false;
  if (!MEDIA_KEY_PREFIXES.some((prefix) => value.startsWith(prefix))) return false;
  return value.length > 0 && !/\s/.test(value);
}
