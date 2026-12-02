import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { parseOAuthErrorCode } from "@/lib/oauth-error";

/**
 * OAuth popup callback handler.
 * Runs inside the OAuth popup window after authentication succeeds or fails,
 * forwards the result to the opener window via postMessage, and closes itself.
 */
export function OAuthCallbackPage() {
  const { t } = useTranslation("auth");
  const [failed] = useState(() => {
    if (typeof window === "undefined") return false;
    return Boolean(new URLSearchParams(window.location.search).get("error")?.trim());
  });

  useEffect(() => {
    const error = new URLSearchParams(window.location.search).get("error")?.trim();
    if (window.opener) {
      if (error) {
        window.opener.postMessage(
          {
            type: "oauth-callback",
            success: false,
            error: parseOAuthErrorCode(error) === "generic" ? "generic" : error,
          },
          window.location.origin,
        );
      } else {
        window.opener.postMessage(
          { type: "oauth-callback", success: true },
          window.location.origin,
        );
      }
    }
    setTimeout(() => window.close(), 100);
  }, []);

  return (
    <div className="flex h-screen items-center justify-center bg-background text-foreground">
      <p>{failed ? t("oauthCallbackFailed") : t("oauthCallbackSuccess")}</p>
    </div>
  );
}
