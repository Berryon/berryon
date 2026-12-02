import { authClient } from "@/lib/auth-client";
import { trackAnalyticsEvent } from "../../../marketing/lib/marketing-analytics";
import type { TurnstileWidgetHandle } from "./turnstile-widget";

type Entry = "login" | "marketing_modal";
export function trackLoginTiming(
  event: "google_ready" | "google_navigation" | "otp_sent",
  entry: Entry,
  start: number,
) {
  trackAnalyticsEvent(`auth_${event}`, {
    ui_source: entry,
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
  if (!widget) return { error: { code: "TURNSTILE_UNAVAILABLE" } };
  let token: string;
  try {
    token = await widget.execute();
  } catch {
    return { error: { code: "TURNSTILE_INVALID" } };
  } finally {
    widget.reset();
  }
  signal?.throwIfAborted();
  if (!token) return { error: { code: "TURNSTILE_INVALID" } };
  const result = await authClient.emailOtp.sendVerificationOtp({
    email,
    type: "sign-in",
    fetchOptions: { headers: { "CF-Turnstile-Response": token }, signal },
  });
  if (!result.error) trackLoginTiming("otp_sent", entry, start);
  return result;
}
