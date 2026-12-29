import { getApiKeyCopy, getDesktopAiNeed } from "@/lib/api-keys";

const CONTENT_REVIEW_ERROR_CODES = new Set([
  "provider_content_policy",
  "content_policy_violation",
  "generation_content_blocked",
  "generation_output_blocked",
]);

export interface MarketingTaskErrorCopy {
  failed: string;
  contentPolicy?: string;
  cancelled?: string;
}

/**
 * Localized failure text for a public tool task. Uses only the error code, so provider wording
 * never reaches the page.
 */
export function marketingTaskErrorMessage(
  task: { status: string; errorCode?: string | null },
  copy: MarketingTaskErrorCopy,
): string {
  const need = getDesktopAiNeed(task.errorCode);
  if (need) return getApiKeyCopy(need).message;
  const code = task.errorCode?.trim().toLowerCase();
  if (code && copy.contentPolicy && CONTENT_REVIEW_ERROR_CODES.has(code)) {
    return copy.contentPolicy;
  }
  if (task.status === "cancelled" && copy.cancelled) return copy.cancelled;
  return copy.failed;
}
