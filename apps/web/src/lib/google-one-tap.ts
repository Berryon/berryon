import { getLoginRedirectTarget } from "@/pages/login-redirect";
import { ROUTES } from "./routes";

interface RedirectLocation {
  pathname?: string;
  search?: string;
  hash?: string;
}

interface GoogleOneTapLocation {
  pathname: string;
  search: string;
  hash: string;
  state: unknown;
}

interface GoogleOneTapPromptState {
  clientId: string;
  devMockSession: boolean;
  hasSession: boolean;
  isPending: boolean;
  pathname: string;
}

const BLOCKED_ONE_TAP_PATHS = new Set(["/oauth-callback"]);

function isLoginRedirectState(state: unknown): state is { from?: RedirectLocation } {
  if (!state || typeof state !== "object") return false;
  return "from" in state;
}

export function shouldPromptGoogleOneTap({
  clientId,
  devMockSession,
  hasSession,
  isPending,
  pathname,
}: GoogleOneTapPromptState): boolean {
  if (!clientId) return false;
  if (devMockSession) return false;
  if (isPending) return false;
  if (hasSession) return false;
  if (BLOCKED_ONE_TAP_PATHS.has(pathname) || pathname.startsWith("/review/")) return false;

  return true;
}

export function getGoogleOneTapCallbackURL(location: GoogleOneTapLocation): string {
  if (location.pathname === ROUTES.LOGIN) {
    const from = isLoginRedirectState(location.state) ? location.state.from : null;
    return getLoginRedirectTarget(from);
  }

  return `${location.pathname}${location.search}${location.hash}`;
}
