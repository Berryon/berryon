import { useEffect } from "react";
import { useSession } from "@/lib/auth-client";
import { trackNewAccountSignUp } from "@/lib/product-analytics";

/**
 * Reports `sign_up` for the first account a browser signs into. Mounted once in
 * the root layout so every entry point (email OTP, Google OAuth, the marketing
 * auth modal, the OAuth popup) is covered by the same session state.
 */
export function AccountSignUpAnalytics() {
  const { data: session, isPending, error } = useSession();
  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (isPending || error || !userId) return;
    trackNewAccountSignUp(userId);
  }, [error, isPending, userId]);

  return null;
}
