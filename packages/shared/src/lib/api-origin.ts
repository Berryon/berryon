/** Public web/API pairing. Local Portless routing is configured separately. */
export function getApiOrigin(webOrigin: string): string {
  const url = new URL(webOrigin);
  const hostname = `api.${url.hostname}`;
  url.hostname = hostname;
  if (url.hostname !== hostname || !["http:", "https:"].includes(url.protocol)) {
    throw new Error("API origin requires an HTTP(S) domain");
  }
  return url.origin;
}
