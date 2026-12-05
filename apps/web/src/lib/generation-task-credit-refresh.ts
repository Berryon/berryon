import type { GenerationTaskStatusUpdate, GenerationTaskSummary } from "@repo/shared";

type GenerationTaskCreditUpdate = GenerationTaskSummary | GenerationTaskStatusUpdate;

const CREDIT_CHANGING_STATUSES = new Set<GenerationTaskSummary["creditsReservationStatus"]>([
  "reserved",
  "refunded",
]);

export function shouldRefreshUserCreditsForTaskUpdate(
  prev: GenerationTaskSummary | undefined,
  next: GenerationTaskCreditUpdate,
): boolean {
  if (next.creditsReserved <= 0) {
    return false;
  }

  if (!CREDIT_CHANGING_STATUSES.has(next.creditsReservationStatus)) {
    return false;
  }

  return prev?.creditsReservationStatus !== next.creditsReservationStatus;
}
