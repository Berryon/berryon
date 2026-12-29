import type { GenerationTaskSummary } from "@repo/shared";
import { trackAnalyticsEvent } from "@/site/lib/marketing-analytics";

/**
 * Product events for the app. `GoogleAnalytics` already reports page views;
 * these cover the outcomes a page view cannot express: account creation,
 * generation results shown to the user, and paywall impressions.
 *
 * Names stay in GA4 snake_case so they can be marked as key events.
 */

/** A window wide enough to cover OAuth redirects, short enough to exclude returning users. */
const NEW_ACCOUNT_WINDOW_MS = 10 * 60 * 1000;
const SEEN_USER_KEY_PREFIX = "berryon:analytics:seen-user:";
const VIEWED_TASKS_KEY = "berryon:analytics:viewed-tasks";
const MAX_VIEWED_TASKS = 200;
const RESULT_VIEW_WINDOW_MS = 24 * 60 * 60 * 1000;

export type SignUpIdentity = {
  id: string;
  /** Better Auth's `user.createdAt`, serialized as an ISO string in the session. */
  createdAt?: Date | string | null;
};

/**
 * Reports `sign_up` once for a recently created account with a usable timestamp. The local
 * marker alone counted returning users on new devices. Server-side reporting in
 * `databaseHooks.user.create` via Measurement Protocol would count account creation directly.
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

export type PaywallReason = "first_creation" | "insufficient_balance" | "generation_limit";

export type ViewedGenerationTask = Pick<
  GenerationTaskSummary,
  "finishedAt" | "id" | "provider" | "providerModel" | "results" | "source" | "type"
>;

const viewedTaskIds = new Set<string>();

function readViewedTaskIds(): string[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(VIEWED_TASKS_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function trackGenerationResultViewed(
  task: ViewedGenerationTask,
  params: { operation?: string | null; surface: "canvas" | "marketing_tool"; toolSlug?: string },
): boolean {
  if (typeof window === "undefined" || !task.finishedAt) return false;
  if (Date.now() - Date.parse(task.finishedAt) > RESULT_VIEW_WINDOW_MS) return false;
  const stored = readViewedTaskIds();
  if (viewedTaskIds.has(task.id) || stored.includes(task.id)) return false;

  const sent = trackAnalyticsEvent("generation_result_viewed", {
    media_type: task.type,
    task_source: task.source,
    provider: task.provider,
    model: task.providerModel,
    operation: params.operation,
    result_count: task.results?.length ?? 0,
    surface: params.surface,
    tool_slug: params.toolSlug,
  });
  if (sent) {
    viewedTaskIds.add(task.id);
    try {
      window.localStorage.setItem(
        VIEWED_TASKS_KEY,
        JSON.stringify([...stored, task.id].slice(-MAX_VIEWED_TASKS)),
      );
    } catch {
      return sent;
    }
  }
  return sent;
}

export function trackPaywallShown(
  reason: PaywallReason,
  extra: Record<string, unknown> = {},
): boolean {
  return trackAnalyticsEvent("paywall_shown", { ...extra, reason });
}
