import { formatCostUsd, supplierMicroUsdFromCharge } from "@repo/shared";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { env } from "@/env";

/** Self-host mode has no balance; costs are shown as estimates only. */
export const billingEnabled = !env.VITE_SELF_HOST_MODE;

/**
 * Formats a run's price for display: the balance charge (`$0.018`) when billing
 * is on. Self-host charges nothing and pays the provider directly, so it shows
 * the supplier's own price, without the Cloud usage margin, as an estimate.
 */
export function formatCostLabel(
  microUsd: number,
  billing: boolean,
  estimate: (cost: string) => string,
): string {
  if (billing) return formatCostUsd(microUsd);
  return estimate(formatCostUsd(supplierMicroUsdFromCharge(microUsd)));
}

export function useCostLabel() {
  const { t } = useTranslation("common");
  return useCallback(
    (microUsd: number) =>
      formatCostLabel(microUsd, billingEnabled, (cost) => t("billing.estimatedCost", { cost })),
    [t],
  );
}
