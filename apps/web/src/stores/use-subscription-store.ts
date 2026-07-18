import type { PaidPlanTier, SubscriptionBillingInterval } from "@repo/shared";
import { create } from "zustand";

export interface SubscriptionDialogOptions {
  planId?: PaidPlanTier;
  billingInterval?: SubscriptionBillingInterval;
}

interface SubscriptionState {
  isOpen: boolean;
  preferredPlanId: PaidPlanTier;
  preferredBillingInterval: SubscriptionBillingInterval;
  open: (options?: SubscriptionDialogOptions) => void;
  close: () => void;
}

export const useSubscriptionStore = create<SubscriptionState>()((set) => ({
  isOpen: false,
  preferredPlanId: "pro",
  preferredBillingInterval: "monthly",
  open: (options) =>
    set((state) => ({
      isOpen: true,
      preferredPlanId: options?.planId ?? state.preferredPlanId,
      preferredBillingInterval: options?.billingInterval ?? state.preferredBillingInterval,
    })),
  close: () => set({ isOpen: false }),
}));

/** For use outside React components. */
export function openSubscriptionDialog(options?: SubscriptionDialogOptions) {
  useSubscriptionStore.getState().open(options);
}
