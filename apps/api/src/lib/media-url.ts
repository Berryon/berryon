import { MEDIA_CANONICAL_CDN_HOST, MEDIA_CONSOLIDATED_BUCKET } from "@repo/shared";

/**
 * Absolute URL for a stored media key. This is the only place the CDN host or S3 public URL is
 * applied on the API side; switching domains is an environment change, not a data migration.
 */
export function mediaCdnUrl(key: string): string {
  const s3PublicUrl = process.env.S3_PUBLIC_URL?.trim();
  if (s3PublicUrl) {
    const base = s3PublicUrl.replace(/\/+$/, "");
    const cleanKey = key.replace(/^\/+/, "");
    if (process.env.S3_FORCE_PATH_STYLE === "true") {
      const bucketName =
        process.env.S3_BUCKET_NAME?.trim() ||
        process.env.R2_BUCKET?.trim() ||
        MEDIA_CONSOLIDATED_BUCKET;
      return `${base}/${bucketName}/${cleanKey}`;
    }
    return `${base}/${cleanKey}`;
  }
  const domain = process.env.R2_CDN_DOMAIN || MEDIA_CANONICAL_CDN_HOST;
  return `https://${domain}/${key}`;
}

export function resolveStoredMediaUrl(rawUrl: string): string {
  const s3PublicUrl = process.env.S3_PUBLIC_URL?.trim();
  if (!s3PublicUrl || !rawUrl) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    if (
      (parsed.hostname === "127.0.0.1" ||
        parsed.hostname === "localhost" ||
        parsed.hostname === "[::1]") &&
      parsed.pathname.startsWith("/media/")
    ) {
      const target = new URL(s3PublicUrl);
      parsed.protocol = target.protocol;
      parsed.host = target.host;
      return parsed.toString();
    }
  } catch {
    return rawUrl;
  }
  return rawUrl;
}
