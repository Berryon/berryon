import { accountCopy } from "../data/locales/account";
import type { MarketingLocale } from "./i18n";
import type { MarketingToolTaskSummary } from "./marketing-tools-api";

type CreditSummary = Pick<
  MarketingToolTaskSummary,
  "creditsReserved" | "creditsReservationStatus" | "status"
>;

export function formatHistoryCredits(task: CreditSummary, locale: MarketingLocale) {
  const copy = accountCopy[locale];
  let template: string;
  switch (task.creditsReservationStatus) {
    case "consumed":
      // Both engines replace the reservation amount with the final charge when settling variable-cost tasks.
      template = copy.consumedCredits;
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
  return template.replace("{count}", new Intl.NumberFormat(locale).format(task.creditsReserved));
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
