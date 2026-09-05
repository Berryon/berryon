export const SITE_BASE_URL = "https://berryon.art";

export function appUrl(path = "/") {
  return path === "/" ? "/app" : `/app${path}`;
}

export function siteUrl(path = "/") {
  return new URL(path, SITE_BASE_URL).toString();
}
