import { ROUTES } from "@/lib/routes";

interface RedirectLocation {
  pathname?: string;
  search?: string;
  hash?: string;
}

export function getLoginRedirectTarget(
  from: RedirectLocation | null | undefined,
  search = "",
): string {
  const path = from?.pathname
    ? `${from.pathname}${from.search ?? ""}${from.hash ?? ""}`
    : new URLSearchParams(search).get("returnTo");
  if (!path?.startsWith("/") || path.startsWith("//")) return ROUTES.HOME;
  const base = "https://berryon.invalid";
  let url: URL;
  try {
    url = new URL(path, base);
  } catch {
    return ROUTES.HOME;
  }
  if (url.origin !== base || url.pathname.startsWith("//")) return ROUTES.HOME;
  return `${url.pathname}${url.search}${url.hash}`;
}
