import type { GenerationTaskSummary } from "@repo/shared";
import { trackAnalyticsEvent } from "../../marketing/lib/marketing-analytics";

/**
 * Product events for the app. `GoogleAnalytics` already reports page views;
 * these cover the outcomes a page view cannot express: account creation,
 * in-app generation results, and paywall impressions.
 *
 * Names stay in GA4 snake_case so they can be marked as key events.
 */

/** A window wide enough to cover OAuth redirects, short enough to exclude returning users. */
const NEW_ACCOUNT_WINDOW_MS = 10 * 60 * 1000;
const SEEN_USER_KEY_PREFIX = "berryon:analytics:seen-user:";

export type SignUpIdentity = {
  id: string;
  /** Better Auth's `user.createdAt`, serialized as an ISO string in the session. */
  createdAt?: Date | string | null;
};

/**
 * Reports `sign_up` once, for an account that was created within the last few
 * minutes.
 *
 * The creation time is what separates a real sign-up from a returning user on
 * a new device: the browser-local marker alone reported every unrecognized
 * device as a new account. Without a usable timestamp nothing is reported,
 * because a false sign-up is worse than a missing one.
 *
 * Reporting from `databaseHooks.user.create` through the Measurement Protocol
 * would count accounts exactly, without depending on the browser at all.
 */
export function trackNewAccountSignUp(identity: SignUpIdentity | null | undefined): boolean {
  if (typeof window === "undefined" || !identity?.id) return false;

  const createdAt =
    identity.createdAt instanceof Date ? identity.createdAt : new Date(identity.createdAt ?? "");
  if (Number.isNaN(createdAt.getTime())) return false;
  if (Date.now() - createdAt.getTime() > NEW_ACCOUNT_WINDOW_MS) return false;

  const key = `${SEEN_USER_KEY_PREFIX}${identity.id}`;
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

export type PaywallReason =
  | "first_creation"
  | "insufficient_credits"
  | "subscription_required"
  | "generation_limit";

export type GenerationCompletionParams = {
  task: GenerationTaskSummary;
  operation: string | null;
};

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
