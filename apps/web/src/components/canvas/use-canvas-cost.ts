import { useBillingEnabled, useCostLabel } from "@/lib/billing-display";

export function useCanvasCost() {
  return createCanvasCost(useBillingEnabled(), useCostLabel());
}

export function createCanvasCost(enabled: boolean, label: (microUsd: number) => string) {
  return (quote: () => number) => {
    const approvedMicroUsd = enabled ? quote() : undefined;
    return {
      approvedMicroUsd,
      cost: approvedMicroUsd === undefined ? undefined : label(approvedMicroUsd),
    };
  };
}
