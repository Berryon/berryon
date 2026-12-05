import type { ReviewAnchor } from "@repo/shared";

export interface ReviewDraft {
  body: string;
  clientMutationId: string;
  locked?: boolean;
  anchor?: ReviewAnchor;
}
export function readReviewDraft(key: string, initialBody = "", anonymousKey?: string): ReviewDraft {
  try {
    let raw = sessionStorage.getItem(key);
    if (!raw && anonymousKey) {
      raw = sessionStorage.getItem(anonymousKey);
      if (raw) {
        sessionStorage.setItem(key, raw);
        sessionStorage.removeItem(anonymousKey);
      }
    }
    const value = JSON.parse(raw ?? "null");
    if (value && typeof value.body === "string" && typeof value.clientMutationId === "string")
      return value;
  } catch {
    /* Storage can be disabled. The mounted composer still retains its draft. */
  }
  return { body: initialBody, clientMutationId: crypto.randomUUID() };
}
export function writeReviewDraft(key: string, draft: ReviewDraft) {
  try {
    sessionStorage.setItem(key, JSON.stringify(draft));
  } catch {
    /* Keep in-memory draft. */
  }
}
export function clearReviewDraft(key: string) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* Storage is optional. */
  }
}
export function readRetainedReviewDrafts(projectId: string, userId: string | undefined) {
  try {
    const prefix = `review-draft:${projectId}:${userId ?? "anonymous"}:`;
    return Object.keys(sessionStorage)
      .filter((key) => key.startsWith(prefix))
      .map((key) => ({ key, ...readReviewDraft(key) }))
      .filter((draft) => draft.body.trim());
  } catch {
    return [];
  }
}
