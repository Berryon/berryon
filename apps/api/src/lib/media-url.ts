/**
 * Absolute URL for a stored media key. This is the only place the CDN host is applied on the API
 * side; switching domains is an environment change, not a data migration.
 */
export function mediaCdnUrl(key: string): string {
  const domain = process.env.R2_CDN_DOMAIN || "img.berryon.ai";
  return `https://${domain}/${key}`;
}
