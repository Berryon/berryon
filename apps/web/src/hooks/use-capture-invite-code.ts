import { savePendingInviteCode } from "@/lib/pending-invite-code";
import { useEffect } from "react";

/**
 * Reads `?ref=CODE` from the current URL, persists it to localStorage with TTL,
 * and strips the param from the URL so it doesn't leak into later navigation.
 *
 * Mount once at the app root. Runs on every location change.
 */
export function useCaptureInviteCode() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    if (!ref) return;

    // Basic sanity: referral codes are 8 chars (see referral-service).
    if (ref.length < 4 || ref.length > 16) return;

    savePendingInviteCode(ref);

    // Strip ?ref= from the URL without triggering navigation.
    params.delete("ref");
    const newSearch = params.toString();
    const newUrl =
      window.location.pathname + (newSearch ? `?${newSearch}` : "") + window.location.hash;
    window.history.replaceState({}, "", newUrl);
  }, []);
}
