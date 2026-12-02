export type OAuthErrorKind =
  | "cancelled"
  | "discord_email_unverified"
  | "email_domain_not_allowed"
  | "account_not_linked"
  | "generic";

/** Maps Better Auth / OAuth callback `?error=` values into bounded UI error kinds. */
export function parseOAuthErrorCode(rawError: string | null | undefined): OAuthErrorKind | null {
  const normalized = rawError?.trim();
  if (!normalized) return null;

  switch (normalized.toLowerCase()) {
    case "access_denied":
      return "cancelled";
    case "discord_email_unverified":
      return "discord_email_unverified";
    case "email_domain_not_allowed":
      return "email_domain_not_allowed";
    case "account_not_linked":
      return "account_not_linked";
    default:
      return "generic";
  }
}
