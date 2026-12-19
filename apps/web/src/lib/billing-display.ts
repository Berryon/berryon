import { formatCostUsd, microUsdToUsd } from "@repo/shared";
import { env } from "@/env";
import { usePricingTariffVersion } from "./pricing-tariffs-client";

export const billingEnabled = !env.VITE_SELF_HOST_MODE;

export function formatCostLabel(microUsd: number, billing: boolean): string {
  return billing ? formatCostUsd(microUsd) : "";
}

function costLabel(microUsd: number) {
  return formatCostLabel(microUsd, billingEnabled);
}

export function formatApprovalLabel(microUsd: number, billing: boolean): string {
  if (!billing) return "";
  if (microUsd % 1000 === 0) return formatCostUsd(microUsd);
  const usd = microUsdToUsd(Math.abs(microUsd)).toFixed(6).replace(/0+$/, "");
  return `${microUsd < 0 ? "-" : ""}$${usd}`;
}

function approvalLabel(microUsd: number) {
  return formatApprovalLabel(microUsd, billingEnabled);
}

export function useCostLabel(precision: "compact" | "approval" = "compact") {
  usePricingTariffVersion();
  return precision === "approval" ? approvalLabel : costLabel;
}
