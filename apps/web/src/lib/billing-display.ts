import { formatCostUsd } from "@repo/shared";
import { env } from "@/env";
import { usePricingTariffVersion } from "./pricing-tariffs-client";

export const billingEnabled = !env.VITE_SELF_HOST_MODE;

export function formatCostLabel(microUsd: number, billing: boolean): string {
  return billing ? formatCostUsd(microUsd) : "";
}

function costLabel(microUsd: number) {
  return formatCostLabel(microUsd, billingEnabled);
}

export function useCostLabel() {
  usePricingTariffVersion();
  return costLabel;
}
