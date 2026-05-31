import { create } from "zustand";

interface SubscriptionState {
  isOpen: boolean;
  open: () => void;
  close: () => void;
}

export const useSubscriptionStore = create<SubscriptionState>()((set) => ({
  isOpen: false,
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
}));

/** For use outside React components. */
export function openSubscriptionDialog() {
  useSubscriptionStore.getState().open();
}
