import type { GenerationTaskStatusUpdate, GenerationTaskSummary } from "@repo/shared";

type GenerationTaskCreditUpdate = GenerationTaskSummary | GenerationTaskStatusUpdate;

const CREDIT_CHANGING_STATUSES = new Set<GenerationTaskSummary["reservationStatus"]>([
  "reserved",
  "refunded",
]);

export function shouldRefreshUserCreditsForTaskUpdate(
  prev: GenerationTaskSummary | undefined,
  next: GenerationTaskCreditUpdate,
): boolean {
  if (next.reservedMicroUsd <= 0) {
    return false;
  }

  if (!CREDIT_CHANGING_STATUSES.has(next.reservationStatus)) {
    return false;
  }

  return prev?.reservationStatus !== next.reservationStatus;
}
