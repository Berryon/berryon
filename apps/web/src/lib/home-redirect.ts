export const MARKETING_HOME_OPT_OUT_PARAM = "marketing";

/**
 * Redirects returning signed-in users from the public marketing home (`/`)
 * straight to `/app`, while keeping crawlers, signed-out visitors, and
 * explicit `/?marketing=1` opt-outs on the public page.
 */
export function shouldRedirectSignedInMarketingHome({
  hasRealSession,
  isPending,
  search,
}: {
  hasRealSession: boolean;
  isPending: boolean;
  search: string;
}): boolean {
  if (isPending || !hasRealSession) return false;
  return new URLSearchParams(search).get(MARKETING_HOME_OPT_OUT_PARAM) !== "1";
}
