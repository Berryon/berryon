import { ROUTES } from "@/lib/routes";

interface RedirectLocation {
  pathname?: string;
  search?: string;
  hash?: string;
}

export function getLoginRedirectTarget(from: RedirectLocation | null | undefined): string {
  if (!from?.pathname) return ROUTES.HOME;
  return `${from.pathname}${from.search ?? ""}${from.hash ?? ""}`;
}
