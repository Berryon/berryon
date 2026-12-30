import type { ReviewPresence, ReviewSyncResponse } from "@repo/shared";

export function reviewPollDelay(hidden: boolean, failures: number, visibleDelay = 1000) {
  const delay = hidden ? Math.max(10000, visibleDelay) : visibleDelay;
  return Math.min(30000, delay * 2 ** Math.min(failures, 5));
}
export function isReviewAccessEnded(status: number | undefined) {
  return status === 401 || status === 403 || status === 404;
}
export function mergeReviewSync(
  previous: ReviewSyncResponse | null,
  next: ReviewSyncResponse,
): ReviewSyncResponse {
  return { ...next, document: next.document ?? previous?.document };
}
/** Keep the chosen owner window until it stops presenting instead of jumping between windows. */
export function selectReviewPresenter(presence: ReviewPresence[], connectionId?: string) {
  const presenters = presence.filter((person) => person.isOwner && person.camera);
  return presenters.find((person) => person.connectionId === connectionId) ?? presenters[0];
}
