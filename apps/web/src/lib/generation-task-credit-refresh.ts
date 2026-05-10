import type { GenerationTaskSummary } from "@repo/shared";

const CREDIT_CHANGING_STATUSES = new Set<GenerationTaskSummary["creditsReservationStatus"]>([
  "reserved",
  "refunded",
]);

export function shouldRefreshUserCreditsForTaskUpdate(
  prev: GenerationTaskSummary | undefined,
  next: GenerationTaskSummary,
): boolean {
  if (next.creditsReserved <= 0) {
    return false;
  }

  if (!CREDIT_CHANGING_STATUSES.has(next.creditsReservationStatus)) {
    return false;
  }

  return prev?.creditsReservationStatus !== next.creditsReservationStatus;
}
