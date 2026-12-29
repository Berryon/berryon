import { formatCostUsd } from "@repo/shared";
import { isBillingEnabled } from "./billing-mode";
import { usePricingTariffVersion } from "./pricing-tariffs-client";

export { isBillingEnabled, useBillingEnabled } from "./billing-mode";

export function formatCostLabel(microUsd: number, billing: boolean): string {
  return billing ? formatCostUsd(microUsd) : "";
}

function costLabel(microUsd: number) {
  return formatCostLabel(microUsd, isBillingEnabled());
}

export function useCostLabel() {
  usePricingTariffVersion();
  return costLabel;
}
