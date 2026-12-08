import { formatCostUsd } from "@repo/shared";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { env } from "@/env";

/** Self-host mode has no balance; costs are shown as estimates only. */
export const billingEnabled = !env.VITE_SELF_HOST_MODE;

/**
 * Formats a run's price for display: `$0.015` when billing is on, and the
 * estimate wording (`Est. $0.015`) in self-host mode where nothing is charged.
 */
export function formatCostLabel(
  microUsd: number,
  billing: boolean,
  estimate: (cost: string) => string,
): string {
  const cost = formatCostUsd(microUsd);
  return billing ? cost : estimate(cost);
}

export function useCostLabel() {
  const { t } = useTranslation("common");
  return useCallback(
    (microUsd: number) =>
      formatCostLabel(microUsd, billingEnabled, (cost) => t("billing.estimatedCost", { cost })),
    [t],
  );
}
