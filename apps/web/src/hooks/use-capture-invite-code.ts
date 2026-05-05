import { api } from "@/lib/api";
import { useEffect } from "react";

/**
 * Reads `?ref=CODE` from the current URL, stores it server-side as registration
 * attribution, and strips the param from the URL so it doesn't leak into later
 * navigation.
 *
 * Mount once at the app root. Runs once per full page load — invite links are
 * opened fresh from outside the app, so router-driven navigation doesn't need
 * re-capture. If this assumption changes, add a `useLocation()` dependency.
 */
export function useCaptureInviteCode() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    if (!ref) return;

    // Basic sanity: referral codes are 8 chars (see referral-service).
    if (ref.length < 4 || ref.length > 16) return;

    void api.api.referral.capture
      .$post({ json: { code: ref } })
      .catch((err) => console.warn("[referral] capture failed", { code: ref, err }));

    // Strip ?ref= from the URL without triggering navigation.
    params.delete("ref");
    const newSearch = params.toString();
    const newUrl =
      window.location.pathname + (newSearch ? `?${newSearch}` : "") + window.location.hash;
    window.history.replaceState({}, "", newUrl);
  }, []);
}
