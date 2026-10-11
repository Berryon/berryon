import { create } from "zustand";
import { acknowledgeFirstPurchase } from "@/lib/first-purchase-policy";

interface RechargeState {
  isOpen: boolean;
  reason: string | undefined;
  firstCreationUserId: string | undefined;

  open: (reason?: string, firstCreationUserId?: string) => void;
  close: () => void;
}

export const useRechargeStore = create<RechargeState>()((set) => ({
  isOpen: false,
  reason: undefined,
  firstCreationUserId: undefined,

  open: (reason?: string, firstCreationUserId?: string) =>
    set({ isOpen: true, reason, firstCreationUserId }),

  close: () =>
    set((state) => {
      if (state.firstCreationUserId) acknowledgeFirstPurchase(state.firstCreationUserId);
      return { isOpen: false, reason: undefined, firstCreationUserId: undefined };
    }),
}));

/** For use outside React components (e.g. API error handlers). */
export function openRechargeDialog(reason?: string, firstCreationUserId?: string) {
  useRechargeStore.getState().open(reason, firstCreationUserId);
}
