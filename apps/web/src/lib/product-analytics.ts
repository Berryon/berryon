import type { GenerationTaskSummary } from "@repo/shared";
import { trackAnalyticsEvent } from "../../marketing/lib/marketing-analytics";

/**
 * Product events for the app. `GoogleAnalytics` already reports page views;
 * these cover the outcomes a page view cannot express: account creation,
 * in-app generation results, and paywall impressions.
 *
 * Names stay in GA4 snake_case so they can be marked as key events.
 */

const SEEN_USER_KEY_PREFIX = "berryon:analytics:seen-user:";

export type PaywallReason =
  | "first_creation"
  | "insufficient_credits"
  | "subscription_required"
  | "generation_limit";

export type GenerationCompletionParams = {
  task: GenerationTaskSummary;
  operation: string | null;
};

/**
 * Records the first account this browser signs into and reports `sign_up`
 * once for it.
 *
 * No API response exposes a user's creation time, so identity is the only
 * signal available on the client. That counts devices rather than accounts: a
 * returning user on a new browser, or one who cleared storage, looks like a
 * sign-up. Reporting an account-side event from `databaseHooks.user.create`
 * through the Measurement Protocol is the accurate follow-up.
 */
export function trackNewAccountSignUp(userId: string | null | undefined): boolean {
  if (typeof window === "undefined" || !userId) return false;

  const key = `${SEEN_USER_KEY_PREFIX}${userId}`;
  try {
    if (window.localStorage.getItem(key)) return false;
  } catch {
    // Without storage a returning account is indistinguishable from a new one,
    // so stay silent rather than report every session as a sign-up.
    return false;
  }

  const sent = trackAnalyticsEvent("sign_up", {});
  if (sent) {
    try {
      window.localStorage.setItem(key, "1");
    } catch {
      /* Deduplication is best effort. */
    }
  }
  return sent;
}

export function trackGenerationCompleted({ task, operation }: GenerationCompletionParams): boolean {
  return trackAnalyticsEvent("generation_completed", {
    media_type: task.type,
    task_source: task.source,
    provider: task.provider,
    model: task.providerModel,
    operation,
    result_count: task.results?.length ?? 0,
    credits_reserved: task.creditsReserved,
  });
}

export function trackPaywallShown(
  reason: PaywallReason,
  extra: Record<string, unknown> = {},
): boolean {
  return trackAnalyticsEvent("paywall_shown", { ...extra, reason });
}
