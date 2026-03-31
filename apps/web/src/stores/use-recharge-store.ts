import { create } from "zustand";

interface RechargeState {
  isOpen: boolean;
  reason: string | undefined;

  open: (reason?: string) => void;
  close: () => void;
}

export const useRechargeStore = create<RechargeState>()((set) => ({
  isOpen: false,
  reason: undefined,

  open: (reason?: string) => set({ isOpen: true, reason }),

  close: () => set({ isOpen: false, reason: undefined }),
}));

/** For use outside React components (e.g. API error handlers). */
export function openRechargeDialog(reason?: string) {
  useRechargeStore.getState().open(reason);
}
