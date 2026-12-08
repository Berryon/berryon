import { formatCostUsd } from "@repo/shared";
import { accountCopy } from "../data/locales/account";
import type { MarketingLocale } from "./i18n";
import type { MarketingToolTaskSummary } from "./marketing-tools-api";

type ChargeSummary = Pick<
  MarketingToolTaskSummary,
  "reservedMicroUsd" | "chargedMicroUsd" | "reservationStatus" | "status"
>;

export function formatHistoryCharge(task: ChargeSummary, locale: MarketingLocale) {
  const copy = accountCopy[locale];
  let template: string;
  let amount = task.reservedMicroUsd;
  switch (task.reservationStatus) {
    case "consumed":
      // Settled tasks record the final charge, which can be below the reservation.
      template = copy.consumedCredits;
      amount = task.chargedMicroUsd ?? task.reservedMicroUsd;
      break;
    case "refunded":
      template = copy.refundedCredits;
      break;
    case "reserved":
      template = ["succeeded", "failed", "cancelled"].includes(task.status)
        ? copy.unsettledCredits
        : copy.reservedCredits;
      break;
    default:
      return copy.pendingCredits;
  }
  return template.replace("{count}", formatCostUsd(amount));
}

export function isHistoryQueueDelayed(
  task: Pick<MarketingToolTaskSummary, "status" | "createdAt">,
  now: number,
) {
  return (
    (task.status === "queued" || task.status === "awaiting_submission") &&
    now - Date.parse(task.createdAt) >= 60_000
  );
}
