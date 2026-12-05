import { env } from "@/env";
import { authClient } from "@/lib/auth-client";
import { trackAnalyticsEvent } from "../../../marketing/lib/marketing-analytics";
import type { TurnstileWidgetHandle } from "./turnstile-widget";

type Entry = "login" | "marketing_modal";
export function trackLoginTiming(
  event: "google_ready" | "google_navigation" | "discord_navigation" | "otp_sent",
  entry: Entry,
  start: number,
  provider?: "discord" | "google",
) {
  trackAnalyticsEvent(`auth_${event}`, {
    ui_source: entry,
    ...(provider && { provider }),
    duration_ms: Math.round(performance.now() - start),
  });
}

export async function sendLoginOtp(
  widget: TurnstileWidgetHandle | null,
  email: string,
  entry: Entry,
  signal?: AbortSignal,
): Promise<{ error: { code?: string; message?: string } | null }> {
  const start = performance.now();
  let token: string | undefined;
  if (widget) {
    try {
      token = await widget.execute();
    } catch {
      return { error: { code: "TURNSTILE_INVALID" } };
    } finally {
      try {
        widget.reset();
      } catch {
        /* The widget may already be gone. */
      }
    }
    if (!token) return { error: { code: "TURNSTILE_INVALID" } };
  } else if (
    !((import.meta.env.DEV || env.VITE_SELF_HOST_MODE) && !env.VITE_TURNSTILE_SITE_KEY.trim())
  ) {
    return { error: { code: "TURNSTILE_UNAVAILABLE" } };
  }
  signal?.throwIfAborted();
  const result = await authClient.emailOtp.sendVerificationOtp({
    email,
    type: "sign-in",
    fetchOptions: { headers: token ? { "CF-Turnstile-Response": token } : undefined, signal },
  });
  if (!result.error) trackLoginTiming("otp_sent", entry, start);
  return result;
}
